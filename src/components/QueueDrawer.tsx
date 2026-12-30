import { AnimatePresence, motion } from 'motion/react';
import { ListMusic, Pause, Play, Trash2, X } from 'lucide-react';
import type { Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../lib/storage';
import { useI18n } from '../lib/i18n';

interface QueueDrawerProps {
  open: boolean;
  queue: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayTrack: (track: Track) => void;
  onRemoveTrack: (trackId: string) => void;
  onClearUpcoming: () => void;
}

export function QueueDrawer({
  open,
  queue,
  currentTrack,
  isPlaying,
  onClose,
  onPlayTrack,
  onRemoveTrack,
  onClearUpcoming,
}: QueueDrawerProps) {
  const { t } = useI18n();

  const currentIdx = currentTrack
    ? queue.findIndex((item) => item.id === currentTrack.id)
    : -1;
  const upNextTracks = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="queue-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px]"
            onClick={onClose}
          />

          <motion.aside
            key="queue-drawer-panel"
            role="dialog"
            aria-label={t.queue.title}
            initial={{ x: 390, opacity: 0.85 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 390, opacity: 0.85 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            className="fixed inset-y-3 right-3 z-50 w-[min(360px,calc(100vw-24px))] flex flex-col glass-panel p-4 gap-3.5 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 shrink-0 px-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'rgba(var(--accent-rgb), 0.16)',
                    color: 'var(--accent)',
                  }}
                >
                  <ListMusic className="w-4 h-4" />
                </span>
                <h2 className="font-display text-base font-semibold tracking-tight truncate">
                  {t.queue.title}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {upNextTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearUpcoming}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 hover:bg-white/10 transition-colors cursor-pointer"
                    style={{ color: 'var(--fg-secondary)' }}
                    title={t.queue.clear}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.queue.clear}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                  aria-label={t.common.closeModal}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Now Playing */}
            {currentTrack && (
              <div className="shrink-0 space-y-1.5">
                <div
                  className="px-1 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  {t.queue.nowPlaying}
                </div>

                <button
                  type="button"
                  onClick={() => onPlayTrack(currentTrack)}
                  className="w-full text-left flex items-center gap-3 p-2.5 rounded-xl transition-colors cursor-pointer border border-white/10"
                  style={{
                    backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
                  }}
                  title={isPlaying ? t.common.pauseTitle(currentTrack.title) : t.common.playTitle(currentTrack.title)}
                >
                  <div className="relative shrink-0">
                    <Artwork
                      src={currentTrack.artwork}
                      alt={currentTrack.title}
                      className="w-11 h-11"
                      rounded="rounded-lg"
                    />
                    <div
                      className="absolute inset-0 rounded-lg bg-black/35 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 text-white fill-white" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-semibold truncate"
                      style={{ color: 'var(--accent)' }}
                    >
                      {currentTrack.title}
                    </div>
                    <div
                      className="text-xs truncate"
                      style={{ color: 'var(--fg-secondary)' }}
                    >
                      {currentTrack.artist}
                    </div>
                  </div>

                  <span
                    className="text-[11px] font-mono-num shrink-0"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    {currentTrack.duration > 0 ? formatTime(currentTrack.duration) : ''}
                  </span>
                </button>
              </div>
            )}

            {/* Up Next List */}
            <div className="flex-1 min-h-0 flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-1 shrink-0">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  {t.queue.upNext}
                </span>
                {upNextTracks.length > 0 && (
                  <span
                    className="text-[11px] font-mono-num"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    {t.common.songs(upNextTracks.length)}
                  </span>
                )}
              </div>

              {upNextTracks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4 gap-2">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center"
                    style={{ background: 'rgba(148,163,184,0.12)', color: 'var(--fg-muted)' }}
                  >
                    <ListMusic className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-medium">{t.queue.emptyTitle}</div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {t.queue.emptyHint}
                  </p>
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto glass-scroll space-y-1">
                  {upNextTracks.map((track, idx) => (
                    <div
                      key={`${track.id}-${idx}`}
                      className="group flex items-center gap-2.5 p-2 rounded-xl glass-row transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                        title={t.common.playTitle(track.title)}
                      >
                        <span
                          className="w-4 text-center text-[11px] font-mono-num shrink-0"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          {idx + 1}
                        </span>
                        <Artwork
                          src={track.artwork}
                          alt={track.title}
                          className="w-10 h-10 shrink-0"
                          rounded="rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium truncate">
                            {track.title}
                          </div>
                          <div
                            className="text-xs truncate"
                            style={{ color: 'var(--fg-muted)' }}
                          >
                            {track.artist}
                          </div>
                        </div>
                      </button>

                      <span
                        className="text-[11px] font-mono-num shrink-0 group-hover:hidden"
                        style={{ color: 'var(--fg-muted)' }}
                      >
                        {track.duration > 0 ? formatTime(track.duration) : ''}
                      </span>

                      <button
                        type="button"
                        onClick={() => onRemoveTrack(track.id)}
                        className="hidden group-hover:flex w-7 h-7 rounded-lg items-center justify-center shrink-0 hover:bg-white/10 transition-colors cursor-pointer"
                        style={{ color: 'var(--fg-muted)' }}
                        aria-label={t.queue.removeTrack}
                        title={t.queue.removeTrack}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
