import type { Track } from '../types/music';

const DB_NAME = 'vespera_local_db';
const DB_VERSION = 2;
const STORE_TRACKS = 'local_tracks';
const STORE_FILES = 'local_blobs';
const STORE_ASSETS = 'user_assets';
const STORE_AUDIO_CACHE = 'audio_cache';

const MAX_CACHE_BYTES = 400 * 1024 * 1024; // 400 MB LRU cap
const MAX_SINGLE_TRACK_BYTES = 35 * 1024 * 1024; // 35 MB cap per cached song

export interface StoredLocalTrackRecord {
  track: Track;
  addedAt: number;
}

export interface CachedAudioRecord {
  id: string;
  blob: Blob;
  size: number;
  mimeType: string;
  title: string;
  artist: string;
  cachedAt: number;
  lastAccessedAt: number;
  matcherVersion?: number;
}

const CURRENT_MATCHER_VERSION = 3;

function isStaleResolvedCacheRecord(rec: CachedAudioRecord): boolean {
  const needsResolvedMatch =
    rec.id.startsWith('spotify:') || rec.id.startsWith('itunes:');
  return needsResolvedMatch && (rec.matcherVersion ?? 1) < CURRENT_MATCHER_VERSION;
}

export interface AudioCacheStats {
  count: number;
  bytes: number;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const CACHE_STATS_KEY = 'vespera_audio_cache_stats_v1';
let dbPromise: Promise<IDBDatabase> | null = null;

function readStoredCacheStats(): AudioCacheStats | null {
  try {
    const raw = localStorage.getItem(CACHE_STATS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AudioCacheStats>;
    if (
      typeof parsed.count === 'number' &&
      Number.isFinite(parsed.count) &&
      typeof parsed.bytes === 'number' &&
      Number.isFinite(parsed.bytes)
    ) {
      return { count: Math.max(0, parsed.count), bytes: Math.max(0, parsed.bytes) };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredCacheStats(stats: AudioCacheStats) {
  try {
    localStorage.setItem(CACHE_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore quota errors
  }
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'track.id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES);
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS);
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_CACHE)) {
        db.createObjectStore(STORE_AUDIO_CACHE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

export async function saveLocalAudioFile(track: Track, file: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_TRACKS, STORE_FILES], 'readwrite');
    tx.objectStore(STORE_TRACKS).put({ track, addedAt: Date.now() });
    tx.objectStore(STORE_FILES).put(file, track.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listLocalTracks(): Promise<Track[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredLocalTrackRecord[]) || [];
        records.sort((a, b) => b.addedAt - a.addedAt);
        resolve(records.map((r) => r.track));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getLocalAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteLocalTrack(trackId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_TRACKS, STORE_FILES], 'readwrite');
    tx.objectStore(STORE_TRACKS).delete(trackId);
    tx.objectStore(STORE_FILES).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCustomBackground(dataUrl: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put(dataUrl, 'custom_background');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCustomBackground(): Promise<string | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).get('custom_background');
      req.onsuccess = () => resolve((req.result as string) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearCustomBackground(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).delete('custom_background');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Mirrored App State (survives localStorage resets/corruption) ----------

export async function saveMirroredValue<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_ASSETS, 'readwrite');
      tx.objectStore(STORE_ASSETS).put(value, `mirror:${key}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore IndexedDB errors gracefully
  }
}

export async function getMirroredValue<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).get(`mirror:${key}`);
      req.onsuccess = () => resolve(req.result !== undefined ? (req.result as T) : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

// ---------- Persistent Audio Stream Cache ----------

interface CachedAudioMeta {
  id: string;
  title: string;
  artist: string;
  matcherVersion?: number;
}

let cachedAudioMetaIndex: Map<string, CachedAudioMeta> | null = null;
let cachedAudioMetaIndexPromise: Promise<Map<string, CachedAudioMeta>> | null = null;

function isStaleResolvedCacheMeta(meta: CachedAudioMeta): boolean {
  const needsResolvedMatch =
    meta.id.startsWith('spotify:') || meta.id.startsWith('itunes:');
  return needsResolvedMatch && (meta.matcherVersion ?? 1) < CURRENT_MATCHER_VERSION;
}

async function getAudioCacheMetaIndex(): Promise<Map<string, CachedAudioMeta>> {
  if (cachedAudioMetaIndex) return cachedAudioMetaIndex;
  if (cachedAudioMetaIndexPromise) return cachedAudioMetaIndexPromise;
  cachedAudioMetaIndexPromise = (async () => {
    try {
      const db = await openDb();
      return await new Promise<Map<string, CachedAudioMeta>>((resolve) => {
        const index = new Map<string, CachedAudioMeta>();
        const tx = db.transaction(STORE_AUDIO_CACHE, 'readonly');
        const cursorReq = tx.objectStore(STORE_AUDIO_CACHE).openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            cachedAudioMetaIndex = index;
            resolve(index);
            return;
          }
          const rec = cursor.value as CachedAudioRecord;
          if (rec?.id && rec.size > 0 && !isStaleResolvedCacheRecord(rec)) {
            index.set(rec.id, {
              id: rec.id,
              title: rec.title || '',
              artist: rec.artist || '',
              matcherVersion: rec.matcherVersion,
            });
          }
          cursor.continue();
        };
        cursorReq.onerror = () => {
          cachedAudioMetaIndex = index;
          resolve(index);
        };
      });
    } catch {
      const empty = new Map<string, CachedAudioMeta>();
      cachedAudioMetaIndex = empty;
      return empty;
    } finally {
      cachedAudioMetaIndexPromise = null;
    }
  })();
  return cachedAudioMetaIndexPromise;
}

export async function listCachedAudioIds(): Promise<string[]> {
  try {
    const index = await getAudioCacheMetaIndex();
    return [...index.keys()];
  } catch {
    return [];
  }
}

export async function getCachedAudioBlob(trackId: string): Promise<Blob | null> {
  if (!trackId) return null;
  if (cachedAudioMetaIndex && !cachedAudioMetaIndex.has(trackId)) {
    return null;
  }
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_AUDIO_CACHE, 'readonly');
      const store = tx.objectStore(STORE_AUDIO_CACHE);
      const req = store.get(trackId);
      req.onsuccess = () => {
        const rec = req.result as CachedAudioRecord | undefined;
        if (!rec?.blob || rec.blob.size === 0) {
          cachedAudioMetaIndex?.delete(trackId);
          resolve(null);
          return;
        }
        if (isStaleResolvedCacheRecord(rec)) {
          cachedAudioMetaIndex?.delete(trackId);
          try {
            const delTx = db.transaction(STORE_AUDIO_CACHE, 'readwrite');
            delTx.objectStore(STORE_AUDIO_CACHE).delete(trackId);
          } catch {
            // ignore cleanup errors
          }
          resolve(null);
          return;
        }
        resolve(rec.blob);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function getCachedAudioBlobForTrack(
  track: Track,
  isSameTrackFn: (a: Pick<Track, 'title' | 'artist'>, b: Pick<Track, 'title' | 'artist'>) => boolean
): Promise<Blob | null> {
  const exact = await getCachedAudioBlob(track.id);
  if (exact) return exact;
  if (!track?.title) return null;
  const index = await getAudioCacheMetaIndex();
  for (const meta of index.values()) {
    if (meta.id === track.id) continue;
    if (isStaleResolvedCacheMeta(meta)) {
      index.delete(meta.id);
      continue;
    }
    if (isSameTrackFn({ title: meta.title, artist: meta.artist }, track)) {
      const hit = await getCachedAudioBlob(meta.id);
      if (hit) return hit;
    }
  }
  return null;
}

export async function saveCachedAudioBlob(track: Track, blob: Blob): Promise<boolean> {
  if (!track?.id || !blob || blob.size === 0 || blob.size > MAX_SINGLE_TRACK_BYTES) {
    return false;
  }
  try {
    const db = await openDb();
    const now = Date.now();
    const record: CachedAudioRecord = {
      id: track.id,
      blob,
      size: blob.size,
      mimeType: blob.type || 'audio/mpeg',
      title: track.title || '',
      artist: track.artist || '',
      cachedAt: now,
      lastAccessedAt: now,
      matcherVersion: CURRENT_MATCHER_VERSION,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO_CACHE, 'readwrite');
      tx.objectStore(STORE_AUDIO_CACHE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    cachedAudioMetaIndex?.set(record.id, {
      id: record.id,
      title: record.title,
      artist: record.artist,
      matcherVersion: record.matcherVersion,
    });

    // Enforce LRU storage cap and refresh cached stats metadata
    let finalCount = 0;
    let finalBytes = 0;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_AUDIO_CACHE, 'readwrite');
      const store = tx.objectStore(STORE_AUDIO_CACHE);
      const entries: Array<{ id: string; size: number; lastAccessedAt: number }> = [];
      let total = 0;
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          const val = cursor.value as CachedAudioRecord;
          const sz = val.size || val.blob?.size || 0;
          entries.push({
            id: val.id,
            size: sz,
            lastAccessedAt: val.lastAccessedAt || val.cachedAt || 0,
          });
          total += sz;
          cursor.continue();
          return;
        }
        let remainingCount = entries.length;
        if (total > MAX_CACHE_BYTES) {
          entries.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
          for (const e of entries) {
            if (total <= MAX_CACHE_BYTES) break;
            if (e.id === track.id) continue;
            store.delete(e.id);
            cachedAudioMetaIndex?.delete(e.id);
            total -= e.size;
            remainingCount -= 1;
          }
        }
        finalCount = Math.max(0, remainingCount);
        finalBytes = Math.max(0, total);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    writeStoredCacheStats({ count: finalCount, bytes: finalBytes });

    return true;
  } catch {
    return false;
  }
}

export async function getAudioCacheStats(forceScan = false): Promise<AudioCacheStats> {
  if (!forceScan) {
    const cached = readStoredCacheStats();
    if (cached) return cached;
  }
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      let count = 0;
      let bytes = 0;
      const tx = db.transaction(STORE_AUDIO_CACHE, 'readonly');
      const cursorReq = tx.objectStore(STORE_AUDIO_CACHE).openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) {
          const stats = { count, bytes };
          writeStoredCacheStats(stats);
          resolve(stats);
          return;
        }
        const val = cursor.value as CachedAudioRecord;
        count += 1;
        bytes += val.size || val.blob?.size || 0;
        cursor.continue();
      };
      cursorReq.onerror = () => resolve({ count: 0, bytes: 0 });
    });
  } catch {
    return { count: 0, bytes: 0 };
  }
}

export async function clearAudioCache(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_CACHE, 'readwrite');
    tx.objectStore(STORE_AUDIO_CACHE).clear();
    tx.oncomplete = () => {
      cachedAudioMetaIndex = new Map();
      writeStoredCacheStats({ count: 0, bytes: 0 });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}
