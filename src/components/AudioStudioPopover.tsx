import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RotateCcw, Radio, X, Search, Download } from 'lucide-react';
import type { AudioSettings, Track } from '../types/music';
import {
  DEFAULT_AUDIO_SETTINGS,
  EQ_LABELS,
  EQ_PRESETS,
} from '../lib/audioEngine';
import { useI18n } from '../lib/i18n';

interface AudioStudioPopoverProps {
  open: boolean;
  audioSettings: AudioSettings;
  currentTrack: Track | null;
  isYouTubeBacked: boolean;
  canInstallYtDlp?: boolean;
  installingYtDlp?: boolean;
  onClose: () => void;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onResetAudio: () => void;
  onSearchDirectAudio?: (query: string) => void;
  onInstallYtDlp?: () => void;
}

const SPEED_PRESETS = [0.75, 0.85, 1.0, 1.25, 1.5, 2.0];

function formatDb(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  if (rounded === 0) return '0 dB';
  return `${rounded > 0 ? '+' : ''}${rounded} dB`;
}

export function AudioStudioPopover({
  open,
  audioSettings,
  currentTrack,
  isYouTubeBacked,
  canInstallYtDlp,
  installingYtDlp,
  onClose,
  onUpdateAudio,
  onResetAudio,
  onSearchDirectAudio,
  onInstallYtDlp,
}: AudioStudioPopoverProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'speed' | 'eq'>('speed');
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest('[data-audio-popover-trigger="true"]')) return;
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

  const dspLocked = Boolean(currentTrack && isYouTubeBacked);

  const updateBand = (index: number, value: number) => {
    const next = [...audioSettings.eqBands];
    next[index] = value;
    onUpdateAudio({ eqBands: next, eqPreset: 'custom' });
  };

  const curvePoints = audioSettings.eqBands.map((db, i) => {
    const x = (i / Math.max(1, audioSettings.eqBands.length - 1)) * 100;
    const y = 50 - ((audioSettings.enabled && !dspLocked ? db : 0) / 12) * 40;
    return { x, y };
  });
  const polylinePath = curvePoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ');
  const areaPath = `${polylinePath} L 100 100 L 0 100 Z`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="audio-studio-popover"
          ref={popRef}
          role="dialog"
          aria-label={t.audio.dialogLabel}
          initial={{ opacity: 0, scale: 0.18, x: 8, y: 18 }}
          animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, scale: 0.18, x: 8, y: 16 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="fixed sm:absolute bottom-20 sm:bottom-[calc(100%+18px)] right-3 sm:-right-1 z-50 w-[calc(100vw-1.5rem)] sm:w-[292px] max-h-[66vh] origin-bottom-right flex flex-col glass-bar rounded-2xl p-3.5 gap-3 shadow-2xl overflow-hidden"
        >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-display text-sm font-semibold truncate">{t.audio.title}</h3>
          <button
            type="button"
            onClick={() => onUpdateAudio({ enabled: !audioSettings.enabled })}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer shrink-0"
            style={
              audioSettings.enabled
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                : { background: 'rgba(148,163,184,0.18)', color: 'var(--fg-secondary)' }
            }
          >
            <Radio className="w-2.5 h-2.5" />
            {audioSettings.enabled ? t.audio.on : t.audio.off}
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onResetAudio}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
            title={t.audio.resetTitle}
            aria-label={t.audio.resetTitle}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
            aria-label={t.audio.closeLabel}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl glass-panel-subtle shrink-0">
        <button
          type="button"
          onClick={() => setTab('speed')}
          className="py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
          style={
            tab === 'speed'
              ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
              : { color: 'var(--fg-secondary)' }
          }
        >
          {t.audio.tabSpeed}
        </button>
        <button
          type="button"
          onClick={() => setTab('eq')}
          className="py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
          style={
            tab === 'eq'
              ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
              : { color: 'var(--fg-secondary)' }
          }
        >
          {t.audio.tabEq}
        </button>
      </div>

      {/* Scrollable Controls */}
      <div className="min-h-0 flex-1 overflow-y-auto glass-scroll space-y-3.5 pr-1">
        {dspLocked && (
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-2 text-[11px] leading-snug">
            <p style={{ color: 'var(--fg-secondary)' }}>
              {t.audio.ytLockedMsg}
            </p>
            {canInstallYtDlp && onInstallYtDlp && (
              <button
                type="button"
                disabled={Boolean(installingYtDlp)}
                onClick={onInstallYtDlp}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-medium accent-btn cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3 h-3" />
                {installingYtDlp ? t.audio.installingDirectAudio : t.audio.installDirectAudio}
              </button>
            )}
            {onSearchDirectAudio && currentTrack && (
              <button
                type="button"
                onClick={() => {
                  const q = [currentTrack.artist, currentTrack.title].filter(Boolean).join(' ');
                  onSearchDirectAudio(q);
                  onClose();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/10 hover:bg-white/15 cursor-pointer"
              >
                <Search className="w-3 h-3" />
                {t.audio.findDirectAudio}
              </button>
            )}
          </div>
        )}

        {tab === 'speed' ? (
          <>
            {/* Playback Speed */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{t.audio.playbackSpeed}</span>
                <span className="tabular-nums font-semibold" style={{ color: 'var(--accent)' }}>
                  {audioSettings.playbackRate.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={audioSettings.playbackRate}
                onChange={(e) => onUpdateAudio({ playbackRate: Number(e.target.value) })}
                className="w-full glass-slider"
                aria-label={t.audio.playbackSpeed}
              />
              <div className="grid grid-cols-3 gap-1">
                {SPEED_PRESETS.map((rate) => {
                  const active = Math.abs(audioSettings.playbackRate - rate) < 0.01;
                  return (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => onUpdateAudio({ playbackRate: rate })}
                      className="py-1 rounded-md text-[11px] font-medium tabular-nums transition-colors cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                          : { background: 'rgba(148,163,184,0.14)', color: 'var(--fg-secondary)' }
                      }
                    >
                      {rate.toFixed(2).replace(/\.00$/, '.0')}×
                    </button>
                  );
                })}
              </div>

              <label
                className={`flex items-start justify-between gap-2 text-xs pt-1 select-none ${
                  dspLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <div className="space-y-0.5">
                  <span className="block" style={{ color: 'var(--fg-primary)' }}>
                    {t.audio.pitchFollows}
                  </span>
                  <span className="block text-[10px] leading-tight" style={{ color: 'var(--fg-muted)' }}>
                    {t.audio.pitchFollowsHint}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={!audioSettings.preservesPitch}
                  disabled={dspLocked}
                  onChange={(e) => onUpdateAudio({ preservesPitch: !e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-[var(--accent)] rounded shrink-0 cursor-pointer disabled:cursor-not-allowed"
                />
              </label>
            </div>

            {/* Tone & Effects (single slim column) */}
            <div
              className={`border-t border-white/10 pt-3 space-y-3 ${
                dspLocked ? 'opacity-45 pointer-events-none' : ''
              }`}
              aria-disabled={dspLocked}
            >
              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{t.audio.bass}</span>
                  <span className="tabular-nums" style={{ color: 'var(--fg-muted)' }}>
                    {formatDb(audioSettings.bassBoost)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={12}
                  step={0.5}
                  disabled={dspLocked}
                  value={audioSettings.bassBoost}
                  onChange={(e) => onUpdateAudio({ bassBoost: Number(e.target.value) })}
                  className="w-full glass-slider"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{t.audio.treble}</span>
                  <span className="tabular-nums" style={{ color: 'var(--fg-muted)' }}>
                    {formatDb(audioSettings.trebleBoost)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={12}
                  step={0.5}
                  disabled={dspLocked}
                  value={audioSettings.trebleBoost}
                  onChange={(e) => onUpdateAudio({ trebleBoost: Number(e.target.value) })}
                  className="w-full glass-slider"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{t.audio.reverb}</span>
                  <span className="tabular-nums" style={{ color: 'var(--fg-muted)' }}>
                    {audioSettings.reverb}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  disabled={dspLocked}
                  value={audioSettings.reverb}
                  onChange={(e) => onUpdateAudio({ reverb: Number(e.target.value) })}
                  className="w-full glass-slider"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{t.audio.preamp}</span>
                  <span className="tabular-nums" style={{ color: 'var(--fg-muted)' }}>
                    {formatDb(audioSettings.preamp)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={6}
                  step={0.5}
                  disabled={dspLocked}
                  value={audioSettings.preamp}
                  onChange={(e) => onUpdateAudio({ preamp: Number(e.target.value) })}
                  className="w-full glass-slider"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{t.audio.balance}</span>
                  <span className="tabular-nums" style={{ color: 'var(--fg-muted)' }}>
                    {Math.abs(audioSettings.balance) < 0.04
                      ? t.audio.center
                      : audioSettings.balance < 0
                        ? `L ${Math.round(Math.abs(audioSettings.balance) * 100)}%`
                        : `R ${Math.round(audioSettings.balance * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  disabled={dspLocked}
                  value={audioSettings.balance}
                  onChange={(e) => onUpdateAudio({ balance: Number(e.target.value) })}
                  className="w-full glass-slider"
                />
              </label>

              <label className="flex items-center justify-between text-xs pt-2 border-t border-white/10 cursor-pointer select-none">
                <span>{t.audio.normalizer}</span>
                <input
                  type="checkbox"
                  disabled={dspLocked}
                  checked={audioSettings.compressor}
                  onChange={(e) => onUpdateAudio({ compressor: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
                />
              </label>
            </div>
          </>
        ) : (
          <div
            className={`space-y-3 ${dspLocked ? 'opacity-45 pointer-events-none' : ''}`}
            aria-disabled={dspLocked}
          >
            {/* Presets */}
            <div className="flex flex-wrap gap-1">
              {EQ_PRESETS.map((preset) => {
                const selected = audioSettings.eqPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={dspLocked}
                    onClick={() =>
                      onUpdateAudio({
                        eqPreset: preset.id,
                        eqBands: [...preset.bands],
                      })
                    }
                    className="px-2 py-1 rounded-md text-[10px] font-medium transition-colors cursor-pointer"
                    style={
                      selected
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                        : { background: 'rgba(148,163,184,0.14)', color: 'var(--fg-secondary)' }
                    }
                  >
                    {t.audio.presets[preset.id] || preset.label}
                  </button>
                );
              })}
            </div>

            {/* Compact Live EQ Curve */}
            <div className="rounded-xl glass-panel-subtle px-2 py-1.5">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="w-full h-11"
                aria-hidden="true"
              >
                <line
                  x1="0"
                  y1="50"
                  x2="100"
                  y2="50"
                  stroke="currentColor"
                  strokeOpacity="0.22"
                  strokeDasharray="2 2"
                  strokeWidth="0.8"
                />
                <path d={areaPath} fill="var(--accent)" fillOpacity="0.2" />
                <path
                  d={polylinePath}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.6"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </div>

            {/* Horizontal scrollable 10-band sliders (precise drag targets in slim popup) */}
            <div className="space-y-2">
              {EQ_LABELS.map((label, idx) => {
                const val = audioSettings.eqBands[idx] ?? 0;
                return (
                  <div key={label} className="grid grid-cols-[36px_1fr_40px] items-center gap-2">
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--fg-secondary)' }}>
                      {label}
                    </span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      disabled={dspLocked}
                      value={val}
                      onChange={(e) => updateBand(idx, Number(e.target.value))}
                      className="w-full glass-slider"
                      aria-label={t.audio.bandLabel(label)}
                    />
                    <span
                      className="text-[10px] tabular-nums text-right"
                      style={{ color: val !== 0 && audioSettings.enabled && !dspLocked ? 'var(--accent)' : 'var(--fg-muted)' }}
                    >
                      {val > 0 ? `+${val}` : val}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={dspLocked}
                onClick={() =>
                  onUpdateAudio({
                    eqPreset: 'flat',
                    eqBands: [...DEFAULT_AUDIO_SETTINGS.eqBands],
                  })
                }
                className="text-[11px] hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {t.audio.flattenEq}
              </button>
            </div>
          </div>
        )}
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
