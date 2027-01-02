import {
  AudioLines,
  Download,
  Gauge,
  Radio,
  RotateCcw,
  Search,
  Sliders,
} from 'lucide-react';
import type { AudioSettings, Track } from '../types/music';
import {
  DEFAULT_AUDIO_SETTINGS,
  EQ_LABELS,
  EQ_PRESETS,
} from '../lib/audioEngine';
import { useI18n } from '../lib/i18n';

interface AudioStudioViewProps {
  audioSettings: AudioSettings;
  currentTrack: Track | null;
  isYouTubeBacked: boolean;
  canInstallYtDlp?: boolean;
  installingYtDlp?: boolean;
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

export function AudioStudioView({
  audioSettings,
  currentTrack,
  isYouTubeBacked,
  canInstallYtDlp,
  installingYtDlp,
  onUpdateAudio,
  onResetAudio,
  onSearchDirectAudio,
  onInstallYtDlp,
}: AudioStudioViewProps) {
  const { t } = useI18n();
  const dspLocked = Boolean(currentTrack && isYouTubeBacked);
  const dspActive = audioSettings.enabled && !dspLocked;

  const updateBand = (index: number, value: number) => {
    const next = [...audioSettings.eqBands];
    next[index] = value;
    onUpdateAudio({ eqBands: next, eqPreset: 'custom' });
  };

  const curvePoints = audioSettings.eqBands.map((db, i) => {
    const x = (i / Math.max(1, audioSettings.eqBands.length - 1)) * 100;
    const y = 50 - ((dspActive ? db : 0) / 12) * 40;
    return { x, y, db };
  });

  const polylinePath = curvePoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ');
  const areaPath = `${polylinePath} L 100 100 L 0 100 Z`;

  return (
    <div className="space-y-8 pb-10 w-full">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            {t.nav.audio}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--fg-muted)' }}>
            {t.audio.studioSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateAudio({ enabled: !audioSettings.enabled })}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={
              audioSettings.enabled
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                : { background: 'rgba(148,163,184,0.18)', color: 'var(--fg-secondary)' }
            }
          >
            <Radio className="w-3.5 h-3.5" />
            {audioSettings.enabled ? t.audio.on : t.audio.off}
          </button>
          <button
            type="button"
            onClick={onResetAudio}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            title={t.audio.resetTitle}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.settings.resetDefaults}
          </button>
        </div>
      </div>

