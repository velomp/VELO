import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Plus, Check, ListMusic } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { ACCENT_SWATCHES } from '../lib/theme';
import { Artwork } from './Artwork';
import { useI18n } from '../lib/i18n';

interface AddToPlaylistModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAddTrack: (playlistId: string, track: Track) => void;
  onCreateAndAdd: (playlist: Playlist) => void;
}

export function AddToPlaylistModal({
  track,
  playlists,
  onClose,
  onAddTrack,
  onCreateAndAdd,
}: AddToPlaylistModalProps) {
  const { t } = useI18n();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(ACCENT_SWATCHES[0].value);
  const [addedId, setAddedId] = useState<string | null>(null);

  useEffect(() => {
    if (!track) {
      setCreating(false);
      setNewName('');
      setAddedId(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  const handleCreate = (e: React.FormEvent) => {
    if (!track) return;
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const now = Date.now();
    const playlist: Playlist = {
      id: `pl_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      accentColor: newColor,
      artwork: track.artwork || undefined,
      tracks: [track],
      createdAt: now,
      updatedAt: now,
    };
    onCreateAndAdd(playlist);
    setNewName('');
    setCreating(false);
    onClose();
  };

  return (
    <AnimatePresence>
      {track && (
        <motion.div
          key="add-to-pl-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            key="add-to-pl-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t.modals.addTitle}
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md glass-bar rounded-2xl p-5 space-y-4 shadow-2xl"
          >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Artwork
              src={track.artwork}
              alt={track.title}
              className="w-11 h-11 shrink-0"
              rounded="rounded-lg"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold leading-tight">{t.modals.addTitle}</h2>
              <p className="text-xs truncate mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                {track.title} · {track.artist}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 shrink-0 cursor-pointer"
            aria-label={t.common.closeModal}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* + New Playlist Button / Inline Create Form */}
        {!creating ? (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold accent-btn cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.modals.newPlaylist}
          </button>
        ) : (
          <form onSubmit={handleCreate} className="glass-panel-subtle p-3.5 space-y-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t.modals.playlistNameShortPlaceholder}
              className="w-full px-3 py-2 rounded-lg bg-black/20 border border-white/15 text-sm outline-none focus:border-[var(--accent)]"
              autoFocus
              required
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {ACCENT_SWATCHES.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setNewColor(s.value)}
                    className={`color-swatch keep-circle w-5 h-5 rounded-full cursor-pointer transition-transform ${
                      newColor === s.value ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: s.value }}
                    aria-label={t.settings.swatches[s.name] || s.name}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewName('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 cursor-pointer"
                  style={{ color: 'var(--fg-secondary)' }}
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold accent-btn disabled:opacity-50 cursor-pointer"
                >
                  {t.modals.createAndAdd}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Existing Playlists */}
        <div className="max-h-72 overflow-y-auto glass-scroll space-y-1 pr-1">
          {playlists.length === 0 ? (
            <div className="py-8 text-center space-y-1.5">
              <ListMusic className="w-7 h-7 mx-auto opacity-40" />
              <p className="text-xs font-medium">{t.modals.noPlaylistsTitle}</p>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {t.modals.noPlaylistsHint}
              </p>
            </div>
          ) : (
            playlists.map((pl) => {
              const alreadyIn = pl.tracks.some((t) => t.id === track.id);
              const justAdded = addedId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onAddTrack(pl.id, track);
                    setAddedId(pl.id);
                    window.setTimeout(() => {
                      setAddedId((prev) => (prev === pl.id ? null : prev));
                      onClose();
                    }, 380);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl glass-row text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {pl.artwork ? (
                      <Artwork
                        src={pl.artwork}
                        alt={pl.name}
                        className="w-9 h-9 shrink-0"
                        rounded="rounded-lg"
                      />
                    ) : (
                      <span
                        className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: pl.accentColor || 'var(--accent)',
                          opacity: 0.9,
                        }}
                      >
                        <ListMusic className="w-4 h-4 text-black/75" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{pl.name}</div>
                      <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                        {t.common.tracks(pl.tracks.length)}
                      </div>
                    </div>
                  </div>
                  {alreadyIn || justAdded ? (
                    <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  ) : (
                    <Plus className="w-4 h-4 shrink-0 opacity-60" />
                  )}
                </button>
              );
            })
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
