import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  RefreshCw,
  Music2,
  X,
  Check,
  Image as ImageIcon,
  AlignLeft,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Settings,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Menu,
  ChevronLeft,
  Plus,
  Search,
  FileText,
} from 'lucide-react';
import type {
  LyricsData,
  LyricsSourceId,
  RepeatMode,
  ThemeSettings,
  Track,
  VisualizerColorMode,
  VisualizerStyle,
} from '../types/music';
import { Artwork } from './Artwork';
import { VisualizerCanvas } from './VisualizerCanvas';
import { formatTime, parseCustomLrc } from '../lib/storage';
import { ACCENT_SWATCHES, getContrastText, hexToRgb, lightenHex, resolveThemeColors } from '../lib/theme';
import { transliterateCyrillicToLatin } from '../lib/transliterate';
import { useI18n } from '../lib/i18n';

interface LyricsViewProps {
  currentTrack: Track | null;
  currentTime: number;
  duration?: number;
  isPlaying: boolean;
  isSynthetic: boolean;
  settings: ThemeSettings;
  coverColor: string | null;
  coverSecondaryColor?: string | null;
  coverAverageColor?: string | null;
  customLyricsMap: Record<string, string>;
  onSaveCustomLyrics: (trackId: string, raw: string) => void;
  onUpdateSettings: (patch: Partial<ThemeSettings>) => void;
  onSeek: (time: number) => void;
  coverOnly?: boolean;
  onToggleCoverOnly?: () => void;
  onTogglePlay?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  shuffle?: boolean;
  repeat?: RepeatMode;
  onToggleShuffle?: () => void;
  onCycleRepeat?: () => void;
  volume?: number;
  muted?: boolean;
  onVolumeChange?: (vol: number) => void;
  onToggleMute?: () => void;
  onOpenMenu?: () => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
  onAddToPlaylist?: () => void;
}

const SOURCE_OPTIONS: Array<{ id: LyricsSourceId; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'lrclib', label: 'LRCLIB' },
  { id: 'genius', label: 'Genius' },
  { id: 'karaoketexty', label: 'KaraokeTexty.cz' },
];

const VIZ_STYLE_OPTIONS: VisualizerStyle[] = ['bars', 'wave', 'orb', 'particles', 'oscilloscope'];
const VIZ_COLOR_OPTIONS: VisualizerColorMode[] = ['accent', 'cover', 'spectrum', 'mono'];

