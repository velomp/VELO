import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Link2 } from 'lucide-react';
import type { Playlist } from '../types/music';
import { ACCENT_SWATCHES } from '../lib/theme';
import { useI18n } from '../lib/i18n';

interface CreatePlaylistModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (playlist: Playlist) => void;
  onImportYouTube?: () => void;
}

export function CreatePlaylistModal({
  open,
  onClose,
  onCreated,
  onImportYouTube,
}: CreatePlaylistModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(ACCENT_SWATCHES[0].value);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = Date.now();
    onCreated({
      id: `pl_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      description: description.trim() || undefined,
      accentColor: color,
      tracks: [],
      createdAt: now,
      updatedAt: now,
    });
    setName('');
    setDescription('');
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="create-pl-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <motion.form
            key="create-pl-dialog"
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md glass-bar rounded-2xl p-6 space-y-5"
          >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{t.modals.createTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
            aria-label={t.common.closeModal}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium" style={{ color: 'var(--fg-secondary)' }}>
              {t.modals.playlistName}
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.modals.playlistNamePlaceholder}
              className="w-full px-3 py-2.5 rounded-xl bg-black/20 border border-white/15 text-sm outline-none focus:border-[var(--accent)]"
              autoFocus
              required
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium" style={{ color: 'var(--fg-secondary)' }}>
              {t.modals.descriptionOptional}
            </span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.modals.descriptionPlaceholder}
              className="w-full px-3 py-2.5 rounded-xl bg-black/20 border border-white/15 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>

          <div className="space-y-1.5 pt-1">
            <span className="text-xs font-medium" style={{ color: 'var(--fg-secondary)' }}>
              {t.modals.coverAccent}
            </span>
            <div className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => setColor(s.value)}
                  className={`color-swatch keep-circle w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    color === s.value ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: s.value }}
                  aria-label={t.settings.swatches[s.name] || s.name}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {onImportYouTube ? (
            <button
              type="button"
              onClick={onImportYouTube}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {t.modals.importFromYt}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 rounded-lg text-xs font-semibold accent-btn disabled:opacity-50 cursor-pointer"
            >
              {t.modals.createPlaylistBtn}
            </button>
          </div>
        </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
