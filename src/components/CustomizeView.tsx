import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  RotateCcw,
  Upload,
  Trash2,
  Sun,
  Moon,
  Image as ImageIcon,
  Palette,
  SlidersHorizontal,
  Type,
  Check,
  HardDrive,
  Globe,
  X,
  Copy,
  ArrowLeftRight,
  AlertCircle,
} from 'lucide-react';
import type {
  BackgroundMode,
  CustomThemePreset,
  FontPairing,
  ThemeSettings,
} from '../types/music';
import {
  ACCENT_SWATCHES,
  DEFAULT_LOGO_COLOR,
  DEFAULT_THEME_SETTINGS,
  GENERATED_WALLPAPERS,
  SOLID_BG_SWATCHES,
  compressImageDataUrlForExport,
  parseAppearanceText,
  resolveThemeColors,
  sanitizeFontFamilyName,
  serializeAppearanceText,
  verifyImageDataUrlDecodes,
  type ImportedAppearancePayload,
} from '../lib/theme';
import { formatBytes, type AudioCacheStats } from '../lib/localDb';
import {
  WHATSAPP_SAFE_CHAR_LIMIT,
  parseCacheBackup,
  type VeloCacheBackup,
} from '../lib/backup';
import { VeloLogo } from './VeloLogo';
import { CustomPresetsRow } from './CustomPresetsRow';
import { useI18n } from '../lib/i18n';

interface CustomizeViewProps {
  settings: ThemeSettings;
  customPresets: CustomThemePreset[];
  customBgUrl: string | null;
  currentCover?: string | null;
  coverAverageColor?: string | null;
  cacheStats: AudioCacheStats;
  onUpdateSettings: (patch: Partial<ThemeSettings>) => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: CustomThemePreset) => void;
  onMovePreset: (id: string, direction: 'left' | 'right') => void;
  onDeletePreset: (id: string) => void;
  onUploadCustomBg: (file: File) => void;
  onClearCustomBg: () => void;
  onClearCache: () => void;
  onResetDefaults: () => void;
  onImportAppearance: (payload: ImportedAppearancePayload) => Promise<void> | void;
  onNotifyCopied?: () => void;
  onGenerateCacheBackup: () => Promise<{
    text: string;
    summary: { songs: number; playlists: number; history: number; lyrics: number; presets?: number };
  }>;
  onImportCacheBackup: (backup: VeloCacheBackup) => number;
  onNotifyBackupCopied?: () => void;
}

const BG_MODES: Array<{ id: BackgroundMode; label: string }> = [
  { id: 'cover', label: 'Song Cover' },
  { id: 'wallpaper', label: 'Wallpapers' },
  { id: 'custom', label: 'Custom Image' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'solid', label: 'Solid Color' },
];

const FONTS: Array<{
  id: Exclude<FontPairing, 'custom'>;
  label: string;
  sample: string;
  previewFamily: string;
}> = [
  {
    id: 'modern',
    label: 'Modern Sans',
    sample: 'Outfit + Plus Jakarta',
    previewFamily: "'Outfit', system-ui, sans-serif",
  },
  {
    id: 'geometric',
    label: 'Geometric',
    sample: 'DM Sans',
    previewFamily: "'DM Sans', system-ui, sans-serif",
  },
  {
    id: 'grotesk',
    label: 'Sharp Neo',
    sample: 'Space Grotesk + Inter',
    previewFamily: "'Space Grotesk', system-ui, sans-serif",
  },
  {
    id: 'inter',
    label: 'Clean Minimal',
    sample: 'Inter',
    previewFamily: "'Inter', system-ui, sans-serif",
  },
  {
    id: 'rounded',
    label: 'Warm Rounded',
    sample: 'Nunito',
    previewFamily: "'Nunito', system-ui, sans-serif",
  },
  {
    id: 'editorial',
    label: 'Editorial',
    sample: 'Fraunces + Sans',
    previewFamily: "'Fraunces', Georgia, serif",
  },
  {
    id: 'serif',
    label: 'Classic Serif',
    sample: 'Playfair Display + Sans',
    previewFamily: "'Playfair Display', Georgia, serif",
  },
  {
    id: 'mono',
    label: 'Retro Mono',
    sample: 'JetBrains Mono',
    previewFamily: "'JetBrains Mono', ui-monospace, monospace",
  },
];

const CUSTOM_FONT_SUGGESTIONS = ['Syne', 'Poppins', 'Manrope', 'Lexend', 'Rubik', 'Bricolage Grotesque'];

