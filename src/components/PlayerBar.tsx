import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Heart,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume1,
  Volume2,
  VolumeX,
  AlignLeft,
  Activity,
  Sliders,
  ListMusic,
  Plus,
  Download,
} from 'lucide-react';
import type { AudioSettings, RepeatMode, ThemeSettings, Track } from '../types/music';
import { Artwork } from './Artwork';
import { VisualizerCanvas } from './VisualizerCanvas';
import { AudioStudioPopover } from './AudioStudioPopover';
import { DownloadPopover } from './DownloadPopover';
import { formatTime } from '../lib/storage';
import { useI18n } from '../lib/i18n';
import { resolveThemeColors } from '../lib/theme';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  isSynthetic: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  isSaved: boolean;
  activeView: string;
  queueOpen: boolean;
  audioPopoverOpen: boolean;
  audioSettings: AudioSettings;
  settings: ThemeSettings;
  coverColor: string | null;
  coverSecondaryColor?: string | null;
  coverAverageColor?: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleSave: () => void;
  onAddToPlaylist?: () => void;
  onNotify?: (message: string) => void;
  onOpenLyrics: () => void;
  onOpenVisualizer: () => void;
  onToggleQueue: () => void;
  onToggleAudioPopover: () => void;
  onCloseAudioPopover: () => void;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onResetAudio: () => void;
  onSearchDirectAudio?: (query: string) => void;
  canInstallYtDlp?: boolean;
  installingYtDlp?: boolean;
  onInstallYtDlp?: () => void;
}

