import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  ThemeSettings,
  Track,
  VisualizerColorMode,
  VisualizerStyle,
} from '../types/music';
import { Artwork } from './Artwork';
import { VisualizerCanvas } from './VisualizerCanvas';
import { useI18n } from '../lib/i18n';
import { resolveThemeColors } from '../lib/theme';

interface VisualizerViewProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isSynthetic: boolean;
  currentTime: number;
  settings: ThemeSettings;
  coverColor: string | null;
  coverSecondaryColor?: string | null;
  coverAverageColor?: string | null;
  onUpdateSettings: (patch: Partial<ThemeSettings>) => void;
}

const STYLES: Array<{ id: VisualizerStyle; label: string }> = [
  { id: 'bars', label: 'Spectrum' },
  { id: 'orb', label: 'Radial Halo' },
  { id: 'wave', label: 'Liquid Wave' },
  { id: 'particles', label: 'Particles' },
  { id: 'oscilloscope', label: 'Waveform' },
];

const COLOR_MODES: Array<{ id: VisualizerColorMode; label: string }> = [
  { id: 'accent', label: 'Follow Mode' },
  { id: 'cover', label: 'Cover Art' },
  { id: 'spectrum', label: 'Harmonic' },
  { id: 'mono', label: 'Glass Mono' },
];

export function VisualizerView({
  currentTrack,
  isPlaying,
  isSynthetic,
  currentTime,
  settings,
  coverColor,
  coverSecondaryColor,
  coverAverageColor,
  onUpdateSettings,
}: VisualizerViewProps) {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await stageRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if blocked by iframe policy
    }
  };

  return (
    <div className="min-h-full flex flex-col pb-4">
      <div className="flex-1 min-h-0 glass-panel overflow-hidden flex flex-col">
        {/* Visualizer Stage */}
        <div
          ref={stageRef}
          className="relative flex-1 min-h-[300px] sm:min-h-[360px] overflow-hidden flex flex-col"
        >
          <VisualizerCanvas
            isPlaying={isPlaying}
            isSynthetic={isSynthetic}
            currentTime={currentTime}
            style={settings.visualizerStyle}
            colorMode={settings.visualizerColorMode}
            accentColor={resolveThemeColors(settings, coverAverageColor).visualizerColor}
            coverColor={coverColor}
            coverSecondaryColor={coverSecondaryColor}
            sensitivity={settings.visualizerSensitivity}
            mirror={settings.visualizerMirror}
            className="absolute inset-0 w-full h-full"
          />

        {/* Center album anchor for Radial Halo style */}
        {settings.visualizerStyle === 'orb' && currentTrack && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Artwork
              src={currentTrack.artwork}
              alt={currentTrack.title}
              className="w-32 h-32 sm:w-40 sm:h-40 shadow-2xl ring-1 ring-white/20"
              rounded="rounded-full"
            />
          </div>
        )}

        {/* Top Overlay Info */}
        <div className="relative z-10 flex items-start justify-between p-5">
          <div>
            {currentTrack ? (
              <>
                <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                  {isSynthetic
                    ? t.visualizer.modeSynthetic
                    : t.visualizer.modeLive}
                </div>
                <h2 className="font-display text-2xl font-semibold mt-0.5 drop-shadow">
                  {currentTrack.title}
                </h2>
                <p className="text-sm" style={{ color: 'var(--fg-secondary)' }}>
                  {currentTrack.artist}
                </p>
              </>
            ) : (
              <div>
                <h2 className="font-display text-2xl font-semibold">{t.visualizer.stageTitle}</h2>
                <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>
                  {t.visualizer.stageHint}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-9 h-9 rounded-xl glass-panel-subtle flex items-center justify-center hover:bg-white/15 cursor-pointer"
            title={isFullscreen ? t.visualizer.exitFs : t.visualizer.enterFs}
            aria-label={isFullscreen ? t.visualizer.exitFs : t.visualizer.enterFs}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

        {/* Visualizer Controls Strip */}
        <div className="border-t border-white/10 p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[auto_auto_1fr_auto] gap-5 items-center shrink-0">
        {/* Style selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
            {t.visualizer.styleLabel}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {STYLES.map((st) => {
              const active = settings.visualizerStyle === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onUpdateSettings({ visualizerStyle: st.id })}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-contrast)',
                        }
                      : { color: 'var(--fg-secondary)' }
                  }
                >
                  {t.visualizer.styles[st.id]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Color mode */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
            {t.visualizer.colorLabel}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {COLOR_MODES.map((cm) => {
              const active = settings.visualizerColorMode === cm.id;
              return (
                <button
                  key={cm.id}
                  type="button"
                  onClick={() => onUpdateSettings({ visualizerColorMode: cm.id })}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'rgba(var(--accent-rgb), 0.22)',
                          color: 'var(--accent)',
                        }
                      : { color: 'var(--fg-secondary)' }
                  }
                >
                  {t.visualizer.colors[cm.id]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sensitivity Slider */}
        <div className="w-full max-w-[260px]">
          <label className="space-y-1.5 block">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--fg-muted)' }}>{t.visualizer.sensitivity}</span>
              <span className="font-mono-num">{settings.visualizerSensitivity.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.4}
              step={0.1}
              value={settings.visualizerSensitivity}
              onChange={(e) =>
                onUpdateSettings({ visualizerSensitivity: Number(e.target.value) })
              }
              className="w-full glass-slider"
            />
          </label>
        </div>

        {/* Mirror Toggle */}
        <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={settings.visualizerMirror}
            onChange={(e) => onUpdateSettings({ visualizerMirror: e.target.checked })}
            className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
          />
          <span style={{ color: 'var(--fg-secondary)' }}>{t.visualizer.mirror}</span>
        </label>
        </div>
      </div>
    </div>
  );
}
