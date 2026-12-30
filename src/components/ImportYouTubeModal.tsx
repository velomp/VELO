import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Link2, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { useI18n } from '../lib/i18n';

interface ImportYouTubeModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (playlist: Playlist) => void;
}

export function ImportYouTubeModal({
  open,
  onClose,
  onImported,
}: ImportYouTubeModalProps) {
  const { t } = useI18n();
  const [url, setUrl] = useState('');
  const [customName, setCustomName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    title: string;
    author: string;
    artwork: string;
    youtubePlaylistId?: string;
    tracks: Track[];
  } | null>(null);

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setPreview(null);

    try {
      const res = await fetch('/api/youtube/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const json = (await res.json()) as {
        error?: string;
        playlist?: {
          title: string;
          author: string;
          artwork: string;
          youtubePlaylistId?: string;
          tracks: Track[];
        };
      };
      if (!res.ok || !json.playlist) {
        throw new Error(json.error || t.modals.importErrFallback);
      }
      setPreview(json.playlist);
      setCustomName(json.playlist.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.modals.importErrFetch);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmImport = () => {
    if (!preview) return;
    const now = Date.now();
    const playlist: Playlist = {
      id: `pl_yt_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: customName.trim() || preview.title,
      description: t.modals.importedDesc(preview.author),
      artwork: preview.artwork,
      tracks: preview.tracks,
      createdAt: now,
      updatedAt: now,
      isYouTubeImport: true,
      youtubePlaylistId: preview.youtubePlaylistId,
      youtubeAuthor: preview.author,
    };
    onImported(playlist);
    setUrl('');
    setCustomName('');
    setPreview(null);
    setError(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="import-yt-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <motion.div
            key="import-yt-dialog"
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-lg glass-bar rounded-2xl p-6 space-y-5"
          >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold">{t.modals.importTitle}</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
              {t.modals.importDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
            aria-label={t.common.closeModal}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFetch} className="space-y-3">
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-black/20 border border-white/15 focus-within:border-[var(--accent)]">
            <Link2 className="w-4 h-4 shrink-0 opacity-60" />
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/playlist?list=PL..."
              className="w-full bg-transparent text-sm outline-none"
              autoFocus
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={loading || !url.trim()}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold accent-btn disabled:opacity-50 cursor-pointer"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? t.modals.loadingPlaylist : t.modals.fetchPlaylist}
            </button>
          </div>
        </form>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/15 text-red-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {preview && (
          <div className="glass-panel-subtle p-4 space-y-4">
            <div className="flex items-center gap-3">
              {preview.artwork && (
                <img
                  src={preview.artwork}
                  alt={preview.title}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--accent)' }}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t.modals.readyToImport(preview.tracks.length)}</span>
                </div>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full mt-1 bg-transparent font-display text-base font-semibold border-b border-white/15 pb-0.5 outline-none focus:border-[var(--accent)]"
                />
                <div className="text-xs mt-1 truncate" style={{ color: 'var(--fg-muted)' }}>
                  {t.modals.byAuthor(preview.author)}
                </div>
              </div>
            </div>

            <div className="max-h-36 overflow-y-auto glass-scroll space-y-1.5 pr-1">
              {preview.tracks.slice(0, 8).map((t, i) => (
                <div key={t.id} className="flex items-center gap-2 text-xs">
                  <span className="font-mono-num w-5 opacity-50">{i + 1}</span>
                  <span className="truncate font-medium">{t.title}</span>
                  <span className="opacity-50 truncate">— {t.artist}</span>
                </div>
              ))}
              {preview.tracks.length > 8 && (
                <div className="text-xs pl-7" style={{ color: 'var(--fg-muted)' }}>
                  {t.modals.moreIncluded(preview.tracks.length - 8)}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleConfirmImport}
              className="w-full py-2.5 rounded-xl text-sm font-semibold accent-btn cursor-pointer"
            >
              {t.modals.saveLocalPlaylist}
            </button>
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