export function PlayerBar({
  currentTrack,
  isPlaying,
  isBuffering = false,
  isSynthetic,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  isSaved,
  activeView,
  queueOpen,
  audioPopoverOpen,
  audioSettings,
  settings,
  coverColor,
  coverSecondaryColor,
  coverAverageColor,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleSave,
  onAddToPlaylist,
  onNotify,
  onOpenLyrics,
  onOpenVisualizer,
  onToggleQueue,
  onToggleAudioPopover,
  onCloseAudioPopover,
  onUpdateAudio,
  onResetAudio,
  onSearchDirectAudio,
  canInstallYtDlp,
  installingYtDlp,
  onInstallYtDlp,
}: PlayerBarProps) {
  const { t } = useI18n();
  const [volumePopoverOpen, setVolumePopoverOpen] = useState(false);
  const [downloadPopoverOpen, setDownloadPopoverOpen] = useState(false);
  const volumePopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!volumePopoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (volumePopRef.current && !volumePopRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest('[data-volume-popover-trigger="true"]')) return;
        setVolumePopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVolumePopoverOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [volumePopoverOpen]);

  useEffect(() => {
    if (audioPopoverOpen) {
      if (volumePopoverOpen) setVolumePopoverOpen(false);
      if (downloadPopoverOpen) setDownloadPopoverOpen(false);
    }
  }, [audioPopoverOpen, volumePopoverOpen, downloadPopoverOpen]);

  useEffect(() => {
    if (queueOpen && downloadPopoverOpen) {
      setDownloadPopoverOpen(false);
    }
  }, [queueOpen, downloadPopoverOpen]);

  const safeDuration = duration > 0 ? duration : currentTrack?.duration || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const effectiveVolume = muted ? 0 : volume;
  const volumePct = Math.round(effectiveVolume * 100);

  return (
    <footer className="relative z-30 shrink-0 px-3 pb-3 pt-1">
      <div className="glass-bar rounded-2xl px-4 py-2.5 grid grid-cols-1 md:grid-cols-[minmax(200px,1fr)_minmax(280px,1.4fr)_minmax(190px,1fr)] items-center gap-4">
        {/* Left: Current Track Info */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenLyrics}
            className="shrink-0 rounded-xl overflow-hidden cursor-pointer transition-transform hover:scale-[1.03]"
            title={t.player.openLyrics}
            aria-label={t.player.openLyrics}
          >
            <Artwork
              src={currentTrack?.artwork}
              alt={currentTrack?.title || t.player.noTrack}
              className="w-12 h-12"
              rounded="rounded-xl"
            />
          </button>

          <div className="min-w-0 flex-1">
            {currentTrack ? (
              <>
                <button
                  type="button"
                  onClick={onOpenLyrics}
                  className="block w-full text-left text-sm font-semibold truncate hover:underline cursor-pointer"
                >
                  {currentTrack.title}
                </button>
                <div className="flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--fg-muted)' }}>
                  <span className="truncate">{currentTrack.artist}</span>
                  {currentTrack.source === 'ytmusic' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {isBuffering
                          ? t.common.loadingAudio
                          : currentTrack.soundcloudId ||
                              currentTrack.streamUrl?.startsWith('/api/youtube/audio/') ||
                              currentTrack.streamUrl?.startsWith('blob:')
                            ? t.common.directAudio
                            : 'YouTube Music'}
                      </span>
                    </>
                  )}
                  {currentTrack.source === 'soundcloud' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {isBuffering
                          ? t.common.loadingAudio
                          : currentTrack.isFullStream
                            ? 'SoundCloud'
                            : t.common.scPreview}
                      </span>
                    </>
                  )}
                  {currentTrack.source === 'audius' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {isBuffering ? t.common.loadingAudio : 'Audius'}
                      </span>
                    </>
                  )}
                  {currentTrack.source === 'spotify' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {isBuffering
                          ? t.common.loadingAudio
                          : currentTrack.streamUrl?.startsWith('/api/youtube/audio/') ||
                              currentTrack.streamUrl?.startsWith('blob:') ||
                              currentTrack.soundcloudId
                            ? t.common.directAudio
                            : 'Spotify'}
                      </span>
                    </>
                  )}
                  {currentTrack.source === 'itunes' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {isBuffering
                          ? t.common.loadingAudio
                          : currentTrack.youtubeId || currentTrack.soundcloudId
                            ? t.common.fullSong
                            : currentTrack.previewFallback
                              ? t.common.preview30s
                              : t.common.matchingFull}
                      </span>
                    </>
                  )}
                  {currentTrack.source === 'youtube' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {isBuffering
                          ? t.common.loadingAudio
                          : currentTrack.soundcloudId ||
                              currentTrack.streamUrl?.startsWith('/api/youtube/audio/') ||
                              currentTrack.streamUrl?.startsWith('blob:')
                            ? t.common.directAudio
                            : 'YouTube'}
                      </span>
                    </>
                  )}
                  {currentTrack.source === 'local' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">{t.common.localShort}</span>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div>
                <div className="text-sm font-medium opacity-75">{t.player.nothingPlaying}</div>
                <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                  {t.player.selectTrack}
                </div>
              </div>
            )}
          </div>

          {currentTrack && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={onToggleSave}
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10 transition-colors cursor-pointer"
                style={isSaved ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
                aria-label={isSaved ? t.common.removeFromLibrary : t.common.saveToLibrary}
                title={isSaved ? t.common.savedInLibrary : t.common.saveToLibrary}
              >
                <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>

              {onAddToPlaylist && (
                <button
                  type="button"
                  onClick={() => {
                    setDownloadPopoverOpen(false);
                    setVolumePopoverOpen(false);
                    if (audioPopoverOpen) onCloseAudioPopover();
                    onAddToPlaylist();
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                  aria-label={t.player.addToPlaylist}
                  title={t.player.addToPlaylist}
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}

              <div className="relative shrink-0">
                <button
                  type="button"
                  data-download-popover-trigger="true"
                  onClick={() => {
                    setVolumePopoverOpen(false);
                    if (audioPopoverOpen) onCloseAudioPopover();
                    setDownloadPopoverOpen((open) => !open);
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10 transition-colors cursor-pointer"
                  style={downloadPopoverOpen ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
                  aria-label={t.player.downloadTrack}
                  title={t.player.downloadTrack}
                  aria-expanded={downloadPopoverOpen}
                >
                  <Download className="w-4 h-4" />
                </button>

                <DownloadPopover
                  open={downloadPopoverOpen}
                  currentTrack={currentTrack}
                  onClose={() => setDownloadPopoverOpen(false)}
                  onNotify={onNotify}
                />
              </div>
            </div>
          )}
        </div>

        {/* Center: Transport & Scrubber */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              style={shuffle ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
              aria-label={t.player.toggleShuffle}
              title={t.player.shuffle}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              disabled={!currentTrack}
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              aria-label={t.player.prev}
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!currentTrack}
              className="w-10 h-10 rounded-full flex items-center justify-center accent-btn disabled:opacity-40 cursor-pointer shrink-0"
              aria-label={isPlaying ? t.player.pause : t.player.play}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!currentTrack}
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              aria-label={t.player.next}
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              style={repeat !== 'off' ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
              aria-label={t.player.repeat(repeat)}
              title={t.player.repeat(repeat)}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span
              className="text-[11px] font-mono-num w-10 text-right shrink-0"
              style={{ color: 'var(--fg-muted)' }}
            >
              {formatTime(currentTime)}
            </span>
            <div className="relative flex-1 flex items-center">
              <div
                className="pointer-events-none absolute left-0 h-[5px] rounded-full"
                style={{
                  width: `${progressPct}%`,
                  background: 'var(--accent)',
                }}
              />
              <input
                type="range"
                min={0}
                max={safeDuration || 100}
                step={0.1}
                value={Math.min(currentTime, safeDuration || 100)}
                onChange={(e) => onSeek(Number(e.target.value))}
                disabled={!currentTrack}
                className="w-full glass-slider relative z-10 disabled:opacity-40"
                aria-label={t.player.seek}
              />
            </div>
            <span
              className="text-[11px] font-mono-num w-10 shrink-0"
              style={{ color: 'var(--fg-muted)' }}
            >
              {formatTime(safeDuration)}
            </span>
          </div>
        </div>

        {/* Right: Mini Visualizer, Mode Actions & Volume */}
        <div className="flex items-center justify-end gap-2">
          {settings.compactVisualizerInPlayer && (
            <button
              type="button"
              onClick={onOpenVisualizer}
              className="hidden xl:block w-24 h-8 rounded-lg overflow-hidden hover:bg-white/10 transition-colors cursor-pointer px-1"
              title={t.player.openVisualizer}
              aria-label={t.player.openVisualizer}
            >
              <VisualizerCanvas
                isPlaying={isPlaying}
                isSynthetic={isSynthetic}
                currentTime={currentTime}
                style={settings.visualizerStyle === 'orb' || settings.visualizerStyle === 'particles' ? 'bars' : settings.visualizerStyle}
                colorMode={settings.visualizerColorMode}
                accentColor={resolveThemeColors(settings, coverAverageColor).visualizerColor}
                coverColor={coverColor}
                coverSecondaryColor={coverSecondaryColor}
                sensitivity={settings.visualizerSensitivity}
                mirror={settings.visualizerMirror}
                compact
              />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLyrics}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
            style={activeView === 'lyrics' ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
            title={t.player.lyricsTitle}
            aria-label={t.player.lyricsTitle}
          >
            <AlignLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenVisualizer}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
            style={activeView === 'visualizer' ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
            title={t.player.visualizerTitle}
            aria-label={t.player.visualizerTitle}
          >
            <Activity className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setVolumePopoverOpen(false);
              onToggleQueue();
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
            style={queueOpen ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
            title={t.player.queueTitle}
            aria-label={t.player.queueTitle}
            aria-expanded={queueOpen}
          >
            <ListMusic className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              data-audio-popover-trigger="true"
              onClick={() => {
                setVolumePopoverOpen(false);
                onToggleAudioPopover();
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              style={audioPopoverOpen ? { color: 'var(--accent)' } : { color: 'var(--fg-muted)' }}
              title={t.player.audioStudioTitle}
              aria-label={t.player.audioStudioTitle}
              aria-expanded={audioPopoverOpen}
            >
              <Sliders className="w-4 h-4" />
            </button>

            <AudioStudioPopover
              open={audioPopoverOpen}
              audioSettings={audioSettings}
              currentTrack={currentTrack}
              isYouTubeBacked={isSynthetic}
              canInstallYtDlp={canInstallYtDlp}
              installingYtDlp={installingYtDlp}
              onClose={onCloseAudioPopover}
              onUpdateAudio={onUpdateAudio}
              onResetAudio={onResetAudio}
              onSearchDirectAudio={onSearchDirectAudio}
              onInstallYtDlp={onInstallYtDlp}
            />
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              data-volume-popover-trigger="true"
              onClick={() => {
                if (audioPopoverOpen) onCloseAudioPopover();
                if (downloadPopoverOpen) setDownloadPopoverOpen(false);
                setVolumePopoverOpen((open) => !open);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                onToggleMute();
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              style={
                volumePopoverOpen || muted || volume === 0
                  ? { color: 'var(--accent)' }
                  : { color: 'var(--fg-muted)' }
              }
              title={t.player.volumeControl}
              aria-label={t.player.volumeControl}
              aria-expanded={volumePopoverOpen}
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : volume < 0.5 ? (
                <Volume1 className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <AnimatePresence>
              {volumePopoverOpen && (
                <motion.div
                  key="volume-popover"
                  ref={volumePopRef}
                  role="dialog"
                  aria-label={t.player.volumeControl}
                  initial={{ opacity: 0, scale: 0.72, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.72, y: 10 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute bottom-[calc(100%+18px)] right-0 z-50 w-12 py-3 px-2 origin-bottom flex flex-col items-center gap-2.5 glass-bar rounded-2xl shadow-2xl"
                >
                  <span
                    className="text-[11px] font-mono-num font-medium select-none"
                    style={{ color: 'var(--fg-secondary)' }}
                  >
                    {volumePct}%
                  </span>

                  <div className="relative h-28 w-7 flex items-center justify-center">
                    <div className="relative w-28 h-5 -rotate-90 flex items-center shrink-0">
                      <div
                        className="pointer-events-none absolute left-0 h-[5px] rounded-full"
                        style={{
                          width: `${volumePct}%`,
                          background: 'var(--accent)',
                        }}
                      />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={effectiveVolume}
                        onChange={(e) => onVolumeChange(Number(e.target.value))}
                        className="w-full glass-slider relative z-10"
                        aria-label={t.player.volume}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
                    style={
                      muted || volume === 0
                        ? { color: 'var(--accent)' }
                        : { color: 'var(--fg-secondary)' }
                    }
                    title={muted ? t.player.unmute : t.player.mute}
                    aria-label={muted ? t.player.unmute : t.player.mute}
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </footer>
  );
}