export function LyricsView({
  currentTrack,
  currentTime,
  duration = 0,
  isPlaying,
  isSynthetic,
  settings,
  coverColor,
  coverSecondaryColor,
  coverAverageColor,
  customLyricsMap,
  onSaveCustomLyrics,
  onUpdateSettings,
  onSeek,
  coverOnly = false,
  onToggleCoverOnly,
  onTogglePlay,
  onPrev,
  onNext,
  shuffle = false,
  repeat = 'off',
  onToggleShuffle,
  onCycleRepeat,
  volume = 0.8,
  muted = false,
  onVolumeChange,
  onToggleMute,
  onOpenMenu,
  canGoBack = false,
  onGoBack,
  onAddToPlaylist,
}: LyricsViewProps) {
  const { t } = useI18n();
  const resolvedColors = resolveThemeColors(settings, coverAverageColor);
  const [source, setSource] = useState<LyricsSourceId>('auto');
  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [manualQueryTitle, setManualQueryTitle] = useState('');
  const [manualQueryArtist, setManualQueryArtist] = useState('');
  const [showManualSearch, setShowManualSearch] = useState(false);
  const [showSourceMenu, setShowSourceMenu] = useState(false);
  const [showSettingsPopover, setShowSettingsPopover] = useState(false);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const sourceMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsPopoverRef = useRef<HTMLDivElement | null>(null);
  const lastLyricsFetchRef = useRef<{
    trackId: string;
    source: LyricsSourceId;
    duration: number;
  } | null>(null);

  useEffect(() => {
    if (!showSettingsPopover && !showSourceMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        showSettingsPopover &&
        settingsPopoverRef.current &&
        !settingsPopoverRef.current.contains(e.target as Node)
      ) {
        setShowSettingsPopover(false);
      }
      if (
        showSourceMenu &&
        sourceMenuRef.current &&
        !sourceMenuRef.current.contains(e.target as Node)
      ) {
        setShowSourceMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSettingsPopover(false);
        setShowSourceMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSettingsPopover, showSourceMenu]);

  const loadLyrics = async (
    track: Track,
    selectedSource: LyricsSourceId,
    overrideTitle?: string,
    overrideArtist?: string,
    explicitDuration?: number
  ) => {
    const requestedDuration = Math.round(
      explicitDuration !== undefined ? explicitDuration : track.duration || 0
    );
    lastLyricsFetchRef.current = {
      trackId: track.id,
      source: selectedSource,
      duration: requestedDuration,
    };

    const customRaw = !overrideTitle && selectedSource === 'auto' ? customLyricsMap[track.id] : undefined;
    if (customRaw) {
      const parsed = parseCustomLrc(customRaw);
      setLyrics({
        source: 'custom',
        matchedTitle: track.title,
        matchedArtist: track.artist,
        synced: parsed.length > 0,
        lines:
          parsed.length > 0
            ? parsed
            : customRaw.split(/\r?\n/).map((text) => ({ time: -1, text })),
        plainLyrics: customRaw,
        rawLrc: parsed.length > 0 ? customRaw : undefined,
      });
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        title: overrideTitle || track.title,
        artist: overrideArtist !== undefined ? overrideArtist : track.artist,
        album: track.album || '',
        duration: String(requestedDuration),
        source: selectedSource,
      });
      const res = await fetch(`/api/lyrics?${params.toString()}`);
      if (!res.ok) throw new Error('Request failed');
      const data = (await res.json()) as { lyrics: LyricsData | null };
      setLyrics(data.lyrics);
      if (!data.lyrics) {
        setError(
          t.lyrics.notFound(
            selectedSource === 'auto'
              ? 'LRCLIB, Genius, KaraokeTexty.cz'
              : SOURCE_OPTIONS.find((s) => s.id === selectedSource)?.label || ''
          )
        );
      }
    } catch {
      setError(t.lyrics.connectError);
      setLyrics(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!currentTrack) {
      lastLyricsFetchRef.current = null;
      setLyrics(null);
      setError(null);
      return;
    }
    setManualQueryTitle(currentTrack.title);
    setManualQueryArtist(currentTrack.artist);
    loadLyrics(currentTrack, source);
  }, [currentTrack?.id, source, customLyricsMap[currentTrack?.id || '']]);

  // If the actual playing audio duration shifts sharply from metadata (e.g. video with an intro),
  // re-fetch lyrics with the real duration so wrong-timed synced LRC lines aren't shown.
  useEffect(() => {
    if (!currentTrack || duration <= 30) return;
    if (source === 'auto' && customLyricsMap[currentTrack.id]) return;
    const last = lastLyricsFetchRef.current;
    if (!last || last.trackId !== currentTrack.id || last.source !== source) return;
    const roundedDur = Math.round(duration);
    if (Math.abs(roundedDur - last.duration) <= 20) return;
    loadLyrics(currentTrack, source, undefined, undefined, roundedDur);
  }, [currentTrack?.id, duration, source]);

  const effectiveTime = currentTime + settings.lyricsOffsetSec;

  const activeIndex = useMemo(() => {
    if (!lyrics || !lyrics.synced || lyrics.lines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].time <= effectiveTime + 0.08) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, effectiveTime]);

  useEffect(() => {
    if (activeLineRef.current && lyrics?.synced) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, lyrics?.synced]);

  useEffect(() => {
    const container = lyricsScrollRef.current;
    if (!container) return;

    let rafId = 0;
    const applyBottomTextBlur = () => {
      rafId = 0;
      const cRect = container.getBoundingClientRect();
      if (!cRect.height) return;
      const blurZonePx = Math.min(185, cRect.height * 0.25);
      const items = container.querySelectorAll<HTMLElement>('[data-lyric-line]');
      for (let i = 0; i < items.length; i++) {
        const el = items[i];
        const r = el.getBoundingClientRect();
        const midY = r.top + r.height * 0.5;
        const distFromBottom = cRect.bottom - midY;
        if (distFromBottom < blurZonePx) {
          const t = Math.max(0, Math.min(1, 1 - distFromBottom / blurZonePx));
          const blurPx = Math.pow(t, 1.35) * 6.5;
          el.style.filter = blurPx > 0.12 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
        } else if (el.style.filter && el.style.filter !== 'none') {
          el.style.filter = 'none';
        }
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(applyBottomTextBlur);
    };

    schedule();
    container.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(container);

    // Smoothly track auto scrollIntoView transitions for ~450ms when active line advances
    let trackUntil = performance.now() + 450;
    let trackRaf = 0;
    const trackSmoothScroll = () => {
      applyBottomTextBlur();
      if (performance.now() < trackUntil) {
        trackRaf = window.requestAnimationFrame(trackSmoothScroll);
      }
    };
    trackRaf = window.requestAnimationFrame(trackSmoothScroll);

    return () => {
      container.removeEventListener('scroll', schedule);
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (trackRaf) window.cancelAnimationFrame(trackRaf);
    };
  }, [lyrics, activeIndex, settings.lyricsFontSize, loading, coverOnly]);

  const wholeScreenCover = Boolean(settings.wholeScreenCover && coverOnly && currentTrack);
  const tempCoverColor = useMemo(() => {
    if (!wholeScreenCover) return null;
    const raw = coverColor || coverAverageColor || null;
    if (!raw) return null;
    const { r, g, b } = hexToRgb(raw);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;
    if (sat > 0.25) {
      if (max >= 175) return raw;
      const boost = 195 / Math.max(1, max);
      const toHex = (n: number) =>
        Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
      return `#${toHex(r * boost)}${toHex(g * boost)}${toHex(b * boost)}`;
    }
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq < 95 ? lightenHex(raw, 0.35) : raw;
  }, [wholeScreenCover, coverColor, coverAverageColor]);
  const tempCoverRgb = useMemo(() => (tempCoverColor ? hexToRgb(tempCoverColor) : null), [tempCoverColor]);
  const controlTextPrimary = wholeScreenCover
    ? tempCoverColor || '#ffffff'
    : 'var(--fg-primary)';
  const controlTextSecondary = wholeScreenCover
    ? tempCoverRgb
      ? `rgba(${tempCoverRgb.r}, ${tempCoverRgb.g}, ${tempCoverRgb.b}, 0.85)`
      : 'rgba(255,255,255,0.82)'
    : 'var(--fg-secondary)';
  const controlTextMuted = wholeScreenCover
    ? tempCoverRgb
      ? `rgba(${tempCoverRgb.r}, ${tempCoverRgb.g}, ${tempCoverRgb.b}, 0.7)`
      : 'rgba(255,255,255,0.68)'
    : 'var(--fg-muted)';

  const topLeftNav = (
    <div
      className={`flex items-center gap-1.5 shrink-0 ${
        wholeScreenCover
          ? 'bg-black/40 backdrop-blur-md border border-white/12 rounded-xl p-0.5 shadow-lg'
          : ''
      }`}
    >
      {onOpenMenu && (
        <button
          type="button"
          onClick={onOpenMenu}
          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
          style={{ color: controlTextSecondary }}
          aria-label={t.nav.openMenu}
          title={t.nav.menu}
        >
          <Menu className="w-4 h-4" />
        </button>
      )}
      {onGoBack && (
        <button
          type="button"
          onClick={onGoBack}
          disabled={!canGoBack}
          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
          style={{ color: controlTextPrimary }}
          aria-label={t.nav.goBack}
          title={t.nav.goBack}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  if (!currentTrack) {
    return (
      <div className="relative h-full flex flex-col px-5 sm:px-7 pt-4 pb-6">
        <div className="flex items-center justify-between shrink-0">{topLeftNav}</div>
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 glass-panel-subtle"
            style={{ color: 'var(--accent)' }}
          >
            <Music2 className="w-8 h-8" />
          </div>
          <h2 className="font-display text-2xl font-semibold mb-2">{t.lyrics.noTrackTitle}</h2>
          <p className="text-sm max-w-md" style={{ color: 'var(--fg-muted)' }}>
            {t.lyrics.noTrackHint}
          </p>
        </div>
      </div>
    );
  }

  const sourceDisplayName =
    lyrics?.source === 'lrclib'
      ? 'LRCLIB'
      : lyrics?.source === 'genius'
        ? 'Genius'
        : lyrics?.source === 'karaoketexty'
          ? 'KaraokeTexty.cz'
          : lyrics?.source === 'custom'
            ? t.lyrics.customLrc
            : '';

  const currentSourceBadgeLabel =
    source === 'auto'
      ? sourceDisplayName || t.lyrics.auto
      : SOURCE_OPTIONS.find((s) => s.id === source)?.label || t.lyrics.auto;

  const safeDuration = duration > 0 ? duration : currentTrack.duration || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const bottomVizEnabled = settings.lyricsVisualizerEnabled ?? true;
  const romanizeCyrillic = settings.lyricsRomanizeCyrillic ?? true;
  const scaleCover = settings.coverScaleWithSpace ?? false;
  const wholeScreenEnabled = settings.wholeScreenCover ?? false;
  const wholeScreenCoverUI = settings.wholeScreenCoverUI ?? true;
  const showWholeScreenUI = !wholeScreenCover || wholeScreenCoverUI;
  const noLyricsFound = !coverOnly && !loading && Boolean(error && !lyrics);
  const orbAroundCover =
    coverOnly && !wholeScreenCover && bottomVizEnabled && settings.visualizerStyle === 'orb';
  const centeredMirroredViz = noLyricsFound || (coverOnly && !wholeScreenCover && !orbAroundCover);
  const coverTintEnabled = settings.coverTintEnabled ?? false;
  const coverTintActive = coverTintEnabled && !wholeScreenCover;
  const coverTintFromCover = settings.coverTintFromCover ?? false;
  const coverTintColor =
    coverTintFromCover && coverAverageColor
      ? coverAverageColor
      : settings.coverTintColor || '#ff4545';
  const coverTintRgb = useMemo(() => hexToRgb(coverTintColor), [coverTintColor]);
  const coverTintFilterId = `velo-cover-tint-${coverTintColor.replace(/[^a-f0-9]/gi, '').toLowerCase() || 'ff4545'}`;
  const coverTintStyle: CSSProperties | undefined = useMemo(
    () => (coverTintActive ? { filter: `url(#${coverTintFilterId})` } : undefined),
    [coverTintActive, coverTintFilterId]
  );
  const displayLyricText = (text: string) =>
    romanizeCyrillic ? transliterateCyrillicToLatin(text) : text;
  const slideTransition = { duration: 0.48, ease: [0.22, 1, 0.36, 1] as const };
  const wholeScreenColorVars: CSSProperties | undefined =
    wholeScreenCover && tempCoverColor && tempCoverRgb
      ? ({
          '--accent': tempCoverColor,
          '--accent-rgb': `${tempCoverRgb.r}, ${tempCoverRgb.g}, ${tempCoverRgb.b}`,
          '--accent-contrast': getContrastText(tempCoverColor),
          '--lyrics-color': tempCoverColor,
          '--lyrics-color-rgb': `${tempCoverRgb.r}, ${tempCoverRgb.g}, ${tempCoverRgb.b}`,
        } as CSSProperties)
      : undefined;

  return (
    <div
      className={`relative h-full flex flex-col overflow-hidden ${wholeScreenCover ? 'bg-black' : ''}`}
      style={wholeScreenColorVars}
    >
      {/* 3-stop luminance gradient map: 0% = black, 50% = chosen tint color, 100% = white */}
      {coverTintActive && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        >
          <defs>
            <filter
              id={coverTintFilterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                type="matrix"
                values="0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0"
              />
              <feComponentTransfer>
                <feFuncR type="table" tableValues={`0 ${(coverTintRgb.r / 255).toFixed(4)} 1`} />
                <feFuncG type="table" tableValues={`0 ${(coverTintRgb.g / 255).toFixed(4)} 1`} />
                <feFuncB type="table" tableValues={`0 ${(coverTintRgb.b / 255).toFixed(4)} 1`} />
              </feComponentTransfer>
            </filter>
          </defs>
        </svg>
      )}
      {/* Whole Screen Cover Layers: blurred full-bleed backdrop + sharp top-to-bottom cover */}
      {wholeScreenCover && (
        <>
          <div
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-black"
            aria-hidden="true"
          >
            {currentTrack.artwork ? (
              <img
                src={currentTrack.artwork}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-[1.18] blur-[54px] brightness-[0.55] saturate-[1.3]"
              />
            ) : (
              <div
                className="w-full h-full"
                style={{
                  background: `radial-gradient(circle at center, ${coverColor || 'var(--accent)'}55 0%, #09090b 75%)`,
                }}
              />
            )}
            <div className="absolute inset-0 bg-black/20" />
          </div>

          <div
            className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center overflow-hidden"
            aria-hidden="true"
          >
            {currentTrack.artwork ? (
              <img
                src={currentTrack.artwork}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="h-full w-auto max-w-full object-contain shadow-[0_0_90px_rgba(0,0,0,0.65)]"
              />
            ) : (
              <div className="h-full max-w-full aspect-square flex items-center justify-center bg-black/35">
                <Music2 className="w-24 h-24 text-white/35" />
              </div>
            )}
          </div>

          {/* Subtle readability scrim behind top controls */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-24"
            aria-hidden="true"
            style={{
              background: 'linear-gradient(to bottom, rgba(0,0,0,0.52) 0%, rgba(0,0,0,0.18) 55%, transparent 100%)',
            }}
          />

          {/* Subtle readability scrim behind right-side lyrics when split view is open */}
          {!coverOnly && (
            <div
              className="pointer-events-none absolute inset-y-0 right-0 z-[5] w-full lg:w-[62%]"
              aria-hidden="true"
              style={{
                background:
                  'linear-gradient(to left, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.44) 68%, transparent 100%)',
              }}
            />
          )}
        </>
      )}

      {/* Top Bar: Left (Menu + Back Arrow) | Upper-Right (Settings + Lyric Source + Cover Mode) or Show Lyrics icon */}
      <div className="relative z-30 shrink-0 flex items-center justify-between gap-4 px-5 sm:px-8 pt-3.5 pb-1">
        <div className="flex items-center">{topLeftNav}</div>

        <div
          className={`flex items-center justify-end gap-1.5 ${
            wholeScreenCover
              ? 'bg-black/40 backdrop-blur-md border border-white/12 rounded-xl p-0.5 shadow-lg'
              : ''
          }`}
        >
              {/* Settings Button (Lyric Color & Visualizer) */}
              <div ref={settingsPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsPopover((v) => !v);
                    setShowSourceMenu(false);
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
                  style={{
                    color: showSettingsPopover ? 'var(--accent)' : controlTextSecondary,
                  }}
                  title={t.lyrics.customize}
                  aria-label={t.lyrics.customize}
                  aria-expanded={showSettingsPopover}
                >
                  <Settings className="w-[17px] h-[17px]" strokeWidth={2} />
                </button>

                <AnimatePresence>
                  {showSettingsPopover && (
                    <motion.div
                      key="lyrics-settings-popover"
                      initial={{ opacity: 0, scale: 0.92, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      style={{ transformOrigin: 'top right', backgroundColor: 'rgba(var(--glass-base-rgb), 0.92)' }}
                      className="absolute right-0 top-10 z-50 w-72 max-h-[70vh] overflow-y-auto glass-scroll glass-bar rounded-2xl p-3.5 space-y-3 shadow-2xl"
                    >
                      {/* Lyrics Color */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] leading-tight">
                          <span className="font-medium" style={{ color: 'var(--fg-primary)' }}>
                            {t.lyrics.lyricsColor}
                          </span>
                          <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                            {settings.lyricsFromCover
                              ? `${t.lyrics.coverShort} · ${resolvedColors.lyricsColor.toUpperCase()}`
                              : (settings.lyricsColor || settings.accentColor).toUpperCase()}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            title={t.lyrics.coverTooltip}
                            aria-label={t.lyrics.coverTooltip}
                            onClick={() => onUpdateSettings({ lyricsFromCover: true })}
                            className="color-swatch keep-circle w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shrink-0"
                            style={
                              settings.lyricsFromCover
                                ? { boxShadow: `0 0 0 1.5px ${coverAverageColor || 'var(--accent)'}` }
                                : undefined
                            }
                          >
                            <span
                              className={`${settings.lyricsFromCover ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                              style={{
                                background:
                                  coverAverageColor ||
                                  'conic-gradient(from 135deg, #7c50ff, #508bff, #caffe9, #faff6e, #fbcaff, #7c50ff)',
                              }}
                            >
                              {currentTrack?.artwork ? (
                                <img
                                  src={currentTrack.artwork}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="w-2.5 h-2.5 text-white drop-shadow" />
                              )}
                            </span>
                          </button>
                          {ACCENT_SWATCHES.map((swatch) => {
                            const activeColor = (settings.lyricsColor || settings.accentColor).toLowerCase();
                            const selected =
                              !settings.lyricsFromCover && activeColor === swatch.value.toLowerCase();
                            const swatchLabel = t.settings.swatches[swatch.name] || swatch.name;
                            return (
                              <button
                                key={swatch.name}
                                type="button"
                                title={`${t.lyrics.lyricsColor}: ${swatchLabel}`}
                                aria-label={`${t.lyrics.lyricsColor}: ${swatchLabel}`}
                                onClick={() =>
                                  onUpdateSettings({ lyricsColor: swatch.value, lyricsFromCover: false })
                                }
                                className="color-swatch keep-circle w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shrink-0"
                                style={
                                  selected
                                    ? { boxShadow: `0 0 0 1.5px ${swatch.value}` }
                                    : undefined
                                }
                              >
                                <span
                                  className={`${selected ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-full transition-all`}
                                  style={{ backgroundColor: swatch.value }}
                                />
                              </button>
                            );
                          })}
                          <input
                            type="color"
                            value={resolvedColors.lyricsColor}
                            onChange={(e) =>
                              onUpdateSettings({ lyricsColor: e.target.value, lyricsFromCover: false })
                            }
                            title={t.lyrics.customColorTip}
                            aria-label={t.lyrics.customColorTip}
                            className="w-5 h-5 rounded-md border-0 bg-transparent cursor-pointer shrink-0"
                          />
                        </div>
                      </div>

                      {/* Visualizer Controls */}
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <label className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer select-none">
                          <span style={{ color: 'var(--fg-primary)' }}>{t.lyrics.visualizer}</span>
                          <input
                            type="checkbox"
                            checked={bottomVizEnabled}
                            onChange={(e) =>
                              onUpdateSettings({ lyricsVisualizerEnabled: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                          />
                        </label>
                        {bottomVizEnabled && (
                          <>
                            <div className="space-y-1">
                              <span className="block text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                                {t.visualizer.styleLabel}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {VIZ_STYLE_OPTIONS.map((styleOpt) => {
                                  const active = settings.visualizerStyle === styleOpt;
                                  return (
                                    <button
                                      key={styleOpt}
                                      type="button"
                                      onClick={() => onUpdateSettings({ visualizerStyle: styleOpt })}
                                      className="px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                                      style={
                                        active
                                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                                          : { background: 'rgba(148,163,184,0.16)', color: 'var(--fg-secondary)' }
                                      }
                                    >
                                      {t.visualizer.styles[styleOpt]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-1">
                              <span className="block text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                                {t.visualizer.colorLabel}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {VIZ_COLOR_OPTIONS.map((colorOpt) => {
                                  const active = settings.visualizerColorMode === colorOpt;
                                  return (
                                    <button
                                      key={colorOpt}
                                      type="button"
                                      onClick={() => onUpdateSettings({ visualizerColorMode: colorOpt })}
                                      className="px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                                      style={
                                        active
                                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                                          : { background: 'rgba(148,163,184,0.16)', color: 'var(--fg-secondary)' }
                                      }
                                    >
                                      {t.visualizer.colors[colorOpt]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[11px] leading-tight">
                                <span style={{ color: 'var(--fg-muted)' }}>
                                  {t.lyrics.vizBottomOpacity}
                                </span>
                                <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                                  {settings.lyricsVisualizerBottomOpacity ?? 70}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={1}
                                value={settings.lyricsVisualizerBottomOpacity ?? 70}
                                onChange={(e) =>
                                  onUpdateSettings({
                                    lyricsVisualizerBottomOpacity: Number(e.target.value),
                                  })
                                }
                                className="w-full h-3.5 block glass-slider"
                              />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[11px] leading-tight">
                                <span style={{ color: 'var(--fg-muted)' }}>
                                  {t.lyrics.vizTopOpacity}
                                </span>
                                <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                                  {settings.lyricsVisualizerTopOpacity ?? 30}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={1}
                                value={settings.lyricsVisualizerTopOpacity ?? 30}
                                onChange={(e) =>
                                  onUpdateSettings({
                                    lyricsVisualizerTopOpacity: Number(e.target.value),
                                  })
                                }
                                className="w-full h-3.5 block glass-slider"
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {/* Text Size & Sync Offset */}
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[11px] leading-tight">
                            <span style={{ color: 'var(--fg-secondary)' }}>{t.lyrics.textSize}</span>
                            <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                              {settings.lyricsFontSize}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={18}
                            max={38}
                            step={1}
                            value={settings.lyricsFontSize}
                            onChange={(e) =>
                              onUpdateSettings({ lyricsFontSize: Number(e.target.value) })
                            }
                            className="w-full h-3.5 block glass-slider"
                          />
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[11px] leading-tight">
                            <span style={{ color: 'var(--fg-secondary)' }}>{t.lyrics.syncOffset}</span>
                            <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                              {settings.lyricsOffsetSec >= 0 ? '+' : ''}
                              {settings.lyricsOffsetSec.toFixed(1)}s
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-3}
                            max={3}
                            step={0.1}
                            value={settings.lyricsOffsetSec}
                            onChange={(e) =>
                              onUpdateSettings({ lyricsOffsetSec: Number(e.target.value) })
                            }
                            className="w-full h-3.5 block glass-slider"
                          />
                        </div>
                        <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs font-medium cursor-pointer select-none">
                          <span style={{ color: 'var(--fg-primary)' }}>
                            {t.lyrics.romanizeCyrillic}
                          </span>
                          <input
                            type="checkbox"
                            checked={romanizeCyrillic}
                            onChange={(e) =>
                              onUpdateSettings({ lyricsRomanizeCyrillic: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs font-medium cursor-pointer select-none">
                          <span style={{ color: 'var(--fg-primary)' }}>
                            {t.lyrics.scaleCover}
                          </span>
                          <input
                            type="checkbox"
                            checked={scaleCover}
                            onChange={(e) =>
                              onUpdateSettings({ coverScaleWithSpace: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs font-medium cursor-pointer select-none">
                          <span style={{ color: 'var(--fg-primary)' }}>
                            {t.lyrics.wholeScreenCover}
                          </span>
                          <input
                            type="checkbox"
                            checked={wholeScreenEnabled}
                            onChange={(e) =>
                              onUpdateSettings({ wholeScreenCover: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs font-medium cursor-pointer select-none">
                          <span style={{ color: 'var(--fg-primary)' }}>
                            {t.lyrics.wholeScreenCoverUI}
                          </span>
                          <input
                            type="checkbox"
                            checked={wholeScreenCoverUI}
                            onChange={(e) =>
                              onUpdateSettings({ wholeScreenCoverUI: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                          />
                        </label>
                        <div className="space-y-1.5 pt-1.5 border-t border-white/10">
                          <label className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer select-none">
                            <span style={{ color: 'var(--fg-primary)' }}>
                              {t.lyrics.coverTint}
                            </span>
                            <input
                              type="checkbox"
                              checked={coverTintEnabled}
                              onChange={(e) =>
                                onUpdateSettings({ coverTintEnabled: e.target.checked })
                              }
                              className="w-3.5 h-3.5 accent-[var(--accent)] rounded cursor-pointer"
                            />
                          </label>
                          {coverTintEnabled && (
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center justify-between text-[11px] leading-tight">
                                <span className="font-medium" style={{ color: 'var(--fg-secondary)' }}>
                                  {t.lyrics.coverTintColor}
                                </span>
                                <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                                  {coverTintFromCover
                                    ? `${t.lyrics.coverShort} · ${coverTintColor.toUpperCase()}`
                                    : coverTintColor.toUpperCase()}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                <button
                                  type="button"
                                  title={t.lyrics.coverTooltip}
                                  aria-label={t.lyrics.coverTooltip}
                                  onClick={() =>
                                    onUpdateSettings({ coverTintFromCover: true })
                                  }
                                  className="color-swatch keep-circle w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shrink-0"
                                  style={
                                    coverTintFromCover
                                      ? { boxShadow: `0 0 0 1.5px ${coverAverageColor || 'var(--accent)'}` }
                                      : undefined
                                  }
                                >
                                  <span
                                    className={`${coverTintFromCover ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                                    style={{
                                      background:
                                        coverAverageColor ||
                                        'conic-gradient(from 135deg, #7c50ff, #508bff, #caffe9, #faff6e, #fbcaff, #7c50ff)',
                                    }}
                                  >
                                    {currentTrack?.artwork ? (
                                      <img
                                        src={currentTrack.artwork}
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <ImageIcon className="w-2.5 h-2.5 text-white drop-shadow" />
                                    )}
                                  </span>
                                </button>
                                {ACCENT_SWATCHES.map((swatch) => {
                                  const selected =
                                    !coverTintFromCover &&
                                    coverTintColor.toLowerCase() === swatch.value.toLowerCase();
                                  const swatchLabel = t.settings.swatches[swatch.name] || swatch.name;
                                  return (
                                    <button
                                      key={`tint-${swatch.name}`}
                                      type="button"
                                      title={`${t.lyrics.coverTintColor}: ${swatchLabel}`}
                                      aria-label={`${t.lyrics.coverTintColor}: ${swatchLabel}`}
                                      onClick={() =>
                                        onUpdateSettings({
                                          coverTintColor: swatch.value,
                                          coverTintFromCover: false,
                                        })
                                      }
                                      className="color-swatch keep-circle w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shrink-0"
                                      style={
                                        selected
                                          ? { boxShadow: `0 0 0 1.5px ${swatch.value}` }
                                          : undefined
                                      }
                                    >
                                      <span
                                        className={`${selected ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-full transition-all`}
                                        style={{ backgroundColor: swatch.value }}
                                      />
                                    </button>
                                  );
                                })}
                                <input
                                  type="color"
                                  value={coverTintColor}
                                  onChange={(e) =>
                                    onUpdateSettings({
                                      coverTintColor: e.target.value,
                                      coverTintFromCover: false,
                                    })
                                  }
                                  title={t.lyrics.coverTintColor}
                                  aria-label={t.lyrics.coverTintColor}
                                  className="w-5 h-5 rounded-md border-0 bg-transparent cursor-pointer shrink-0"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Lyric Source Dropdown */}
              <div ref={sourceMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowSourceMenu((v) => !v);
                    setShowSettingsPopover(false);
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    wholeScreenCover
                      ? 'hover:bg-white/15'
                      : 'glass-panel-subtle hover:bg-white/15'
                  }`}
                  style={{ color: controlTextPrimary }}
                  aria-label={t.lyrics.lyricSource}
                  title={t.lyrics.lyricSource}
                  aria-expanded={showSourceMenu}
                >
                  <AlignLeft className="w-3.5 h-3.5 opacity-80 shrink-0" />
                  <span>{currentSourceBadgeLabel}</span>
                </button>

                <AnimatePresence>
                  {showSourceMenu && (
                    <motion.div
                      key="lyric-source-menu"
                      initial={{ opacity: 0, scale: 0.94, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      style={{ transformOrigin: 'top right', backgroundColor: 'rgba(var(--glass-base-rgb), 0.92)' }}
                      className="absolute right-0 top-10 z-50 w-52 glass-bar rounded-2xl p-1.5 shadow-2xl space-y-0.5"
                    >
                      <div
                        className="px-2.5 py-1 text-[11px] font-medium"
                        style={{ color: 'var(--fg-muted)' }}
                      >
                        {t.lyrics.lyricSource}
                      </div>
                      {SOURCE_OPTIONS.map((opt) => {
                        const active = source === opt.id;
                        const label = opt.id === 'auto' ? t.lyrics.auto : opt.label;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setSource(opt.id);
                              setShowSourceMenu(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-white/10 transition-colors cursor-pointer"
                            style={{ color: active ? 'var(--accent)' : 'var(--fg-primary)' }}
                          >
                            <span className="truncate">{label}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}

                      <div className="my-1 border-t border-white/10" />

                      <button
                        type="button"
                        onClick={() => {
                          loadLyrics(currentTrack, source);
                          setShowSourceMenu(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 transition-colors cursor-pointer"
                        style={{ color: 'var(--fg-secondary)' }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>{t.lyrics.refresh}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (coverOnly && onToggleCoverOnly) onToggleCoverOnly();
                          setShowManualSearch((v) => !v);
                          setShowSourceMenu(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 transition-colors cursor-pointer"
                        style={{ color: 'var(--fg-secondary)' }}
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>{t.lyrics.editQuery}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomDraft(customLyricsMap[currentTrack.id] || lyrics?.rawLrc || '');
                          setShowCustomModal(true);
                          setShowSourceMenu(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 transition-colors cursor-pointer"
                        style={{ color: 'var(--fg-secondary)' }}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{t.lyrics.pasteLrc}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Cover Mode / Show Lyrics Toggle Button (icon only, upper-right) */}
              {onToggleCoverOnly && (
                <button
                  type="button"
                  onClick={onToggleCoverOnly}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                  style={{
                    color: coverOnly ? 'var(--accent)' : controlTextSecondary,
                  }}
                  title={coverOnly ? t.lyrics.showLyrics : t.lyrics.coverOnly}
                  aria-label={coverOnly ? t.lyrics.showLyrics : t.lyrics.coverOnly}
                >
                  {coverOnly ? (
                    <AlignLeft className="w-[17px] h-[17px]" strokeWidth={2} />
                  ) : (
                    <ImageIcon className="w-[17px] h-[17px]" strokeWidth={2} />
                  )}
                </button>
              )}
        </div>
      </div>

      {/* Optional Manual Match Bar */}
      {!coverOnly && showManualSearch && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadLyrics(currentTrack, source, manualQueryTitle, manualQueryArtist);
            setShowManualSearch(false);
          }}
          className={`relative z-30 mx-6 sm:mx-8 mt-2 flex flex-wrap items-center gap-2.5 p-3 shrink-0 ${
            wholeScreenCover
              ? 'bg-black/55 backdrop-blur-md border border-white/15 rounded-2xl shadow-xl'
              : 'glass-panel-subtle'
          }`}
        >
          <input
            type="text"
            value={manualQueryTitle}
            onChange={(e) => setManualQueryTitle(e.target.value)}
            placeholder={t.lyrics.titlePlaceholder}
            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg text-sm bg-black/15 dark:bg-black/25 border border-white/10 outline-none focus:border-[var(--accent)]"
          />
          <input
            type="text"
            value={manualQueryArtist}
            onChange={(e) => setManualQueryArtist(e.target.value)}
            placeholder={t.lyrics.artistPlaceholder}
            className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg text-sm bg-black/15 dark:bg-black/25 border border-white/10 outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg text-xs font-semibold accent-btn cursor-pointer whitespace-nowrap"
          >
            {t.lyrics.findLyrics}
          </button>
        </form>
      )}

      {/* Main Split / Centered Cover Layout */}
      <LayoutGroup>
        <div className="relative z-20 flex-1 min-h-0 flex flex-col lg:flex-row px-6 sm:px-8 pb-4 lg:pb-6 overflow-hidden">
          {/* Player Column: smoothly slides into center in Cover Mode */}
          {showWholeScreenUI && (
          <motion.div
            layout
            transition={{ layout: slideTransition }}
            className={`flex flex-col items-center ${
              centeredMirroredViz ? 'relative z-20' : ''
            } ${
              wholeScreenCover ? 'justify-end' : 'justify-center'
            } min-h-0 py-1 ${
              coverOnly
                ? `flex-1 w-full ${wholeScreenCover ? '' : 'pb-2'}`
                : 'hidden lg:flex lg:w-[44%] lg:min-w-[330px] lg:shrink-0 lg:pr-10'
            }`}
            style={
              wholeScreenCover
                ? {
                    paddingBottom: bottomVizEnabled
                      ? 'clamp(52px, 11.5vh, 116px)'
                      : 'clamp(8px, 2vh, 18px)',
                  }
                : undefined
            }
          >
            <motion.div
              layout="position"
              transition={{ layout: slideTransition }}
              className={`w-full flex flex-col ${
                wholeScreenCover
                  ? 'bg-black/48 backdrop-blur-md border border-white/15 rounded-2xl shadow-[0_18px_48px_rgba(0,0,0,0.48)]'
                  : ''
              }`}
              style={{
                padding: wholeScreenCover
                  ? 'clamp(10px, 1.65vh, 18px) clamp(12px, 2.2vh, 22px)'
                  : undefined,
                maxWidth: wholeScreenCover
                  ? coverOnly
                    ? 'min(100%, clamp(290px, 46vh, 460px))'
                    : 'min(100%, 420px)'
                  : scaleCover
                    ? coverOnly
                      ? 'min(100%, clamp(240px, min(calc(100vh - 280px), 52vw), 760px))'
                      : 'min(100%, clamp(340px, min(calc(100vh - 320px), 34vw), 680px))'
                    : coverOnly
                      ? 'clamp(240px, calc(100vh - 280px), 390px)'
                      : 'min(390px, 100%)',
                gap: wholeScreenCover
                  ? 'clamp(4px, 1.15vh, 11px)'
                  : scaleCover
                    ? 'clamp(6px, 2vh, 20px)'
                    : 'clamp(6px, 1.8vh, 16px)',
              }}
            >
            {/* Artwork (always strictly 1:1 square; transforms into a circle inside the orb visualizer in cover mode) */}
            {!wholeScreenCover && (
              <div className="w-full flex items-center justify-center shrink-0">
                <div
                  className="relative flex items-center justify-center aspect-square"
                  style={{
                    width: orbAroundCover
                      ? scaleCover
                        ? 'min(100%, clamp(180px, calc(100vh - 300px), 760px))'
                        : 'min(100%, clamp(180px, calc(100vh - 300px), 440px))'
                      : scaleCover
                        ? coverOnly && bottomVizEnabled
                          ? 'min(100%, clamp(96px, calc(100vh - 410px), 720px))'
                          : coverOnly
                            ? 'min(100%, clamp(110px, calc(100vh - 335px), 760px))'
                            : 'min(100%, clamp(110px, calc(100vh - 355px), 680px))'
                        : coverOnly && bottomVizEnabled
                          ? 'min(100%, clamp(96px, calc(100vh - 410px), 390px))'
                          : 'min(100%, clamp(110px, calc(100vh - 335px), 390px))',
                  }}
                >
                  {orbAroundCover && (
                    <div
                      className="pointer-events-none absolute inset-0 z-0"
                      aria-hidden="true"
                    >
                      <VisualizerCanvas
                        isPlaying={isPlaying}
                        isSynthetic={isSynthetic}
                        currentTime={currentTime}
                        style="orb"
                        colorMode={settings.visualizerColorMode}
                        accentColor={resolvedColors.visualizerColor}
                        coverColor={coverColor}
                        coverSecondaryColor={coverSecondaryColor}
                        sensitivity={settings.visualizerSensitivity}
                        mirror={false}
                        orbInnerRadiusRatio={0.31}
                        disableAmbientWash
                      />
                    </div>
                  )}
                  <div
                    className={`relative z-10 aspect-square transition-[width,border-radius] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      orbAroundCover ? 'w-[58%]' : 'w-full'
                    }`}
                  >
                    <Artwork
                      src={currentTrack.artwork}
                      alt={currentTrack.title}
                      className="w-full h-full aspect-square shadow-[0_28px_64px_-16px_rgba(0,0,0,0.65)] transition-[border-radius] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      rounded={orbAroundCover ? 'rounded-full' : 'rounded-2xl'}
                      imgStyle={{
                        ...coverTintStyle,
                        ...(orbAroundCover ? { borderRadius: '9999px' } : {}),
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Track Title + Artist + Add to Playlist (+) */}
            <div className="flex items-center justify-between gap-2 pt-0.5 shrink-0">
              <div className="min-w-0 flex-1 space-y-0.5">
                <h2
                  className="font-display font-bold leading-tight truncate tracking-tight"
                  style={{
                    color: controlTextPrimary,
                    fontSize: wholeScreenCover
                      ? 'clamp(12px, 2vh, 22px)'
                      : scaleCover
                        ? 'clamp(14px, 2.7vh, 28px)'
                        : 'clamp(14px, 2.5vh, 22px)',
                  }}
                >
                  {currentTrack.title}
                </h2>
                <div className="flex items-center gap-1.5 min-w-0">
                  <div
                    className="rounded-full overflow-hidden shrink-0 bg-white/10"
                    style={{
                      width: wholeScreenCover
                        ? 'clamp(13px, 1.9vh, 20px)'
                        : scaleCover
                          ? 'clamp(15px, 2.6vh, 24px)'
                          : 'clamp(15px, 2.4vh, 20px)',
                      height: wholeScreenCover
                        ? 'clamp(13px, 1.9vh, 20px)'
                        : scaleCover
                          ? 'clamp(15px, 2.6vh, 24px)'
                          : 'clamp(15px, 2.4vh, 20px)',
                    }}
                  >
                    {currentTrack.artwork ? (
                      <img
                        src={currentTrack.artwork}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music2 className="w-[62%] h-[62%] m-[19%] opacity-70" />
                    )}
                  </div>
                  <p
                    className="truncate"
                    style={{
                      color: controlTextSecondary,
                      fontSize: wholeScreenCover
                        ? 'clamp(10px, 1.4vh, 14px)'
                        : scaleCover
                          ? 'clamp(11px, 1.8vh, 16px)'
                          : 'clamp(11px, 1.7vh, 14px)',
                    }}
                  >
                    {currentTrack.artist}
                  </p>
                </div>
              </div>

              {onAddToPlaylist && (
                <button
                  type="button"
                  onClick={onAddToPlaylist}
                  className={`rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    wholeScreenCover
                      ? 'bg-white/12 hover:bg-white/22 border border-white/15'
                      : 'glass-panel-subtle hover:bg-white/15'
                  }`}
                  style={{
                    color: controlTextPrimary,
                    width: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 42px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                    height: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 42px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                  }}
                  title={t.common.addToPlaylist}
                  aria-label={t.common.addToPlaylist}
                >
                  <Plus
                    style={{
                      width: wholeScreenCover
                        ? 'clamp(11px, 1.65vh, 16px)'
                        : scaleCover
                          ? 'clamp(13px, 2.1vh, 18px)'
                          : 'clamp(13px, 1.9vh, 16px)',
                      height: wholeScreenCover
                        ? 'clamp(11px, 1.65vh, 16px)'
                        : scaleCover
                          ? 'clamp(13px, 2.1vh, 18px)'
                          : 'clamp(13px, 1.9vh, 16px)',
                    }}
                  />
                </button>
              )}
            </div>

            {/* Time Bar Over Controls */}
            <div className="w-full space-y-0.5 shrink-0">
              <div className="relative w-full flex items-center h-3.5">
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
                  className="w-full glass-slider relative z-10"
                  aria-label={t.player.seek}
                />
              </div>
              <div
                className="flex items-center justify-between font-mono-num leading-none"
                style={{
                  color: controlTextMuted,
                  fontSize: wholeScreenCover
                    ? 'clamp(9px, 1.2vh, 11px)'
                    : scaleCover
                      ? 'clamp(10px, 1.4vh, 12px)'
                      : 'clamp(10px, 1.35vh, 11px)',
                }}
              >
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(safeDuration)}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div
              className="flex items-center justify-center shrink-0"
              style={{
                gap: wholeScreenCover
                  ? 'clamp(4px, 1.5vh, 16px)'
                  : scaleCover
                    ? 'clamp(6px, 2.2vh, 20px)'
                    : 'clamp(6px, 2vh, 16px)',
              }}
            >
              {onToggleShuffle ? (
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className="rounded-lg flex items-center justify-center bg-transparent hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  style={{
                    ...(shuffle ? { color: 'var(--accent)' } : { color: controlTextSecondary }),
                    width: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 40px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                    height: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 40px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                  }}
                  aria-label={t.player.toggleShuffle}
                  title={t.player.shuffle}
                >
                  <Shuffle
                    style={{
                      width: wholeScreenCover
                        ? 'clamp(11px, 1.65vh, 17px)'
                        : scaleCover
                          ? 'clamp(13px, 2.2vh, 19px)'
                          : 'clamp(13px, 2vh, 17px)',
                      height: wholeScreenCover
                        ? 'clamp(11px, 1.65vh, 17px)'
                        : scaleCover
                          ? 'clamp(13px, 2.2vh, 19px)'
                          : 'clamp(13px, 2vh, 17px)',
                    }}
                  />
                </button>
              ) : (
                <span
                  style={{
                    width: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 40px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                  }}
                />
              )}

              <button
                type="button"
                onClick={onPrev}
                className="rounded-lg flex items-center justify-center bg-transparent hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                style={{
                  color: controlTextPrimary,
                  width: wholeScreenCover
                    ? 'clamp(26px, 3.8vh, 40px)'
                    : scaleCover
                      ? 'clamp(30px, 5vh, 46px)'
                      : 'clamp(30px, 4.8vh, 40px)',
                  height: wholeScreenCover
                    ? 'clamp(26px, 3.8vh, 40px)'
                    : scaleCover
                      ? 'clamp(30px, 5vh, 46px)'
                      : 'clamp(30px, 4.8vh, 40px)',
                }}
                aria-label={t.player.prev}
                title={t.player.prev}
              >
                <SkipBack
                  className="fill-current"
                  style={{
                    width: wholeScreenCover
                      ? 'clamp(12px, 1.9vh, 19px)'
                      : scaleCover
                        ? 'clamp(15px, 2.6vh, 22px)'
                        : 'clamp(15px, 2.4vh, 20px)',
                    height: wholeScreenCover
                      ? 'clamp(12px, 1.9vh, 19px)'
                      : scaleCover
                        ? 'clamp(15px, 2.6vh, 22px)'
                        : 'clamp(15px, 2.4vh, 20px)',
                  }}
                />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="rounded-full flex items-center justify-center accent-btn shadow-xl cursor-pointer shrink-0"
                style={{
                  width: wholeScreenCover
                    ? 'clamp(32px, 4.8vh, 48px)'
                    : scaleCover
                      ? 'clamp(36px, 6.2vh, 58px)'
                      : 'clamp(36px, 5.8vh, 48px)',
                  height: wholeScreenCover
                    ? 'clamp(32px, 4.8vh, 48px)'
                    : scaleCover
                      ? 'clamp(36px, 6.2vh, 58px)'
                      : 'clamp(36px, 5.8vh, 48px)',
                }}
                aria-label={isPlaying ? t.player.pause : t.player.play}
                title={isPlaying ? t.player.pause : t.player.play}
              >
                {isPlaying ? (
                  <Pause
                    className="fill-current"
                    style={{
                      width: wholeScreenCover
                        ? 'clamp(13px, 2.05vh, 20px)'
                        : scaleCover
                          ? 'clamp(15px, 2.7vh, 24px)'
                          : 'clamp(15px, 2.4vh, 20px)',
                      height: wholeScreenCover
                        ? 'clamp(13px, 2.05vh, 20px)'
                        : scaleCover
                          ? 'clamp(15px, 2.7vh, 24px)'
                          : 'clamp(15px, 2.4vh, 20px)',
                    }}
                  />
                ) : (
                  <Play
                    className="fill-current ml-0.5"
                    style={{
                      width: wholeScreenCover
                        ? 'clamp(13px, 2.05vh, 20px)'
                        : scaleCover
                          ? 'clamp(15px, 2.7vh, 24px)'
                          : 'clamp(15px, 2.4vh, 20px)',
                      height: wholeScreenCover
                        ? 'clamp(13px, 2.05vh, 20px)'
                        : scaleCover
                          ? 'clamp(15px, 2.7vh, 24px)'
                          : 'clamp(15px, 2.4vh, 20px)',
                    }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                className="rounded-lg flex items-center justify-center bg-transparent hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                style={{
                  color: controlTextPrimary,
                  width: wholeScreenCover
                    ? 'clamp(26px, 3.8vh, 40px)'
                    : scaleCover
                      ? 'clamp(30px, 5vh, 46px)'
                      : 'clamp(30px, 4.8vh, 40px)',
                  height: wholeScreenCover
                    ? 'clamp(26px, 3.8vh, 40px)'
                    : scaleCover
                      ? 'clamp(30px, 5vh, 46px)'
                      : 'clamp(30px, 4.8vh, 40px)',
                }}
                aria-label={t.player.next}
                title={t.player.next}
              >
                <SkipForward
                  className="fill-current"
                  style={{
                    width: wholeScreenCover
                      ? 'clamp(12px, 1.9vh, 19px)'
                      : scaleCover
                        ? 'clamp(15px, 2.6vh, 22px)'
                        : 'clamp(15px, 2.4vh, 20px)',
                    height: wholeScreenCover
                      ? 'clamp(12px, 1.9vh, 19px)'
                      : scaleCover
                        ? 'clamp(15px, 2.6vh, 22px)'
                        : 'clamp(15px, 2.4vh, 20px)',
                  }}
                />
              </button>

              {onCycleRepeat ? (
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  className="rounded-lg flex items-center justify-center bg-transparent hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  style={{
                    ...(repeat !== 'off' ? { color: 'var(--accent)' } : { color: controlTextSecondary }),
                    width: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 40px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                    height: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 40px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                  }}
                  aria-label={t.player.repeat(repeat)}
                  title={t.player.repeat(repeat)}
                >
                  {repeat === 'one' ? (
                    <Repeat1
                      style={{
                        width: wholeScreenCover
                          ? 'clamp(11px, 1.65vh, 17px)'
                          : scaleCover
                            ? 'clamp(13px, 2.2vh, 19px)'
                            : 'clamp(13px, 2vh, 17px)',
                        height: wholeScreenCover
                          ? 'clamp(11px, 1.65vh, 17px)'
                          : scaleCover
                            ? 'clamp(13px, 2.2vh, 19px)'
                            : 'clamp(13px, 2vh, 17px)',
                      }}
                    />
                  ) : (
                    <Repeat
                      style={{
                        width: wholeScreenCover
                          ? 'clamp(11px, 1.65vh, 17px)'
                          : scaleCover
                            ? 'clamp(13px, 2.2vh, 19px)'
                            : 'clamp(13px, 2vh, 17px)',
                        height: wholeScreenCover
                          ? 'clamp(11px, 1.65vh, 17px)'
                          : scaleCover
                            ? 'clamp(13px, 2.2vh, 19px)'
                            : 'clamp(13px, 2vh, 17px)',
                      }}
                    />
                  )}
                </button>
              ) : (
                <span
                  style={{
                    width: wholeScreenCover
                      ? 'clamp(24px, 3.4vh, 36px)'
                      : scaleCover
                        ? 'clamp(28px, 4.4vh, 40px)'
                        : 'clamp(28px, 4.2vh, 36px)',
                  }}
                />
              )}
            </div>

            {/* Volume Slider */}
            {onVolumeChange && onToggleMute && (
              <div
                className="w-full mx-auto flex items-center gap-2 shrink-0"
                style={{
                  maxWidth: wholeScreenCover
                    ? 'clamp(160px, 56%, 260px)'
                    : scaleCover
                      ? 'clamp(235px, 58%, 340px)'
                      : '235px',
                }}
              >
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="rounded-lg flex items-center justify-center bg-transparent hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  style={{
                    color: controlTextSecondary,
                    width: wholeScreenCover
                      ? 'clamp(20px, 2.8vh, 28px)'
                      : scaleCover
                        ? 'clamp(24px, 3.6vh, 32px)'
                        : 'clamp(24px, 3.4vh, 28px)',
                    height: wholeScreenCover
                      ? 'clamp(20px, 2.8vh, 28px)'
                      : scaleCover
                        ? 'clamp(24px, 3.6vh, 32px)'
                        : 'clamp(24px, 3.4vh, 28px)',
                  }}
                  aria-label={muted ? t.player.unmute : t.player.mute}
                  title={muted ? t.player.unmute : t.player.mute}
                >
                  {muted || volume === 0 ? (
                    <VolumeX
                      style={{
                        width: wholeScreenCover
                          ? 'clamp(11px, 1.6vh, 16px)'
                          : scaleCover
                            ? 'clamp(13px, 2.1vh, 18px)'
                            : 'clamp(13px, 1.9vh, 16px)',
                        height: wholeScreenCover
                          ? 'clamp(11px, 1.6vh, 16px)'
                          : scaleCover
                            ? 'clamp(13px, 2.1vh, 18px)'
                            : 'clamp(13px, 1.9vh, 16px)',
                      }}
                    />
                  ) : (
                    <Volume2
                      style={{
                        width: wholeScreenCover
                          ? 'clamp(11px, 1.6vh, 16px)'
                          : scaleCover
                            ? 'clamp(13px, 2.1vh, 18px)'
                            : 'clamp(13px, 1.9vh, 16px)',
                        height: wholeScreenCover
                          ? 'clamp(11px, 1.6vh, 16px)'
                          : scaleCover
                            ? 'clamp(13px, 2.1vh, 18px)'
                            : 'clamp(13px, 1.9vh, 16px)',
                      }}
                    />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="w-full glass-slider"
                  aria-label={t.player.volume}
                />
              </div>
            )}
            </motion.div>
          </motion.div>
          )}

          {/* Right Column: Full-height Lyrics Stage + Blurred Bottom Text Zone + Integrated Bottom Visualizer */}
          <AnimatePresence mode="popLayout" initial={false}>
            {!coverOnly && (
              <motion.div
                key="lyrics-stage-column"
                initial={{ opacity: 0, x: 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 32, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className={`relative flex-1 h-full min-h-0 flex flex-col -mx-5 lg:-ml-5 lg:-mr-3 ${
                  noLyricsFound ? 'z-20' : ''
                }`}
              >
          <div
            ref={lyricsScrollRef}
            className="h-full min-h-0 overflow-y-auto glass-scroll pt-4 sm:pt-6 pb-24 pl-5 pr-5 sm:pr-8"
            style={{
              maskImage:
                'linear-gradient(to bottom, transparent 0%, #000 6%, #000 72%, rgba(0,0,0,0.48) 87%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0%, #000 6%, #000 72%, rgba(0,0,0,0.48) 87%, transparent 100%)',
            }}
          >
            {loading ? (
              <div className="space-y-5 max-w-2xl py-6">
                {[...Array(9)].map((_, i) => (
                  <div
                    key={i}
                    className="h-8 rounded-lg animate-pulse"
                    style={{
                      width: `${46 + ((i * 19) % 45)}%`,
                      background: 'rgba(148, 163, 184, 0.16)',
                    }}
                  />
                ))}
              </div>
            ) : error && !lyrics ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3 py-12">
                <p className="text-base font-medium">{error}</p>
                <p className="text-sm max-w-md" style={{ color: 'var(--fg-muted)' }}>
                  {t.lyrics.notFoundHint}
                </p>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => loadLyrics(currentTrack, source)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer"
                  >
                    {t.common.retry}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManualSearch(true)}
                    className="px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
                  >
                    {t.lyrics.editQuery}
                  </button>
                </div>
              </div>
            ) : lyrics ? (
              <div className="max-w-3xl space-y-4">
                {lyrics.synced ? (
                  lyrics.lines.map((line, idx) => {
                    const isActive = idx === activeIndex;
                    const isPast = idx < activeIndex;
                    const distance = activeIndex >= 0 ? Math.abs(idx - activeIndex) : 0;
                    const opacity =
                      activeIndex === -1
                        ? 0.85
                        : isActive
                          ? 1
                          : isPast
                            ? Math.max(0.22, 0.48 - distance * 0.06)
                            : Math.max(0.26, 0.56 - distance * 0.06);

                    if (!line.text) {
                      return <div key={idx} className="h-5" />;
                    }

                    return (
                      <button
                        key={`${line.time}-${idx}`}
                        ref={isActive ? activeLineRef : undefined}
                        data-lyric-line=""
                        type="button"
                        onClick={() => onSeek(Math.max(0, line.time - settings.lyricsOffsetSec))}
                        className="group w-full text-left flex items-baseline gap-3 py-1 rounded-xl transition-all duration-300 cursor-pointer hover:opacity-100"
                        style={{
                          opacity,
                          transform: isActive ? 'scale(1.015) translateX(4px)' : 'scale(1)',
                          transformOrigin: 'left center',
                        }}
                      >
                        <span
                          className={`font-display leading-snug tracking-tight transition-colors duration-300 ${
                            isActive ? 'font-bold' : 'font-semibold'
                          }`}
                          style={{
                            fontSize: `${settings.lyricsFontSize}px`,
                            color: isActive ? 'var(--lyrics-color)' : controlTextPrimary,
                            textShadow: isActive
                              ? '0 0 28px rgba(var(--lyrics-color-rgb), 0.35)'
                              : wholeScreenCover
                                ? '0 2px 12px rgba(0,0,0,0.45)'
                                : 'none',
                          }}
                        >
                          {displayLyricText(line.text)}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="space-y-4">
                    <div className="text-xs pb-1" style={{ color: controlTextMuted }}>
                      {t.lyrics.staticNotice(sourceDisplayName)}
                    </div>
                    {lyrics.lines.map((line, idx) =>
                      line.text ? (
                        <p
                          key={idx}
                          data-lyric-line=""
                          className="font-display font-semibold leading-snug"
                          style={{
                            fontSize: `${Math.max(20, Math.round(settings.lyricsFontSize * 0.88))}px`,
                            color: controlTextPrimary,
                            opacity: 0.84,
                            textShadow: wholeScreenCover ? '0 2px 12px rgba(0,0,0,0.45)' : 'none',
                          }}
                        >
                          {displayLyricText(line.text)}
                        </p>
                      ) : (
                        <div key={idx} className="h-4" />
                      )
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>

              </motion.div>
            )}
          </AnimatePresence>

          {/* Persistent Visualizer Overlay: centered & mirrored in no-lyrics/cover mode; bottom in lyrics & whole-screen cover modes (hidden when orb wraps the round cover) */}
          {bottomVizEnabled && showWholeScreenUI && !orbAroundCover &&
            (() => {
              const bottomAlpha = Math.max(
                0,
                Math.min(1, (settings.lyricsVisualizerBottomOpacity ?? 70) / 100)
              );
              const topAlpha = Math.max(
                0,
                Math.min(1, (settings.lyricsVisualizerTopOpacity ?? 30) / 100)
              );
              const verticalMask = noLyricsFound
                ? 'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.65) 26%, rgba(0,0,0,1) 50%, rgba(0,0,0,0.65) 74%, rgba(0,0,0,0) 100%)'
                : centeredMirroredViz
                  ? `linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,${topAlpha}) 24%, rgba(0,0,0,${bottomAlpha}) 50%, rgba(0,0,0,${topAlpha}) 76%, rgba(0,0,0,0) 100%)`
                  : `linear-gradient(to top, rgba(0,0,0,${bottomAlpha}) 0%, rgba(0,0,0,${topAlpha}) 72%, rgba(0,0,0,0) 100%)`;
              const horizontalMask = centeredMirroredViz
                ? 'none'
                : 'linear-gradient(to right, rgba(0,0,0,0) 0%, #000 8%, #000 92%, rgba(0,0,0,0) 100%)';
              return (
                <div
                  className={`pointer-events-none absolute transition-[opacity,height] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    centeredMirroredViz
                      ? 'z-0 left-0 right-0 top-1/2 -translate-y-1/2 h-[220px] sm:h-[300px]'
                      : wholeScreenCover
                        ? 'z-10 bottom-2'
                        : 'z-10 h-[105px] sm:h-[125px] bottom-4 lg:bottom-6 left-1 right-1 lg:left-[44%] lg:right-5'
                  }`}
                  aria-hidden="true"
                  style={{
                    ...(noLyricsFound
                      ? {
                          opacity: 0.12,
                        }
                      : wholeScreenCover
                        ? {
                            height: 'clamp(48px, 10.5vh, 118px)',
                            left: 'max(4%, calc(50% - clamp(220px, 44vh, 460px)))',
                            right: 'max(4%, calc(50% - clamp(220px, 44vh, 460px)))',
                          }
                        : {}),
                    maskImage: centeredMirroredViz ? verticalMask : `${verticalMask}, ${horizontalMask}`,
                    WebkitMaskImage: centeredMirroredViz
                      ? verticalMask
                      : `${verticalMask}, ${horizontalMask}`,
                    ...(centeredMirroredViz
                      ? {}
                      : {
                          maskComposite: 'intersect',
                          WebkitMaskComposite: 'source-in',
                        }),
                  }}
                >
                  <VisualizerCanvas
                    isPlaying={isPlaying}
                    isSynthetic={isSynthetic}
                    currentTime={currentTime}
                    style={settings.visualizerStyle}
                    colorMode={wholeScreenCover && tempCoverColor ? 'cover' : settings.visualizerColorMode}
                    accentColor={wholeScreenCover && tempCoverColor ? tempCoverColor : resolvedColors.visualizerColor}
                    coverColor={wholeScreenCover && tempCoverColor ? tempCoverColor : coverColor}
                    coverSecondaryColor={coverSecondaryColor}
                    sensitivity={settings.visualizerSensitivity}
                    mirror={centeredMirroredViz}
                    minimal
                    disableAmbientWash
                  />
                </div>
              );
            })()}
        </div>
      </LayoutGroup>

      {/* Compact playback controls on narrow (< lg) screens while PlayerBar is hidden */}
      {!coverOnly && (
      <div
        className={`relative z-20 lg:hidden shrink-0 px-5 pt-2.5 pb-4 border-t space-y-2 ${
          wholeScreenCover
            ? 'bg-black/55 backdrop-blur-md border-white/15'
            : 'border-white/10'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate" style={{ color: controlTextPrimary }}>
              {currentTrack.title}
            </div>
            <div className="text-xs truncate" style={{ color: controlTextMuted }}>
              {currentTrack.artist}
            </div>
          </div>
          {onAddToPlaylist && (
            <button
              type="button"
              onClick={onAddToPlaylist}
              className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0 ${
                wholeScreenCover
                  ? 'bg-white/12 hover:bg-white/22 border border-white/15'
                  : 'glass-panel-subtle hover:bg-white/15'
              }`}
              style={{ color: controlTextPrimary }}
              title={t.common.addToPlaylist}
              aria-label={t.common.addToPlaylist}
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
        {/* Time bar over controls */}
        <div className="w-full flex items-center gap-2.5">
          <span
            className="text-[11px] font-mono-num w-10 text-right shrink-0"
            style={{ color: controlTextMuted }}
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
              className="w-full glass-slider relative z-10"
              aria-label={t.player.seek}
            />
          </div>
          <span
            className="text-[11px] font-mono-num w-10 shrink-0"
            style={{ color: controlTextMuted }}
          >
            {formatTime(safeDuration)}
          </span>
        </div>
        <div className="flex items-center justify-center gap-4">
          {onToggleShuffle && (
            <button
              type="button"
              onClick={onToggleShuffle}
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer"
              style={shuffle ? { color: 'var(--accent)' } : { color: controlTextMuted }}
              aria-label={t.player.toggleShuffle}
            >
              <Shuffle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onPrev}
            className="w-9 h-9 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer"
            style={{ color: controlTextPrimary }}
            aria-label={t.player.prev}
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-11 h-11 rounded-full flex items-center justify-center accent-btn shadow-lg cursor-pointer shrink-0"
            aria-label={isPlaying ? t.player.pause : t.player.play}
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onNext}
            className="w-9 h-9 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer"
            style={{ color: controlTextPrimary }}
            aria-label={t.player.next}
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
          {onCycleRepeat && (
            <button
              type="button"
              onClick={onCycleRepeat}
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer"
              style={repeat !== 'off' ? { color: 'var(--accent)' } : { color: controlTextMuted }}
              aria-label={t.player.repeat(repeat)}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
      )}

      {/* Paste Custom LRC Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl glass-bar rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold">{t.lyrics.modalTitle}</h3>
                <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                  {t.lyrics.modalHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
                aria-label={t.common.closeModal}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              rows={10}
              placeholder={t.lyrics.modalPlaceholder}
              className="w-full rounded-xl p-3 text-sm font-mono-num bg-black/20 border border-white/15 outline-none focus:border-[var(--accent)] resize-none glass-scroll"
            />
            <div className="flex items-center justify-end gap-2">
              {customLyricsMap[currentTrack.id] && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveCustomLyrics(currentTrack.id, '');
                    setShowCustomModal(false);
                  }}
                  className="mr-auto px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/15 cursor-pointer"
                >
                  {t.lyrics.clearSaved}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveCustomLyrics(currentTrack.id, customDraft);
                  setShowCustomModal(false);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {t.lyrics.saveLyrics}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