export function CustomizeView({
  settings,
  customPresets,
  customBgUrl,
  currentCover,
  coverAverageColor,
  cacheStats,
  onUpdateSettings,
  onSavePreset,
  onApplyPreset,
  onMovePreset,
  onDeletePreset,
  onUploadCustomBg,
  onClearCustomBg,
  onClearCache,
  onResetDefaults,
  onImportAppearance,
  onNotifyCopied,
  onGenerateCacheBackup,
  onImportCacheBackup,
  onNotifyBackupCopied,
}: CustomizeViewProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transferSectionRef = useRef<HTMLElement | null>(null);
  const exportTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const backupExportTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [customFontDraft, setCustomFontDraft] = useState(settings.customFontFamily || '');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [copiedExport, setCopiedExport] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importingAppearance, setImportingAppearance] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [backupSummary, setBackupSummary] = useState<{
    songs: number;
    playlists: number;
    history: number;
    lyrics: number;
    presets?: number;
  }>({ songs: 0, playlists: 0, history: 0, lyrics: 0, presets: 0 });
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [backupImportDraft, setBackupImportDraft] = useState('');
  const [backupImportError, setBackupImportError] = useState<string | null>(null);
  const [importingBackup, setImportingBackup] = useState(false);
  const [exportCustomBg, setExportCustomBg] = useState<string | null>(null);
  const [isCompressingExportBg, setIsCompressingExportBg] = useState(false);
  const compressPromiseRef = useRef<Promise<string | null> | null>(null);
  const resolvedColors = resolveThemeColors(settings, coverAverageColor);
  const coverRingColor = coverAverageColor || 'var(--accent)';
  const coverSwatchBg =
    'conic-gradient(from 135deg, #7c50ff, #508bff, #caffe9, #faff6e, #fbcaff, #7c50ff)';

  useEffect(() => {
    if (settings.backgroundMode !== 'custom' || !customBgUrl) {
      compressPromiseRef.current = null;
      setExportCustomBg(null);
      setIsCompressingExportBg(false);
      return;
    }

    if (customBgUrl.length <= 42_000) {
      compressPromiseRef.current = null;
      setExportCustomBg(customBgUrl);
      setIsCompressingExportBg(false);
      return;
    }

    let cancelled = false;
    setExportCustomBg(null);
    setIsCompressingExportBg(true);

    const promise = compressImageDataUrlForExport(customBgUrl).then((compressed) => {
      if (!cancelled) {
        setExportCustomBg(compressed);
        setIsCompressingExportBg(false);
      }
      return compressed;
    });
    compressPromiseRef.current = promise;

    return () => {
      cancelled = true;
    };
  }, [settings.backgroundMode, customBgUrl]);

  const exportText = useMemo(
    () => serializeAppearanceText(settings, exportCustomBg),
    [settings, exportCustomBg]
  );
  const includesCustomImage = Boolean(
    settings.backgroundMode === 'custom' && customBgUrl && exportCustomBg
  );

  useEffect(() => {
    setCustomFontDraft(settings.customFontFamily || '');
  }, [settings.customFontFamily]);

  useEffect(() => {
    if (!resetConfirmOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResetConfirmOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [resetConfirmOpen]);

  useEffect(() => {
    if (!copiedExport) return;
    const timer = window.setTimeout(() => setCopiedExport(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedExport]);

  useEffect(() => {
    if (!copiedBackup) return;
    const timer = window.setTimeout(() => setCopiedBackup(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedBackup]);

  useEffect(() => {
    let cancelled = false;
    onGenerateCacheBackup()
      .then((result) => {
        if (cancelled) return;
        setBackupText(result.text);
        setBackupSummary(result.summary);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [onGenerateCacheBackup, cacheStats.count]);

  const applyCustomFont = (rawName: string) => {
    const clean = sanitizeFontFamilyName(rawName);
    if (!clean) return;
    setCustomFontDraft(clean);
    onUpdateSettings({ fontPairing: 'custom', customFontFamily: clean });
  };

  const handleCopyExport = async () => {
    let textToCopy = exportText;
    if (isCompressingExportBg && compressPromiseRef.current) {
      const compressedBg = await compressPromiseRef.current;
      textToCopy = serializeAppearanceText(settings, compressedBg);
    }

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      // Copy from a temporary textarea holding textToCopy so fallback never copies stale pre-compression text
      const temp = document.createElement('textarea');
      temp.value = textToCopy;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.left = '-9999px';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      try {
        temp.focus();
        temp.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        temp.remove();
      }
    }
    if (copied) {
      setCopiedExport(true);
      onNotifyCopied?.();
    } else if (exportTextareaRef.current) {
      exportTextareaRef.current.focus();
      exportTextareaRef.current.select();
    }
  };

  const handleApplyImport = async () => {
    const parsed = parseAppearanceText(importDraft);
    if (!parsed) {
      setImportError(t.settings.importErrorInvalid);
      return;
    }
    setImportError(null);
    setImportingAppearance(true);
    try {
      let imageError = Boolean(parsed.customBgInvalid);
      let nextPayload = parsed;
      if (parsed.customBgUrl) {
        const decodes = await verifyImageDataUrlDecodes(parsed.customBgUrl);
        if (!decodes) {
          imageError = true;
          nextPayload = { ...parsed, customBgUrl: undefined, customBgInvalid: true };
        }
      }
      await onImportAppearance(nextPayload);
      if (imageError) {
        setImportError(t.settings.importErrorImage);
      } else {
        setImportDraft('');
      }
    } finally {
      setImportingAppearance(false);
    }
  };

  const handleCopyBackup = async () => {
    let textToCopy = backupText;
    if (!textToCopy) {
      const fresh = await onGenerateCacheBackup();
      textToCopy = fresh.text;
      setBackupText(fresh.text);
      setBackupSummary(fresh.summary);
    }

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && backupExportTextareaRef.current) {
      try {
        backupExportTextareaRef.current.focus();
        backupExportTextareaRef.current.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedBackup(true);
      onNotifyBackupCopied?.();
    } else if (backupExportTextareaRef.current) {
      backupExportTextareaRef.current.focus();
      backupExportTextareaRef.current.select();
    }
  };

  const handleApplyBackupImport = async () => {
    setImportingBackup(true);
    try {
      const parsed = await parseCacheBackup(backupImportDraft);
      if (!parsed) {
        setBackupImportError(t.settings.backupErrorInvalid);
        return;
      }
      setBackupImportError(null);
      onImportCacheBackup(parsed);
      setBackupImportDraft('');
    } finally {
      setImportingBackup(false);
    }
  };

  return (
    <div className="space-y-8 pb-10 w-full">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            {t.settings.title}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--fg-muted)' }}>
            {t.settings.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              transferSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {t.settings.exportImportShortcut}
          </button>
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.settings.resetDefaults}
          </button>
        </div>
      </div>

      {/* Language Selector */}
      <section className="glass-panel p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-display text-lg font-semibold">{t.settings.languageTitle}</h2>
          </div>
          <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
            {t.settings.languageDesc}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl glass-panel-subtle shrink-0">
          {(
            [
              { id: 'en', label: 'English' },
              { id: 'cs', label: 'Čeština' },
            ] as const
          ).map((opt) => {
            const active = (settings.language || 'en') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ language: opt.id })}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                style={
                  active
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                    : { color: 'var(--fg-secondary)' }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Custom Presets Carousel */}
      <CustomPresetsRow
        presets={customPresets}
        onSavePreset={onSavePreset}
        onApplyPreset={onApplyPreset}
        onMovePreset={onMovePreset}
        onDeletePreset={onDeletePreset}
      />

      {/* Export & Import Appearance (Uncompressed Plain Text) */}
      <section ref={transferSectionRef} id="appearance-transfer" className="glass-panel p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-display text-lg font-semibold">
              {t.settings.exportImportTitle}
            </h2>
          </div>
          <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
            {t.settings.exportImportDesc}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Export Column */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                <span className="text-sm font-semibold">{t.settings.exportTitle}</span>
                <span className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {isCompressingExportBg
                    ? t.settings.compressingImage
                    : `${t.settings.charCount(exportText.length)}${
                        includesCustomImage ? ` · ${t.settings.includesCustomImage}` : ''
                      }`}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyExport}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold accent-btn cursor-pointer shrink-0 whitespace-nowrap"
              >
                {copiedExport ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedExport ? t.settings.copied : t.settings.copyText}
              </button>
            </div>

            <textarea
              ref={exportTextareaRef}
              readOnly
              spellCheck={false}
              aria-label={t.settings.exportTitle}
              value={exportText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full h-44 px-3.5 py-2.5 rounded-xl text-xs font-mono leading-relaxed bg-black/20 border border-white/15 outline-none focus:border-[var(--accent)] resize-none select-all"
              style={{ color: 'var(--fg-secondary)' }}
            />
          </div>

          {/* Import Column */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold">{t.settings.importTitle}</span>
              <div className="flex items-center gap-2 shrink-0">
                {importDraft.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportDraft('');
                      setImportError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    style={{ color: 'var(--fg-secondary)' }}
                  >
                    {t.settings.clearText}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!importDraft.trim() || importingAppearance}
                  onClick={handleApplyImport}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold accent-btn disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  {t.settings.applyAppearance}
                </button>
              </div>
            </div>

            <textarea
              spellCheck={false}
              aria-label={t.settings.importTitle}
              value={importDraft}
              onChange={(e) => {
                setImportDraft(e.target.value);
                if (importError) setImportError(null);
              }}
              placeholder={t.settings.pastePlaceholder}
              className="w-full h-44 px-3.5 py-2.5 rounded-xl text-xs font-mono leading-relaxed bg-black/20 border border-white/15 outline-none focus:border-[var(--accent)] resize-none"
              style={{ color: 'var(--fg-primary)' }}
            />

            {importError && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs text-red-400"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{importError}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Button & Accent Colors + Glass Polarity */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Palette className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-lg font-semibold">{t.settings.accentTitle}</h2>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ accentFromCover: true })}
              className="text-[11px] font-medium hover:underline cursor-pointer"
              style={{ color: settings.accentFromCover ? 'var(--accent)' : 'var(--fg-muted)' }}
            >
              {settings.accentFromCover ? t.settings.usingCover : t.settings.useCover}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              title={t.settings.coverAvgTitle}
              aria-label={t.settings.coverAvgTitle}
              onClick={() => onUpdateSettings({ accentFromCover: true })}
              className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              style={
                settings.accentFromCover
                  ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                  : undefined
              }
            >
              <span
                className={`${settings.accentFromCover ? 'w-7 h-7' : 'w-8 h-8'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                style={{ background: coverAverageColor || coverSwatchBg }}
              >
                {currentCover ? (
                  <img
                    src={currentCover}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                )}
              </span>
            </button>
            {ACCENT_SWATCHES.map((swatch) => {
              const selected =
                !settings.accentFromCover &&
                settings.accentColor.toLowerCase() === swatch.value.toLowerCase();
              return (
                <button
                  key={swatch.name}
                  type="button"
                  title={t.settings.swatches[swatch.name] || swatch.name}
                  aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                  onClick={() =>
                    onUpdateSettings({
                      accentColor: swatch.value,
                      accentFromCover: false,
                    })
                  }
                  className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                  style={
                    selected
                      ? {
                          boxShadow: `0 0 0 2.5px ${swatch.value}`,
                        }
                      : undefined
                  }
                >
                  <span
                    className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                    style={{ backgroundColor: swatch.value }}
                  />
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div>
                <div className="text-xs font-medium">{t.settings.primaryButton}</div>
                <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.accentFromCover
                    ? `${t.settings.coverTag} · ${resolvedColors.accentColor.toUpperCase()}`
                    : settings.accentColor.toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.accentColor}
                onChange={(e) =>
                  onUpdateSettings({ accentColor: e.target.value, accentFromCover: false })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.lyricsHighlight}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ lyricsFromCover: true })}
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: settings.lyricsFromCover ? 'var(--accent)' : 'var(--fg-muted)' }}
                >
                  {t.settings.songCover}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      lyricsColor: settings.accentColor,
                      lyricsFromCover: Boolean(settings.accentFromCover),
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.settings.matchButton}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={t.settings.coverAvgTitle}
                aria-label={t.settings.coverAvgTitle}
                onClick={() => onUpdateSettings({ lyricsFromCover: true })}
                className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                style={
                  settings.lyricsFromCover
                    ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                    : undefined
                }
              >
                <span
                  className={`${settings.lyricsFromCover ? 'w-7 h-7' : 'w-8 h-8'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                  style={{ background: coverAverageColor || coverSwatchBg }}
                >
                  {currentCover ? (
                    <img
                      src={currentCover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                  )}
                </span>
              </button>
              {ACCENT_SWATCHES.map((swatch) => {
                const activeColor = (settings.lyricsColor || settings.accentColor).toLowerCase();
                const selected =
                  !settings.lyricsFromCover && activeColor === swatch.value.toLowerCase();
                return (
                  <button
                    key={swatch.name}
                    type="button"
                    title={t.settings.swatches[swatch.name] || swatch.name}
                    aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                    onClick={() =>
                      onUpdateSettings({ lyricsColor: swatch.value, lyricsFromCover: false })
                    }
                    className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={
                      selected
                        ? { boxShadow: `0 0 0 2.5px ${swatch.value}` }
                        : undefined
                    }
                  >
                    <span
                      className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div>
                <div className="text-xs font-medium">{t.settings.customLyricsColor}</div>
                <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.lyricsFromCover
                    ? `${t.settings.coverTag} · ${resolvedColors.lyricsColor.toUpperCase()}`
                    : (settings.lyricsColor || settings.accentColor).toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.lyricsColor}
                onChange={(e) =>
                  onUpdateSettings({ lyricsColor: e.target.value, lyricsFromCover: false })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.appIconColor}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ logoFromCover: true })}
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: settings.logoFromCover ? 'var(--accent)' : 'var(--fg-muted)' }}
                >
                  {t.settings.songCover}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      logoColor: settings.accentColor,
                      logoFromCover: Boolean(settings.accentFromCover),
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.settings.matchButton}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ logoColor: DEFAULT_LOGO_COLOR, logoFromCover: false })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  {t.settings.original}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={t.settings.coverAvgTitle}
                aria-label={t.settings.coverAvgTitle}
                onClick={() => onUpdateSettings({ logoFromCover: true })}
                className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                style={
                  settings.logoFromCover
                    ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                    : undefined
                }
              >
                <span
                  className={`${settings.logoFromCover ? 'w-7 h-7' : 'w-8 h-8'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                  style={{ background: coverAverageColor || coverSwatchBg }}
                >
                  {currentCover ? (
                    <img
                      src={currentCover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                  )}
                </span>
              </button>
              {ACCENT_SWATCHES.map(
                (swatch) => {
                  const activeColor = (settings.logoColor || DEFAULT_LOGO_COLOR).toLowerCase();
                  const selected =
                    !settings.logoFromCover && activeColor === swatch.value.toLowerCase();
                  return (
                    <button
                      key={`logo-${swatch.name}`}
                      type="button"
                      title={t.settings.swatches[swatch.name] || swatch.name}
                      aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                      onClick={() =>
                        onUpdateSettings({ logoColor: swatch.value, logoFromCover: false })
                      }
                      className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                      style={
                        selected ? { boxShadow: `0 0 0 2.5px ${swatch.value}` } : undefined
                      }
                    >
                      <span
                        className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                        style={{ backgroundColor: swatch.value }}
                      />
                    </button>
                  );
                }
              )}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div className="flex items-center gap-3">
                <VeloLogo className="w-8 h-8 shrink-0" />
                <div>
                  <div className="text-xs font-medium">{t.settings.customIconColor}</div>
                  <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                    {settings.logoFromCover
                      ? `${t.settings.coverTag} · ${resolvedColors.logoColor.toUpperCase()}`
                      : (settings.logoColor || DEFAULT_LOGO_COLOR).toUpperCase()}
                  </div>
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.logoColor}
                onChange={(e) =>
                  onUpdateSettings({ logoColor: e.target.value, logoFromCover: false })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.visualizerColor}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ visualizerFromCover: true })}
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{
                    color: settings.visualizerFromCover ? 'var(--accent)' : 'var(--fg-muted)',
                  }}
                >
                  {t.settings.songCover}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      visualizerColor: settings.accentColor,
                      visualizerFromCover: Boolean(settings.accentFromCover),
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.settings.matchButton}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={t.settings.coverAvgTitle}
                aria-label={t.settings.coverAvgTitle}
                onClick={() => onUpdateSettings({ visualizerFromCover: true })}
                className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                style={
                  settings.visualizerFromCover
                    ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                    : undefined
                }
              >
                <span
                  className={`${settings.visualizerFromCover ? 'w-7 h-7' : 'w-8 h-8'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                  style={{ background: coverAverageColor || coverSwatchBg }}
                >
                  {currentCover ? (
                    <img
                      src={currentCover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                  )}
                </span>
              </button>
              {ACCENT_SWATCHES.map((swatch) => {
                const activeColor = (
                  settings.visualizerColor || settings.accentColor
                ).toLowerCase();
                const selected =
                  !settings.visualizerFromCover && activeColor === swatch.value.toLowerCase();
                return (
                  <button
                    key={`viz-${swatch.name}`}
                    type="button"
                    title={t.settings.swatches[swatch.name] || swatch.name}
                    aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                    onClick={() =>
                      onUpdateSettings({ visualizerColor: swatch.value, visualizerFromCover: false })
                    }
                    className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={selected ? { boxShadow: `0 0 0 2.5px ${swatch.value}` } : undefined}
                  >
                    <span
                      className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div>
                <div className="text-xs font-medium">{t.settings.customVisualizerColor}</div>
                <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.visualizerFromCover
                    ? `${t.settings.coverTag} · ${resolvedColors.visualizerColor.toUpperCase()}`
                    : (settings.visualizerColor || settings.accentColor).toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.visualizerColor}
                onChange={(e) =>
                  onUpdateSettings({ visualizerColor: e.target.value, visualizerFromCover: false })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          {/* Panel Color */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.panelColor}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ glassPanelCustomColor: true, glassPanelFromCover: true })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{
                    color:
                      settings.glassPanelCustomColor && settings.glassPanelFromCover
                        ? 'var(--accent)'
                        : 'var(--fg-muted)',
                  }}
                >
                  {t.settings.songCover}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassPanelCustomColor: true,
                      glassPanelColor: settings.accentColor,
                      glassPanelFromCover: Boolean(settings.accentFromCover),
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.settings.matchButton}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={t.settings.coverAvgTitle}
                aria-label={t.settings.coverAvgTitle}
                onClick={() =>
                  onUpdateSettings({ glassPanelCustomColor: true, glassPanelFromCover: true })
                }
                className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                style={
                  settings.glassPanelCustomColor && settings.glassPanelFromCover
                    ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                    : undefined
                }
              >
                <span
                  className={`${
                    settings.glassPanelCustomColor && settings.glassPanelFromCover
                      ? 'w-7 h-7'
                      : 'w-8 h-8'
                  } rounded-full overflow-hidden flex items-center justify-center transition-all`}
                  style={{ background: coverAverageColor || coverSwatchBg }}
                >
                  {currentCover ? (
                    <img
                      src={currentCover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                  )}
                </span>
              </button>
              {ACCENT_SWATCHES.map((swatch) => {
                const activeColor = (
                  settings.glassPanelColor ||
                  (settings.glassMode === 'dark' ? '#0e0e0f' : '#ffffff')
                ).toLowerCase();
                const selected =
                  settings.glassPanelCustomColor &&
                  !settings.glassPanelFromCover &&
                  activeColor === swatch.value.toLowerCase();
                return (
                  <button
                    key={`panel-${swatch.name}`}
                    type="button"
                    title={t.settings.swatches[swatch.name] || swatch.name}
                    aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                    onClick={() =>
                      onUpdateSettings({
                        glassPanelCustomColor: true,
                        glassPanelFromCover: false,
                        glassPanelColor: swatch.value,
                      })
                    }
                    className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={selected ? { boxShadow: `0 0 0 2.5px ${swatch.value}` } : undefined}
                  >
                    <span
                      className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div>
                <div className="text-xs font-medium">{t.settings.panelColorPicker}</div>
                <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {!settings.glassPanelCustomColor
                    ? `${t.settings.followMode} · ${resolvedColors.panelColor.toUpperCase()}`
                    : settings.glassPanelFromCover
                      ? `${t.settings.coverTag} · ${resolvedColors.panelColor.toUpperCase()}`
                      : resolvedColors.panelColor.toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.panelColor}
                onChange={(e) =>
                  onUpdateSettings({
                    glassPanelCustomColor: true,
                    glassPanelFromCover: false,
                    glassPanelColor: e.target.value,
                  })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          {/* Reflection Color */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.reflectionColor}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassReflectionCustomColor: true,
                      glassReflectionFromCover: true,
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{
                    color:
                      settings.glassReflectionCustomColor && settings.glassReflectionFromCover
                        ? 'var(--accent)'
                        : 'var(--fg-muted)',
                  }}
                >
                  {t.settings.songCover}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassReflectionCustomColor: true,
                      glassReflectionColor: settings.accentColor,
                      glassReflectionFromCover: Boolean(settings.accentFromCover),
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.settings.matchButton}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={t.settings.coverAvgTitle}
                aria-label={t.settings.coverAvgTitle}
                onClick={() =>
                  onUpdateSettings({
                    glassReflectionCustomColor: true,
                    glassReflectionFromCover: true,
                  })
                }
                className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                style={
                  settings.glassReflectionCustomColor && settings.glassReflectionFromCover
                    ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                    : undefined
                }
              >
                <span
                  className={`${
                    settings.glassReflectionCustomColor && settings.glassReflectionFromCover
                      ? 'w-7 h-7'
                      : 'w-8 h-8'
                  } rounded-full overflow-hidden flex items-center justify-center transition-all`}
                  style={{ background: coverAverageColor || coverSwatchBg }}
                >
                  {currentCover ? (
                    <img
                      src={currentCover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                  )}
                </span>
              </button>
              {ACCENT_SWATCHES.map((swatch) => {
                const activeColor = (settings.glassReflectionColor || '#ffffff').toLowerCase();
                const selected =
                  settings.glassReflectionCustomColor &&
                  !settings.glassReflectionFromCover &&
                  activeColor === swatch.value.toLowerCase();
                return (
                  <button
                    key={`reflection-${swatch.name}`}
                    type="button"
                    title={t.settings.swatches[swatch.name] || swatch.name}
                    aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                    onClick={() =>
                      onUpdateSettings({
                        glassReflectionCustomColor: true,
                        glassReflectionFromCover: false,
                        glassReflectionColor: swatch.value,
                      })
                    }
                    className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={selected ? { boxShadow: `0 0 0 2.5px ${swatch.value}` } : undefined}
                  >
                    <span
                      className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div>
                <div className="text-xs font-medium">{t.settings.reflectionColorPicker}</div>
                <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {!settings.glassReflectionCustomColor
                    ? `${t.settings.followMode} · ${resolvedColors.reflectionColor.toUpperCase()}`
                    : settings.glassReflectionFromCover
                      ? `${t.settings.coverTag} · ${resolvedColors.reflectionColor.toUpperCase()}`
                      : resolvedColors.reflectionColor.toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.reflectionColor}
                onChange={(e) =>
                  onUpdateSettings({
                    glassReflectionCustomColor: true,
                    glassReflectionFromCover: false,
                    glassReflectionColor: e.target.value,
                  })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          {/* Text Color */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.textColor}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ glassTextCustomColor: true, glassTextFromCover: true })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{
                    color:
                      settings.glassTextCustomColor && settings.glassTextFromCover
                        ? 'var(--accent)'
                        : 'var(--fg-muted)',
                  }}
                >
                  {t.settings.songCover}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassTextCustomColor: true,
                      glassTextColor: settings.accentColor,
                      glassTextFromCover: Boolean(settings.accentFromCover),
                    })
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.settings.matchButton}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={t.settings.coverAvgTitle}
                aria-label={t.settings.coverAvgTitle}
                onClick={() =>
                  onUpdateSettings({ glassTextCustomColor: true, glassTextFromCover: true })
                }
                className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                style={
                  settings.glassTextCustomColor && settings.glassTextFromCover
                    ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                    : undefined
                }
              >
                <span
                  className={`${
                    settings.glassTextCustomColor && settings.glassTextFromCover
                      ? 'w-7 h-7'
                      : 'w-8 h-8'
                  } rounded-full overflow-hidden flex items-center justify-center transition-all`}
                  style={{ background: coverAverageColor || coverSwatchBg }}
                >
                  {currentCover ? (
                    <img
                      src={currentCover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                  )}
                </span>
              </button>
              {ACCENT_SWATCHES.map((swatch) => {
                const activeColor = (
                  settings.glassTextColor ||
                  (settings.glassMode === 'dark' ? '#fafafa' : '#0f172a')
                ).toLowerCase();
                const selected =
                  settings.glassTextCustomColor &&
                  !settings.glassTextFromCover &&
                  activeColor === swatch.value.toLowerCase();
                return (
                  <button
                    key={`text-${swatch.name}`}
                    type="button"
                    title={t.settings.swatches[swatch.name] || swatch.name}
                    aria-label={`${t.settings.swatches[swatch.name] || swatch.name} (${swatch.value})`}
                    onClick={() =>
                      onUpdateSettings({
                        glassTextCustomColor: true,
                        glassTextFromCover: false,
                        glassTextColor: swatch.value,
                      })
                    }
                    className="color-swatch keep-circle w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={selected ? { boxShadow: `0 0 0 2.5px ${swatch.value}` } : undefined}
                  >
                    <span
                      className={`${selected ? 'w-7 h-7' : 'w-8 h-8'} rounded-full transition-all`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
              <div>
                <div className="text-xs font-medium">{t.settings.textColorPicker}</div>
                <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {!settings.glassTextCustomColor
                    ? `${t.settings.followMode} · ${resolvedColors.textColor.toUpperCase()}`
                    : settings.glassTextFromCover
                      ? `${t.settings.coverTag} · ${resolvedColors.textColor.toUpperCase()}`
                      : resolvedColors.textColor.toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={resolvedColors.textColor}
                onChange={(e) =>
                  onUpdateSettings({
                    glassTextCustomColor: true,
                    glassTextFromCover: false,
                    glassTextColor: e.target.value,
                  })
                }
                className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Glass & Blur Tuning */}
        <div className="glass-panel p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-display text-lg font-semibold">{t.settings.liquidGlassTitle}</h2>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>{t.settings.bgBlur}</span>
                <span className="font-mono-num" style={{ color: 'var(--accent)' }}>
                  {settings.backgroundBlur}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={1}
                value={settings.backgroundBlur}
                onChange={(e) =>
                  onUpdateSettings({ backgroundBlur: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>{t.settings.bgDim}</span>
                <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.backgroundDim}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                step={1}
                value={settings.backgroundDim}
                onChange={(e) =>
                  onUpdateSettings({ backgroundDim: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>{t.settings.panelBlur}</span>
                <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.glassBlur}px
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={48}
                step={1}
                value={settings.glassBlur}
                onChange={(e) =>
                  onUpdateSettings({ glassBlur: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>{t.settings.glassRefraction}</span>
                <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.glassRefraction ?? 36}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={1}
                value={settings.glassRefraction ?? 36}
                onChange={(e) =>
                  onUpdateSettings({ glassRefraction: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>{t.settings.glassOpacity}</span>
                <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.glassOpacity}%
                </span>
              </div>
              <input
                type="range"
                min={12}
                max={82}
                step={1}
                value={settings.glassOpacity}
                onChange={(e) =>
                  onUpdateSettings({ glassOpacity: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>{t.settings.cornerRoundness}</span>
                <span className="font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                  {settings.panelRadius}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={28}
                step={1}
                value={settings.panelRadius}
                onChange={(e) =>
                  onUpdateSettings({ panelRadius: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </label>

            <div className="space-y-1.5 pt-1">
              <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                {t.settings.cornerShape}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ cornerStyle: 'round' })}
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.cornerStyle === 'round'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.round}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ cornerStyle: 'squircle' })}
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.cornerStyle === 'squircle'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.squircle}
                </button>
              </div>
            </div>

            <div className="space-y-1.5 pt-2">
              <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                {t.settings.glassThemeMode}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ glassMode: 'dark' })}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.glassMode === 'dark'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  <Moon className="w-3.5 h-3.5" />
                  {t.settings.darkGlass}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassMode: 'light',
                      glassOpacity: Math.max(settings.glassOpacity, 52),
                    })
                  }
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.glassMode === 'light'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  <Sun className="w-3.5 h-3.5" />
                  {t.settings.lightFrost}
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                {t.settings.panelColor}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ glassPanelCustomColor: false })}
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    !settings.glassPanelCustomColor
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.followMode}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassPanelCustomColor: true,
                      glassPanelColor:
                        settings.glassPanelColor ||
                        (settings.glassMode === 'dark' ? '#0e0e0f' : '#ffffff'),
                    })
                  }
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.glassPanelCustomColor
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.customColor}
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                {t.settings.reflectionColor}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ glassReflectionCustomColor: false })}
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    !settings.glassReflectionCustomColor
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.followMode}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassReflectionCustomColor: true,
                      glassReflectionColor: settings.glassReflectionColor || '#ffffff',
                    })
                  }
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.glassReflectionCustomColor
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.customColor}
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                {t.settings.textColor}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ glassTextCustomColor: false })}
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    !settings.glassTextCustomColor
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.followMode}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      glassTextCustomColor: true,
                      glassTextColor:
                        settings.glassTextColor ||
                        (settings.glassMode === 'dark' ? '#fafafa' : '#0f172a'),
                    })
                  }
                  className="py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    settings.glassTextCustomColor
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : {
                          background: 'rgba(148,163,184,0.14)',
                          color: 'var(--fg-secondary)',
                        }
                  }
                >
                  {t.settings.customColor}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Background Source Picker */}
      <section className="glass-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-display text-lg font-semibold">{t.settings.bgSourceTitle}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl glass-panel-subtle">
            {BG_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateSettings({ backgroundMode: m.id })}
                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={
                  settings.backgroundMode === m.id
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                    : { color: 'var(--fg-secondary)' }
                }
              >
                {t.settings.bgModes[m.id]}
              </button>
            ))}
          </div>
        </div>

        {settings.backgroundMode === 'cover' && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm max-w-xl" style={{ color: 'var(--fg-secondary)' }}>
              {t.settings.bgCoverDesc(settings.backgroundBlur)}
            </p>
            <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none whitespace-nowrap glass-panel-subtle px-3.5 py-2.5">
              <input
                type="checkbox"
                checked={settings.ambientCoverWarp}
                onChange={(e) =>
                  onUpdateSettings({ ambientCoverWarp: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
              />
              <span>{t.settings.ambientWarp}</span>
            </label>
          </div>
        )}

        {settings.backgroundMode === 'wallpaper' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {GENERATED_WALLPAPERS.map((wp) => {
              const selected = settings.wallpaperId === wp.id;
              const wpLabel = t.settings.wallpapers[wp.id] || wp.label;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      backgroundMode: 'wallpaper',
                      wallpaperId: wp.id,
                    })
                  }
                  className={`group relative rounded-xl overflow-hidden aspect-video text-left cursor-pointer transition-all ${
                    selected ? 'ring-2 ring-[var(--accent)] scale-[1.01]' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <img
                    src={wp.url}
                    alt={wpLabel}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent">
                    <span className="text-xs font-medium text-white">{wpLabel}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {settings.backgroundMode === 'custom' && (
          <div className="flex flex-wrap items-center gap-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadCustomBg(file);
                e.target.value = '';
              }}
            />
            {customBgUrl ? (
              <div className="w-56 aspect-video rounded-xl overflow-hidden border border-white/15 shrink-0">
                <img
                  src={customBgUrl}
                  alt="Custom background preview"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : null}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {customBgUrl ? t.settings.replaceImage : t.settings.uploadImage}
                </button>
                {customBgUrl && (
                  <button
                    type="button"
                    onClick={onClearCustomBg}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium glass-panel-subtle text-red-400 hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.common.remove}
                  </button>
                )}
              </div>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.customBgHint}
              </p>
            </div>
          </div>
        )}

        {settings.backgroundMode === 'gradient' && (() => {
          const resolvedGradStart =
            settings.gradientStartFromCover && coverAverageColor
              ? coverAverageColor
              : settings.gradientStart;
          const resolvedGradEnd =
            settings.gradientEndFromCover && coverAverageColor
              ? coverAverageColor
              : settings.gradientEnd;
          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
              <div className="space-y-3 p-3.5 glass-panel-subtle">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium">{t.settings.startColor}</div>
                    <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                      {settings.gradientStartFromCover
                        ? `${t.lyrics.coverShort} · ${resolvedGradStart.toUpperCase()}`
                        : settings.gradientStart.toUpperCase()}
                    </div>
                  </div>
                  <input
                    type="color"
                    value={resolvedGradStart}
                    onChange={(e) =>
                      onUpdateSettings({
                        gradientStart: e.target.value,
                        gradientStartFromCover: false,
                      })
                    }
                    className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    title={t.settings.coverAvgTitle}
                    aria-label={t.settings.coverAvgTitle}
                    onClick={() => onUpdateSettings({ gradientStartFromCover: true })}
                    className="color-swatch keep-circle w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={
                      settings.gradientStartFromCover
                        ? { boxShadow: `0 0 0 2px ${coverRingColor}` }
                        : undefined
                    }
                  >
                    <span
                      className={`${settings.gradientStartFromCover ? 'w-5.5 h-5.5' : 'w-6.5 h-6.5'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                      style={{ background: coverAverageColor || coverSwatchBg }}
                    >
                      {currentCover ? (
                        <img
                          src={currentCover}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-3 h-3 text-white drop-shadow" />
                      )}
                    </span>
                  </button>
                  {ACCENT_SWATCHES.map((swatch) => {
                    const selected =
                      !settings.gradientStartFromCover &&
                      settings.gradientStart.toLowerCase() === swatch.value.toLowerCase();
                    const swatchLabel = t.settings.swatches[swatch.name] || swatch.name;
                    return (
                      <button
                        key={`grad-start-${swatch.name}`}
                        type="button"
                        title={`${t.settings.startColor}: ${swatchLabel}`}
                        aria-label={`${t.settings.startColor}: ${swatchLabel}`}
                        onClick={() =>
                          onUpdateSettings({
                            gradientStart: swatch.value,
                            gradientStartFromCover: false,
                          })
                        }
                        className="color-swatch keep-circle w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                        style={
                          selected
                            ? { boxShadow: `0 0 0 2px ${swatch.value}` }
                            : undefined
                        }
                      >
                        <span
                          className={`${selected ? 'w-5.5 h-5.5' : 'w-6.5 h-6.5'} rounded-full transition-all`}
                          style={{ backgroundColor: swatch.value }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 p-3.5 glass-panel-subtle">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium">{t.settings.endColor}</div>
                    <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                      {settings.gradientEndFromCover
                        ? `${t.lyrics.coverShort} · ${resolvedGradEnd.toUpperCase()}`
                        : settings.gradientEnd.toUpperCase()}
                    </div>
                  </div>
                  <input
                    type="color"
                    value={resolvedGradEnd}
                    onChange={(e) =>
                      onUpdateSettings({
                        gradientEnd: e.target.value,
                        gradientEndFromCover: false,
                      })
                    }
                    className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    title={t.settings.coverAvgTitle}
                    aria-label={t.settings.coverAvgTitle}
                    onClick={() => onUpdateSettings({ gradientEndFromCover: true })}
                    className="color-swatch keep-circle w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={
                      settings.gradientEndFromCover
                        ? { boxShadow: `0 0 0 2px ${coverRingColor}` }
                        : undefined
                    }
                  >
                    <span
                      className={`${settings.gradientEndFromCover ? 'w-5.5 h-5.5' : 'w-6.5 h-6.5'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                      style={{ background: coverAverageColor || coverSwatchBg }}
                    >
                      {currentCover ? (
                        <img
                          src={currentCover}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-3 h-3 text-white drop-shadow" />
                      )}
                    </span>
                  </button>
                  {ACCENT_SWATCHES.map((swatch) => {
                    const selected =
                      !settings.gradientEndFromCover &&
                      settings.gradientEnd.toLowerCase() === swatch.value.toLowerCase();
                    const swatchLabel = t.settings.swatches[swatch.name] || swatch.name;
                    return (
                      <button
                        key={`grad-end-${swatch.name}`}
                        type="button"
                        title={`${t.settings.endColor}: ${swatchLabel}`}
                        aria-label={`${t.settings.endColor}: ${swatchLabel}`}
                        onClick={() =>
                          onUpdateSettings({
                            gradientEnd: swatch.value,
                            gradientEndFromCover: false,
                          })
                        }
                        className="color-swatch keep-circle w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                        style={
                          selected
                            ? { boxShadow: `0 0 0 2px ${swatch.value}` }
                            : undefined
                        }
                      >
                        <span
                          className={`${selected ? 'w-5.5 h-5.5' : 'w-6.5 h-6.5'} rounded-full transition-all`}
                          style={{ backgroundColor: swatch.value }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {settings.backgroundMode === 'solid' && (() => {
          const resolvedSolidBg =
            settings.solidBackgroundFromCover && coverAverageColor
              ? coverAverageColor
              : settings.solidBackgroundColor || '#000000';
          return (
            <div className="space-y-4 max-w-2xl">
              <label className="flex items-center justify-between gap-3 p-3 glass-panel-subtle cursor-pointer">
                <div>
                  <div className="text-xs font-medium">{t.settings.solidColorLabel}</div>
                  <div className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                    {settings.solidBackgroundFromCover
                      ? `${t.lyrics.coverShort} · ${resolvedSolidBg.toUpperCase()}`
                      : (settings.solidBackgroundColor || '#000000').toUpperCase()}
                  </div>
                </div>
                <input
                  type="color"
                  value={resolvedSolidBg}
                  onChange={(e) =>
                    onUpdateSettings({
                      solidBackgroundColor: e.target.value,
                      solidBackgroundFromCover: false,
                    })
                  }
                  className="w-9 h-9 rounded-lg border-0 bg-transparent cursor-pointer"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  title={t.settings.coverAvgTitle}
                  aria-label={t.settings.coverAvgTitle}
                  onClick={() => onUpdateSettings({ solidBackgroundFromCover: true })}
                  className="color-swatch keep-circle w-9 h-9 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                  style={
                    settings.solidBackgroundFromCover
                      ? { boxShadow: `0 0 0 2.5px ${coverRingColor}` }
                      : undefined
                  }
                >
                  <span
                    className={`${settings.solidBackgroundFromCover ? 'w-6.5 h-6.5' : 'w-7.5 h-7.5'} rounded-full overflow-hidden flex items-center justify-center transition-all`}
                    style={{ background: coverAverageColor || coverSwatchBg }}
                  >
                    {currentCover ? (
                      <img
                        src={currentCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-white drop-shadow" />
                    )}
                  </span>
                </button>
                {SOLID_BG_SWATCHES.map((hex) => {
                  const selected =
                    !settings.solidBackgroundFromCover &&
                    (settings.solidBackgroundColor || '#000000').toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex.toUpperCase()}
                      aria-label={`${t.settings.solidColorLabel} ${hex.toUpperCase()}`}
                      onClick={() =>
                        onUpdateSettings({
                          solidBackgroundColor: hex,
                          solidBackgroundFromCover: false,
                        })
                      }
                      className="color-swatch keep-circle w-9 h-9 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                      style={
                        selected
                          ? { boxShadow: '0 0 0 2.5px var(--accent)' }
                          : { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)' }
                      }
                    >
                      <span
                        className={`${selected ? 'w-6.5 h-6.5' : 'w-7.5 h-7.5'} rounded-full transition-all border border-white/15`}
                        style={{ backgroundColor: hex }}
                      />
                    </button>
                  );
                })}
                {ACCENT_SWATCHES.map((swatch) => {
                  const selected =
                    !settings.solidBackgroundFromCover &&
                    (settings.solidBackgroundColor || '#000000').toLowerCase() === swatch.value.toLowerCase();
                  const swatchLabel = t.settings.swatches[swatch.name] || swatch.name;
                  return (
                    <button
                      key={`solid-accent-${swatch.name}`}
                      type="button"
                      title={`${t.settings.solidColorLabel}: ${swatchLabel}`}
                      aria-label={`${t.settings.solidColorLabel}: ${swatchLabel}`}
                      onClick={() =>
                        onUpdateSettings({
                          solidBackgroundColor: swatch.value,
                          solidBackgroundFromCover: false,
                        })
                      }
                      className="color-swatch keep-circle w-9 h-9 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                      style={
                        selected
                          ? { boxShadow: `0 0 0 2.5px ${swatch.value}` }
                          : undefined
                      }
                    >
                      <span
                        className={`${selected ? 'w-6.5 h-6.5' : 'w-7.5 h-7.5'} rounded-full transition-all`}
                        style={{ backgroundColor: swatch.value }}
                      />
                    </button>
                  );
                })}
              </div>

              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.solidColorHint}
              </p>
            </div>
          );
        })()}

        {/* Background Bass Reaction */}
        <div className="pt-4 border-t border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">{t.settings.bgReactionTitle}</h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.bgReactionDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.bgReactionEnabled)}
              onClick={() =>
                onUpdateSettings({ bgReactionEnabled: !settings.bgReactionEnabled })
              }
              className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
              style={{
                backgroundColor: settings.bgReactionEnabled
                  ? 'var(--accent)'
                  : 'rgba(148, 163, 184, 0.28)',
              }}
            >
              <span
                className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                  settings.bgReactionEnabled ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <AnimatePresence initial={false}>
            {settings.bgReactionEnabled && (
              <motion.div
                key="bg-reaction-controls"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <label className="block p-3.5 glass-panel-subtle space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{t.settings.bgReactionShake}</span>
                      <span className="tabular-nums font-mono-num" style={{ color: 'var(--accent)' }}>
                        {settings.bgReactionShake ?? 50}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.bgReactionShake ?? 50}
                      onChange={(e) =>
                        onUpdateSettings({ bgReactionShake: Number(e.target.value) })
                      }
                      className="w-full glass-slider"
                    />
                  </label>

                  <label className="block p-3.5 glass-panel-subtle space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{t.settings.bgReactionLight}</span>
                      <span className="tabular-nums font-mono-num" style={{ color: 'var(--accent)' }}>
                        {settings.bgReactionLight ?? 50}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.bgReactionLight ?? 50}
                      onChange={(e) =>
                        onUpdateSettings({ bgReactionLight: Number(e.target.value) })
                      }
                      className="w-full glass-slider"
                    />
                  </label>

                  <div className="block p-3.5 glass-panel-subtle space-y-2.5 sm:col-span-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{t.settings.bgReactionFreq}</span>
                      <span className="tabular-nums font-mono-num" style={{ color: 'var(--accent)' }}>
                        {Math.min(512, Math.max(32, Math.round((settings.bgReactionFreq ?? 128) / 32) * 32))} Hz
                      </span>
                    </div>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-end justify-between gap-0.5 px-0.5">
                        {Array.from({ length: 16 }, (_, idx) => {
                          const freq = (idx + 1) * 32;
                          const currentFreq = Math.min(
                            512,
                            Math.max(32, Math.round((settings.bgReactionFreq ?? 128) / 32) * 32)
                          );
                          const isCurrent = currentFreq === freq;
                          const isInRange = freq <= currentFreq;
                          return (
                            <button
                              key={freq}
                              type="button"
                              onClick={() => onUpdateSettings({ bgReactionFreq: freq })}
                              title={`${freq} Hz`}
                              className="flex flex-col items-center gap-1 cursor-pointer select-none min-w-0 flex-1 transition-colors"
                              style={{
                                color: isCurrent
                                  ? 'var(--accent)'
                                  : isInRange
                                    ? 'var(--fg-secondary)'
                                    : 'var(--fg-muted)',
                              }}
                            >
                              <span
                                className={`text-[8px] sm:text-[10px] leading-none font-mono-num tabular-nums ${
                                  isCurrent ? 'font-bold' : 'font-normal'
                                }`}
                              >
                                {freq}
                              </span>
                              <span
                                className="w-px transition-all"
                                style={{
                                  height: isCurrent ? '8px' : '5px',
                                  backgroundColor: isCurrent
                                    ? 'var(--accent)'
                                    : isInRange
                                      ? 'var(--fg-secondary)'
                                      : 'rgba(148,163,184,0.35)',
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="range"
                        min={32}
                        max={512}
                        step={32}
                        value={Math.min(512, Math.max(32, Math.round((settings.bgReactionFreq ?? 128) / 32) * 32))}
                        onChange={(e) =>
                          onUpdateSettings({ bgReactionFreq: Number(e.target.value) })
                        }
                        aria-label={t.settings.bgReactionFreq}
                        className="w-full glass-slider"
                      />
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {t.settings.bgReactionFreqHint}
                    </p>
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between gap-4 p-3.5 glass-panel-subtle">
                    <span className="text-xs font-medium">{t.settings.bgReactionShakeUI}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.bgReactionShakeUI)}
                      onClick={() =>
                        onUpdateSettings({ bgReactionShakeUI: !settings.bgReactionShakeUI })
                      }
                      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
                      style={{
                        backgroundColor: settings.bgReactionShakeUI
                          ? 'var(--accent)'
                          : 'rgba(148, 163, 184, 0.28)',
                      }}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                          settings.bgReactionShakeUI ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Navigation Layout, Typography & Player Preferences */}
      <section className="glass-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold">{t.settings.navTypeTitle}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
              {t.settings.navTypeDesc}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
            <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.compactVisualizerInPlayer}
                onChange={(e) =>
                  onUpdateSettings({ compactVisualizerInPlayer: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
              />
              <span>{t.settings.miniVisualizer}</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.lyricsVisualizerEnabled ?? true}
                onChange={(e) =>
                  onUpdateSettings({ lyricsVisualizerEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
              />
              <span>{t.lyrics.visualizer}</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.coverScaleWithSpace ?? false}
                onChange={(e) =>
                  onUpdateSettings({ coverScaleWithSpace: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--accent)] rounded cursor-pointer"
              />
              <span>{t.lyrics.scaleCover}</span>
            </label>
          </div>
        </div>

        {(settings.lyricsVisualizerEnabled ?? true) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg glass-panel-subtle p-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--fg-secondary)' }}>{t.lyrics.vizBottomOpacity}</span>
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
                  onUpdateSettings({ lyricsVisualizerBottomOpacity: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--fg-secondary)' }}>{t.lyrics.vizTopOpacity}</span>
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
                  onUpdateSettings({ lyricsVisualizerTopOpacity: Number(e.target.value) })
                }
                className="w-full glass-slider"
              />
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
            {t.settings.navLayout}
          </div>
          <div className="grid grid-cols-2 gap-2 max-w-md">
            <button
              type="button"
              onClick={() => onUpdateSettings({ navigationStyle: 'sidebar' })}
              className="py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              style={
                settings.navigationStyle === 'sidebar'
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                  : {
                      background: 'rgba(148,163,184,0.14)',
                      color: 'var(--fg-secondary)',
                    }
              }
            >
              {t.settings.sidebar}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ navigationStyle: 'menu' })}
              className="py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              style={
                settings.navigationStyle === 'menu'
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                  : {
                      background: 'rgba(148,163,184,0.14)',
                      color: 'var(--fg-secondary)',
                    }
              }
            >
              {t.settings.menuBtn}
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
            <Type className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t.settings.typography}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {FONTS.map((f) => {
              const selected = settings.fontPairing === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateSettings({ fontPairing: f.id })}
                  className={`p-4 rounded-xl text-left transition-colors cursor-pointer ${
                    selected ? 'ring-2 ring-[var(--accent)] bg-white/10' : 'glass-panel-subtle hover:bg-white/10'
                  }`}
                >
                  <div
                    className="text-sm font-semibold truncate"
                    style={{ fontFamily: f.previewFamily }}
                  >
                    {t.settings.fonts[f.id] || f.label}
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--fg-muted)' }}>
                    {f.sample}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Custom Font Option */}
          <div
            className={`p-4 rounded-xl space-y-3 transition-colors ${
              settings.fontPairing === 'custom'
                ? 'ring-2 ring-[var(--accent)] bg-white/10'
                : 'glass-panel-subtle'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">{t.settings.customFont}</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                  {t.settings.customFontDesc}
                </div>
              </div>
              {settings.fontPairing === 'custom' && settings.customFontFamily && (
                <span className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                  {t.settings.activeFont(settings.customFontFamily)}
                </span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyCustomFont(customFontDraft);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={customFontDraft}
                onChange={(e) => setCustomFontDraft(e.target.value)}
                placeholder={t.settings.customFontPlaceholder}
                className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-black/20 border border-white/15 rounded-xl outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={!sanitizeFontFamilyName(customFontDraft)}
                className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold accent-btn disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                {t.settings.applyFont}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] mr-1" style={{ color: 'var(--fg-muted)' }}>
                {t.settings.tryLabel}
              </span>
              {CUSTOM_FONT_SUGGESTIONS.map((name) => {
                const isActive =
                  settings.fontPairing === 'custom' &&
                  settings.customFontFamily.toLowerCase() === name.toLowerCase();
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => applyCustomFont(name)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                    style={
                      isActive
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                        : { background: 'rgba(148,163,184,0.14)', color: 'var(--fg-secondary)' }
                    }
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="text-xs pt-1" style={{ color: 'var(--fg-muted)' }}>
          {t.settings.autoSaveNote(
            settings.accentFromCover
              ? `${t.settings.songCover} ${resolvedColors.accentColor.toUpperCase()}`
              : settings.accentColor.toUpperCase(),
            settings.backgroundBlur,
            DEFAULT_THEME_SETTINGS.backgroundBlur
          )}
        </div>
      </section>

      {/* Audio Cache & Text Backup */}
      <section className="glass-panel p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <HardDrive className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-lg font-semibold">{t.settings.cacheTitle}</h2>
            </div>
            <p className="text-xs max-w-xl" style={{ color: 'var(--fg-muted)' }}>
              {t.settings.cacheDesc}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-sm font-semibold tabular-nums">
                {formatBytes(cacheStats.bytes)}
              </div>
              <div className="text-xs tabular-nums" style={{ color: 'var(--fg-muted)' }}>
                {t.common.songs(cacheStats.count)}
              </div>
            </div>
            <button
              type="button"
              disabled={cacheStats.count === 0}
              onClick={onClearCache}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium glass-panel-subtle text-red-400 hover:bg-red-500/15 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.settings.clearCache}
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-white/10 space-y-4">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold">{t.settings.backupTitle}</h3>
            <p className="text-xs max-w-2xl" style={{ color: 'var(--fg-muted)' }}>
              {t.settings.backupDesc}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Export Backup Column */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                  <span className="text-sm font-semibold">{t.settings.backupExportTitle}</span>
                  <span className="text-xs font-mono-num" style={{ color: 'var(--fg-muted)' }}>
                    {t.settings.charCount(backupText.length)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyBackup}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold accent-btn cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {copiedBackup ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedBackup ? t.settings.copied : t.settings.copyText}
                </button>
              </div>

              <textarea
                ref={backupExportTextareaRef}
                readOnly
                spellCheck={false}
                aria-label={t.settings.backupExportTitle}
                value={backupText}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full h-36 px-3.5 py-2.5 rounded-xl text-xs font-mono leading-relaxed bg-black/20 border border-white/15 outline-none focus:border-[var(--accent)] resize-none select-all"
                style={{ color: 'var(--fg-secondary)' }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                <span>
                  {t.settings.backupSummary(
                    backupSummary.songs,
                    backupSummary.playlists,
                    backupSummary.history,
                    backupSummary.lyrics,
                    backupSummary.presets ?? 0
                  )}
                </span>
                <span
                  style={{
                    color:
                      backupText.length <= WHATSAPP_SAFE_CHAR_LIMIT ? '#4ade80' : '#fbbf24',
                  }}
                >
                  {backupText.length <= WHATSAPP_SAFE_CHAR_LIMIT
                    ? t.settings.backupFitsWhatsApp
                    : t.settings.backupTooLongWhatsApp}
                </span>
              </div>
            </div>

            {/* Import Backup Column */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">{t.settings.backupImportTitle}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {backupImportDraft.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBackupImportDraft('');
                        setBackupImportError(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer"
                      style={{ color: 'var(--fg-secondary)' }}
                    >
                      {t.settings.clearText}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!backupImportDraft.trim() || importingBackup}
                    onClick={handleApplyBackupImport}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold accent-btn disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t.settings.backupImportBtn}
                  </button>
                </div>
              </div>

              <textarea
                spellCheck={false}
                aria-label={t.settings.backupImportTitle}
                value={backupImportDraft}
                onChange={(e) => {
                  setBackupImportDraft(e.target.value);
                  if (backupImportError) setBackupImportError(null);
                }}
                placeholder={t.settings.backupPastePlaceholder}
                className="w-full h-36 px-3.5 py-2.5 rounded-xl text-xs font-mono leading-relaxed bg-black/20 border border-white/15 outline-none focus:border-[var(--accent)] resize-none"
                style={{ color: 'var(--fg-primary)' }}
              />

              {backupImportError && (
                <div className="flex items-start gap-2 text-xs text-red-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{backupImportError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Reset to Defaults Confirmation Modal */}
      <AnimatePresence>
        {resetConfirmOpen && (
          <motion.div
            key="reset-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setResetConfirmOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              key="reset-confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-confirm-title"
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm glass-bar rounded-2xl p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(248, 113, 113, 0.14)', color: '#f87171' }}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </span>
                  <h3
                    id="reset-confirm-title"
                    className="font-display text-base font-semibold leading-tight"
                  >
                    {t.settings.resetConfirmTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  aria-label={t.common.cancel}
                  className="w-8 h-8 -mr-1 -mt-1 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer shrink-0"
                  style={{ color: 'var(--fg-secondary)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-secondary)' }}>
                {t.settings.resetConfirmDesc}
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: 'var(--fg-secondary)' }}
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetConfirmOpen(false);
                    onResetDefaults();
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-red-500 hover:bg-red-600 text-white transition-colors cursor-pointer"
                >
                  {t.settings.resetConfirmAction}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
