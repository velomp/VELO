import { app, BrowserWindow, dialog, session, shell } from 'electron';
import path from 'path';
import http from 'http';
import { fileURLToPath, pathToFileURL } from 'url';
import { existsSync } from 'fs';
import { spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const APP_URL = process.env.ELECTRON_START_URL || `http://127.0.0.1:${PORT}`;

let mainWindow = null;
let serverProcess = null;
let lastServerError = null;
let updateCheckTimer = null;

function escapeHtml(value) {
  return String(value).replace(/[<>&"']/g, (c) => (
    { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function isServerReady(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerReady(url)) return true;
    await new Promise((r) => setTimeout(r, 40));
  }
  return false;
}

function showLoadError(win, message) {
  const safeMsg = escapeHtml(message);
  const html = `<!doctype html><html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;">
    <div style="text-align:center;max-width:460px;padding:28px;background:#141418;border:1px solid rgba(255,255,255,0.12);border-radius:18px;">
      <h2 style="margin:0 0 10px;font-size:20px;">Velo could not start</h2>
      <p style="margin:0 0 18px;font-size:13px;line-height:1.55;color:#a1a1aa;word-break:break-word;">${safeMsg}</p>
      <button onclick="location.href='${APP_URL}'" style="padding:9px 18px;border:0;border-radius:10px;background:#7c50ff;color:#fff;font-weight:600;cursor:pointer;">Retry</button>
    </div>
  </body></html>`;
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

async function ensureBackendRunning() {
  lastServerError = null;

  if (process.env.ELECTRON_START_URL) {
    return waitForServer(APP_URL, 15000);
  }

  const healthUrl = `${APP_URL}/api/health`;
  if (await isServerReady(healthUrl)) {
    return true;
  }

  const hasDist = existsSync(path.join(__dirname, 'dist', 'index.html'));
  const serverJs = path.join(__dirname, 'server.js');

  // Run bundled server.js directly in-process — no external node or tsx needed.
  if (existsSync(serverJs)) {
    try {
      process.env.PORT = String(PORT);
      if (hasDist) process.env.NODE_ENV = 'production';
      await import(pathToFileURL(serverJs).href);
      const ok = await waitForServer(healthUrl, 15000);
      if (!ok) {
        lastServerError = `server.js loaded, but ${healthUrl} did not respond in time.`;
      }
      return ok;
    } catch (err) {
      lastServerError = err instanceof Error ? err.message : String(err);
      console.error('[Velo] Failed to start in-process server.js:', err);
      return false;
    }
  }

  // Dev fallback: use Electron's built-in Node runtime (ELECTRON_RUN_AS_NODE=1).
  const serverTs = path.join(__dirname, 'server.ts');
  if (!existsSync(serverTs)) {
    lastServerError = `Neither server.js nor server.ts was found in ${__dirname}. Run "npm run dist" to rebuild.`;
    return false;
  }

  const tsxCli = path.join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const args = existsSync(tsxCli) ? [tsxCli, serverTs] : [serverTs];
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    PORT: String(PORT),
    ...(hasDist ? { NODE_ENV: 'production' } : {}),
  };

  try {
    await new Promise((resolve) => {
      const child = spawn(process.execPath, args, {
        cwd: __dirname,
        env,
        stdio: 'pipe',
        windowsHide: true,
      });
      serverProcess = child;
      child.stdout?.on('data', (d) => process.stdout.write(`[server] ${d}`));
      child.stderr?.on('data', (d) => process.stderr.write(`[server] ${d}`));
      child.on('error', (err) => {
        lastServerError = err instanceof Error ? err.message : String(err);
        console.error('[Velo] Server spawn error:', err);
        serverProcess = null;
        resolve();
      });
      child.on('exit', (code) => {
        if (code && code !== 0 && !lastServerError) {
          lastServerError = `Local server exited with code ${code}.`;
        }
        serverProcess = null;
      });
      setTimeout(resolve, 60);
    });
  } catch (err) {
    lastServerError = err instanceof Error ? err.message : String(err);
    return false;
  }

  if (lastServerError) return false;
  const ok = await waitForServer(healthUrl, 20000);
  if (!ok && !lastServerError) {
    lastServerError = `The local Velo server did not respond at ${APP_URL}.`;
  }
  return ok;
}

async function createWindow() {
  const iconPath = path.join(__dirname, 'build', 'icon.ico');
  const backendPromise = ensureBackendRunning();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    title: 'Velo',
    frame: true,
    autoHideMenuBar: true,
    backgroundColor: '#09090b',
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'electron-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3 || validatedURL.startsWith('data:')) return;
    console.error('[Velo] did-fail-load:', errorCode, errorDescription, validatedURL);
    if (mainWindow && !mainWindow.isDestroyed()) {
      showLoadError(mainWindow, `Could not load ${validatedURL} (${errorDescription}).`);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const ready = await backendPromise;
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (ready) {
    mainWindow.loadURL(APP_URL);
  } else {
    showLoadError(
      mainWindow,
      lastServerError || `The local Velo server did not respond at ${APP_URL}.`
    );
  }
}

function stopServer() {
  if (updateCheckTimer) {
    clearInterval(updateCheckTimer);
    updateCheckTimer = null;
  }
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
    serverProcess = null;
  }
}

async function setupAutoUpdater() {
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return;

  try {
    const mod = await import('electron-updater');
    const autoUpdater = mod.autoUpdater ?? mod.default?.autoUpdater;
    if (!autoUpdater) return;

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    let promptShown = false;

    autoUpdater.on('error', (err) => {
      console.warn('[Velo] Auto-update check failed:', err?.message || err);
    });

    autoUpdater.on('update-downloaded', async (info) => {
      if (promptShown) return;
      promptShown = true;

      const versionLabel = info?.version ? ` (${info.version})` : '';
      const options = {
        type: 'info',
        title: 'Update ready',
        message: `A new version of Velo${versionLabel} has been downloaded.`,
        detail: 'Restart now to install the update, or choose Later to install it automatically next time you close Velo.',
        buttons: ['Restart and update', 'Later'],
        defaultId: 0,
        cancelId: 1,
      };

      try {
        const result = mainWindow && !mainWindow.isDestroyed()
          ? await dialog.showMessageBox(mainWindow, options)
          : await dialog.showMessageBox(options);

        if (result.response === 0) {
          autoUpdater.quitAndInstall(false, true);
        }
      } catch (err) {
        console.warn('[Velo] Could not show update prompt:', err?.message || err);
      }
    });

    const check = () => {
      autoUpdater.checkForUpdates().catch(() => {});
    };

    const initialTimer = setTimeout(check, 5000);
    initialTimer.unref?.();

    updateCheckTimer = setInterval(check, 4 * 60 * 60 * 1000);
    updateCheckTimer.unref?.();
  } catch (err) {
    console.warn('[Velo] Auto-updater unavailable:', err?.message || err);
  }
}

app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://www.youtube.com/*', 'https://www.youtube-nocookie.com/*'] },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      if (!headers.Referer) {
        headers.Referer = APP_URL.endsWith('/') ? APP_URL : `${APP_URL}/`;
      }
      callback({ requestHeaders: headers });
    }
  );

  createWindow();
  setupAutoUpdater();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', stopServer);

app.on('window-all-closed', () => {
  stopServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
