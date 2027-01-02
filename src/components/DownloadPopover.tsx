import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Download, Loader2, X, AlertCircle } from 'lucide-react';
import type { Track } from '../types/music';
import { Artwork } from './Artwork';
import { useI18n } from '../lib/i18n';

export type DownloadQuality = 'mp3-320' | 'mp3-192' | 'mp3-128' | 'm4a-256' | 'flac';

interface QualityOption {
  id: DownloadQuality;
  label: string;
  ext: string;
  detailKey: 'qBestMp3' | 'qBalanced' | 'qCompact' | 'qAac' | 'qLossless';
}

const QUALITY_OPTIONS: QualityOption[] = [
  { id: 'mp3-320', label: 'MP3 · 320 kbps', ext: 'MP3', detailKey: 'qBestMp3' },
  { id: 'mp3-192', label: 'MP3 · 192 kbps', ext: 'MP3', detailKey: 'qBalanced' },
  { id: 'mp3-128', label: 'MP3 · 128 kbps', ext: 'MP3', detailKey: 'qCompact' },
  { id: 'm4a-256', label: 'M4A · 256 kbps', ext: 'M4A', detailKey: 'qAac' },
  { id: 'flac', label: 'FLAC · Lossless', ext: 'FLAC', detailKey: 'qLossless' },
];

interface DownloadPopoverProps {
  open: boolean;
  currentTrack: Track | null;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

function sanitizeClientFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 120) || 'Velo Track';
}

function parseFilenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const utfMatch = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      // fall through
    }
  }
  const basicMatch = header.match(/filename="([^"]+)"/i) || header.match(/filename=([^;]+)/i);
  return basicMatch?.[1]?.trim().replace(/^["']|["']$/g, '') || null;
}

export function DownloadPopover({
  open,
  currentTrack,
  onClose,
  onNotify,
}: DownloadPopoverProps) {
  const { t } = useI18n();
  const [quality, setQuality] = useState<DownloadQuality>('mp3-320');
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setError(null);
    setDone(false);
  }, [currentTrack?.id, open]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest('[data-download-popover-trigger="true"]')) return;
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const handleDownload = async () => {
    if (!currentTrack || downloading) return;
    setError(null);
    setDone(false);
    setDownloading(true);

    try {
      // Local files are already on the user's device; trigger direct save from blob URL
      if (currentTrack.source === 'local' && currentTrack.streamUrl?.startsWith('blob:')) {
        const a = document.createElement('a');
        a.href = currentTrack.streamUrl;
        a.download = `${sanitizeClientFilename(`${currentTrack.artist} - ${currentTrack.title}`)}.mp3`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setDone(true);
        onNotify?.(t.download.savedToast(currentTrack.title));
        return;
      }

      const audiusId =
        currentTrack.source === 'audius'
          ? currentTrack.id.replace(/^audius:/, '')
          : undefined;
      const previewUrl =
        currentTrack.streamUrl && currentTrack.streamUrl.startsWith('https://')
          ? currentTrack.streamUrl
          : currentTrack.previewUrl && currentTrack.previewUrl.startsWith('https://')
            ? currentTrack.previewUrl
            : undefined;

      const res = await fetch('/api/download-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: currentTrack.source,
          youtubeId: currentTrack.youtubeId || undefined,
          audiusId,
          soundcloudId: currentTrack.soundcloudId
            ? String(currentTrack.soundcloudId)
            : currentTrack.source === 'soundcloud'
              ? currentTrack.id.replace(/^sc:/, '')
              : undefined,
          previewUrl,
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album || '',
          coverUrl: currentTrack.artwork || '',
          quality,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || t.download.errorFallback);
      }

      const blob = await res.blob();
      const dispName = parseFilenameFromDisposition(res.headers.get('content-disposition'));
      const fmtHeader = (res.headers.get('x-velo-format') || quality.split('-')[0] || 'mp3').toLowerCase();
      const fallbackName = `${sanitizeClientFilename(`${currentTrack.artist} - ${currentTrack.title}`)}.${fmtHeader}`;
      const filename = dispName || fallbackName;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

      setDone(true);
      onNotify?.(t.download.savedToast(currentTrack.title));
    } catch (err) {
      const message = err instanceof Error ? err.message : t.download.errorFallback;
      setError(message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && currentTrack && (
        <motion.div
          key="download-popover"
          ref={popRef}
          role="dialog"
          aria-label={t.download.title}
          initial={{ opacity: 0, scale: 0.18, x: -8, y: 18 }}
          animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, scale: 0.18, x: -8, y: 16 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="fixed sm:absolute bottom-20 sm:bottom-[calc(100%+18px)] left-3 sm:left-auto sm:right-0 z-50 w-[calc(100vw-1.5rem)] sm:w-[296px] max-h-[68vh] origin-bottom-left sm:origin-bottom-right flex flex-col glass-bar rounded-2xl p-3.5 gap-3 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h3 className="font-display text-sm font-semibold truncate">{t.download.title}</h3>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
              aria-label={t.download.closeLabel}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Embedded Metadata Preview */}
          <div className="flex items-center gap-2.5 p-2 rounded-xl glass-panel-subtle shrink-0">
            <Artwork
              src={currentTrack.artwork}
              alt={currentTrack.title}
              className="w-10 h-10 shrink-0"
              rounded="rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">{currentTrack.title}</div>
              <div className="text-[11px] truncate" style={{ color: 'var(--fg-secondary)' }}>
                {currentTrack.artist}
              </div>
              {currentTrack.album && (
                <div className="text-[10px] truncate" style={{ color: 'var(--fg-muted)' }}>
                  {currentTrack.album}
                </div>
              )}
            </div>
          </div>

          {/* Quality Selector */}
          <div className="min-h-0 flex-1 overflow-y-auto glass-scroll space-y-1.5 pr-0.5">
            <div className="text-[11px] font-medium px-0.5" style={{ color: 'var(--fg-muted)' }}>
              {t.download.qualityLabel}
            </div>
            {QUALITY_OPTIONS.map((opt) => {
              const active = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={downloading}
                  onClick={() => {
                    setQuality(opt.id);
                    setDone(false);
                    setError(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer disabled:opacity-60"
                  style={
                    active
                      ? {
                          backgroundColor: 'rgba(var(--accent-rgb), 0.2)',
                          boxShadow: 'inset 0 0 0 1px var(--accent)',
                        }
                      : {
                          backgroundColor: 'rgba(148,163,184,0.1)',
                        }
                  }
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold tabular-nums">{opt.label}</div>
                    <div className="text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                      {t.download[opt.detailKey]}
                    </div>
                  </div>
                  <div
                    className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                    style={
                      active
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                        : { border: '1px solid rgba(148,163,184,0.35)' }
                    }
                  >
                    {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>

          <p className="text-[10px] leading-snug shrink-0" style={{ color: 'var(--fg-muted)' }}>
            {t.download.metadataHint}
          </p>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-1.5 text-[11px] text-red-400 shrink-0"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          {/* Action Button */}
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="w-full py-2.5 rounded-xl text-xs font-semibold accent-btn flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 shrink-0"
          >
            {downloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t.download.downloading}</span>
              </>
            ) : done ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{t.download.downloaded}</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>{t.download.downloadBtn}</span>
              </>
            )}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