      {/* YouTube Locked DSP Notice */}
      {dspLocked && (
        <section className="glass-panel p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm max-w-2xl" style={{ color: 'var(--fg-secondary)' }}>
            {t.audio.ytLockedMsg}
          </p>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canInstallYtDlp && onInstallYtDlp && (
              <button
                type="button"
                disabled={Boolean(installingYtDlp)}
                onClick={onInstallYtDlp}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {installingYtDlp ? t.audio.installingDirectAudio : t.audio.installDirectAudio}
              </button>
            )}
            {onSearchDirectAudio && currentTrack && (
              <button
                type="button"
                onClick={() => {
                  const q = [currentTrack.artist, currentTrack.title].filter(Boolean).join(' ');
                  onSearchDirectAudio(q);
                }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                {t.audio.findDirectAudio}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Left Column: Playback Speed + Tone & Effects */}
        <div className="space-y-6">
          {/* Playback Speed Card */}
          <section className="glass-panel p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Gauge className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h2 className="font-display text-lg font-semibold">
                  {t.audio.playbackSpeed}
                </h2>
              </div>
              <span
                className="font-display text-2xl font-semibold tabular-nums"
                style={{ color: 'var(--accent)' }}
              >
                {audioSettings.playbackRate.toFixed(2)}×
              </span>
            </div>

            <div className="space-y-3">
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

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {SPEED_PRESETS.map((rate) => {
                  const active = Math.abs(audioSettings.playbackRate - rate) < 0.01;
                  return (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => onUpdateAudio({ playbackRate: rate })}
                      className="py-2 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer"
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
            </div>

            <label
              className={`flex items-center justify-between gap-4 p-3.5 glass-panel-subtle select-none ${
                dspLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <div className="space-y-0.5">
                <span className="block text-sm font-medium" style={{ color: 'var(--fg-primary)' }}>
                  {t.audio.pitchFollows}
                </span>
                <span className="block text-xs" style={{ color: 'var(--fg-muted)' }}>
                  {t.audio.pitchFollowsHint}
                </span>
              </div>
              <input
                type="checkbox"
                checked={!audioSettings.preservesPitch}
                disabled={dspLocked}
                onChange={(e) => onUpdateAudio({ preservesPitch: !e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] rounded shrink-0 cursor-pointer disabled:cursor-not-allowed"
              />
            </label>
          </section>

          {/* Tone & Effects Card */}
          <section
            className={`glass-panel p-6 space-y-5 ${
              dspLocked ? 'opacity-45 pointer-events-none' : ''
            }`}
            aria-disabled={dspLocked}
          >
            <div className="flex items-center gap-2.5">
              <Sliders className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-lg font-semibold">
                {t.audio.toneEffects}
              </h2>
            </div>

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{t.audio.bass}</span>
                  <span
                    className="tabular-nums font-mono-num"
                    style={{
                      color:
                        audioSettings.bassBoost !== 0 && dspActive
                          ? 'var(--accent)'
                          : 'var(--fg-muted)',
                    }}
                  >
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

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{t.audio.treble}</span>
                  <span
                    className="tabular-nums font-mono-num"
                    style={{
                      color:
                        audioSettings.trebleBoost !== 0 && dspActive
                          ? 'var(--accent)'
                          : 'var(--fg-muted)',
                    }}
                  >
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

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{t.audio.reverb}</span>
                  <span
                    className="tabular-nums font-mono-num"
                    style={{
                      color:
                        audioSettings.reverb > 0 && dspActive
                          ? 'var(--accent)'
                          : 'var(--fg-muted)',
                    }}
                  >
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

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{t.audio.preamp}</span>
                  <span
                    className="tabular-nums font-mono-num"
                    style={{
                      color:
                        audioSettings.preamp !== 0 && dspActive
                          ? 'var(--accent)'
                          : 'var(--fg-muted)',
                    }}
                  >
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

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{t.audio.balance}</span>
                  <span
                    className="tabular-nums font-mono-num"
                    style={{
                      color:
                        Math.abs(audioSettings.balance) >= 0.04 && dspActive
                          ? 'var(--accent)'
                          : 'var(--fg-muted)',
                    }}
                  >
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
            </div>

            <label className="flex items-center justify-between gap-4 p-3.5 glass-panel-subtle cursor-pointer select-none">
              <span className="text-sm font-medium">{t.audio.normalizer}</span>
              <input
                type="checkbox"
                disabled={dspLocked}
                checked={audioSettings.compressor}
                onChange={(e) => onUpdateAudio({ compressor: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)] rounded shrink-0 cursor-pointer"
              />
            </label>
          </section>
        </div>

        {/* Right Column: 10-Band Equalizer */}
        <section
          className={`glass-panel p-6 space-y-5 ${
            dspLocked ? 'opacity-45 pointer-events-none' : ''
          }`}
          aria-disabled={dspLocked}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AudioLines className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-lg font-semibold">
                {t.audio.tabEq}
              </h2>
            </div>
            <button
              type="button"
              disabled={dspLocked}
              onClick={() =>
                onUpdateAudio({
                  eqPreset: 'flat',
                  eqBands: [...DEFAULT_AUDIO_SETTINGS.eqBands],
                })
              }
              className="text-xs font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {t.audio.flattenEq}
            </button>
          </div>

          {/* Presets */}
          <div className="flex flex-wrap gap-2">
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
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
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

          {/* Live EQ Response Curve */}
          <div className="rounded-xl glass-panel-subtle px-4 py-3 space-y-1.5">
            <div className="relative">
              <div
                className="pointer-events-none absolute inset-y-0 left-0 flex flex-col justify-between text-[10px] font-mono-num"
                style={{ color: 'var(--fg-muted)' }}
                aria-hidden="true"
              >
                <span>+12</span>
                <span>0</span>
                <span>-12</span>
              </div>
              <div className="pl-7">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="w-full h-32"
                  aria-hidden="true"
                >
                  <line
                    x1="0"
                    y1="10"
                    x2="100"
                    y2="10"
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeWidth="0.6"
                  />
                  <line
                    x1="0"
                    y1="50"
                    x2="100"
                    y2="50"
                    stroke="currentColor"
                    strokeOpacity="0.24"
                    strokeDasharray="2 2"
                    strokeWidth="0.8"
                  />
                  <line
                    x1="0"
                    y1="90"
                    x2="100"
                    y2="90"
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeWidth="0.6"
                  />
                  <path d={areaPath} fill="var(--accent)" fillOpacity="0.2" />
                  <path
                    d={polylinePath}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            </div>
            <div
              className="pl-7 flex items-center justify-between text-[10px] font-mono-num"
              style={{ color: 'var(--fg-muted)' }}
              aria-hidden="true"
            >
              <span>{EQ_LABELS[0]}</span>
              <span>{EQ_LABELS[Math.floor(EQ_LABELS.length / 2)]}</span>
              <span>{EQ_LABELS[EQ_LABELS.length - 1]}</span>
            </div>
          </div>

          {/* 10-Band Interactive Sliders */}
          <div className="space-y-3 pt-1">
            {EQ_LABELS.map((label, idx) => {
              const val = audioSettings.eqBands[idx] ?? 0;
              return (
                <div
                  key={label}
                  className="grid grid-cols-[44px_1fr_48px] items-center gap-3"
                >
                  <span
                    className="text-xs font-mono-num font-medium"
                    style={{ color: 'var(--fg-secondary)' }}
                  >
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
                    className="text-xs font-mono-num text-right"
                    style={{
                      color: val !== 0 && dspActive ? 'var(--accent)' : 'var(--fg-muted)',
                    }}
                  >
                    {val > 0 ? `+${val}` : val}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
