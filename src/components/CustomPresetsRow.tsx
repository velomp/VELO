import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { CustomThemePreset } from '../types/music';
import { MAX_CUSTOM_PRESETS } from '../lib/storage';
import { useI18n } from '../lib/i18n';

interface CustomPresetsRowProps {
  presets: CustomThemePreset[];
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: CustomThemePreset) => void;
  onMovePreset: (id: string, direction: 'left' | 'right') => void;
  onDeletePreset: (id: string) => void;
}

interface MenuAnchor {
  presetId: string;
  index: number;
  top: number;
  left: number;
}

export function CustomPresetsRow({
  presets,
  onSavePreset,
  onApplyPreset,
  onMovePreset,
  onDeletePreset,
}: CustomPresetsRowProps) {
  const { t } = useI18n();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const atLimit = presets.length >= MAX_CUSTOM_PRESETS;

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener('resize', updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [presets.length, updateScrollState]);

  useEffect(() => {
    if (!menuAnchor) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAnchor(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuAnchor(null);
    };
    const handleCloseOnScroll = () => setMenuAnchor(null);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleCloseOnScroll);
    const trackEl = trackRef.current;
    trackEl?.addEventListener('scroll', handleCloseOnScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleCloseOnScroll);
      trackEl?.removeEventListener('scroll', handleCloseOnScroll);
    };
  }, [menuAnchor]);

  useEffect(() => {
    if (!addModalOpen) return;
    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }, 30);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddModalOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [addModalOpen]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const firstTile = el.firstElementChild as HTMLElement | null;
    const step = firstTile ? firstTile.offsetWidth + 12 : Math.max(200, el.clientWidth * 0.4);
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const openMenu = (e: React.MouseEvent<HTMLButtonElement>, preset: CustomThemePreset, index: number) => {
    e.stopPropagation();
    if (menuAnchor?.presetId === preset.id) {
      setMenuAnchor(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 164;
    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth));
    const estimatedHeight = 132;
    const openUp = rect.bottom + estimatedHeight > window.innerHeight - 12;
    const top = openUp ? Math.max(12, rect.top - estimatedHeight + 16) : rect.bottom + 6;
    setMenuAnchor({ presetId: preset.id, index, top, left });
  };

  const handleOpenAddModal = () => {
    if (atLimit) return;
    setNameDraft(`Preset ${presets.length + 1}`);
    setAddModalOpen(true);
  };

  const handleSubmitNewPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (atLimit) return;
    const trimmed = nameDraft.trim() || `Preset ${presets.length + 1}`;
    onSavePreset(trimmed.slice(0, 32));
    setAddModalOpen(false);
    setNameDraft('');
  };

  return (
    <section className="space-y-3">
      {/* Header row with scroll arrows above the tiles */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="font-display text-lg font-semibold truncate">{t.settings.customPresets}</h2>
          <span className="text-xs font-mono-num shrink-0" style={{ color: 'var(--fg-muted)' }}>
            {presets.length}/{MAX_CUSTOM_PRESETS}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            disabled={!canScrollLeft}
            aria-label={t.settings.scrollLeft}
            title={t.settings.scrollLeft}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
            style={{ color: 'var(--fg-primary)' }}
          >
            <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            disabled={!canScrollRight}
            aria-label={t.settings.scrollRight}
            title={t.settings.scrollRight}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
            style={{ color: 'var(--fg-primary)' }}
          >
            <ChevronRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {/* Horizontal scrollable row: Add Preset tile scrolls together with presets; 5 tiles fit on desktop */}
      <div
        ref={trackRef}
        onScroll={updateScrollState}
        className="flex items-stretch gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Add Preset tile (always leftmost item in track) */}
        <button
          type="button"
          onClick={handleOpenAddModal}
          disabled={atLimit}
          className="shrink-0 w-[calc((100%-12px)/2)] sm:w-[calc((100%-24px)/3)] lg:w-[calc((100%-48px)/5)] min-h-[108px] p-4 glass-panel-subtle hover:bg-white/10 disabled:opacity-50 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-all cursor-pointer flex flex-col items-start justify-between gap-2 text-left"
          style={{
            borderStyle: 'dashed',
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: 'rgba(var(--accent-rgb), 0.16)',
                color: 'var(--accent)',
              }}
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
            </span>
            <span className="text-sm font-semibold truncate">
              {atLimit ? t.settings.presetLimitReached : t.settings.addPreset}
            </span>
          </div>
          <p className="text-xs leading-snug" style={{ color: 'var(--fg-muted)' }}>
            {atLimit ? `${presets.length}/${MAX_CUSTOM_PRESETS}` : t.settings.presetHint}
          </p>
        </button>

        {/* User-saved custom presets */}
        {presets.map((preset, index) => {
          const s = preset.settings;
          const swatchBg = s.accentFromCover
            ? 'conic-gradient(from 135deg, #7c50ff, #508bff, #caffe9, #faff6e, #fbcaff, #7c50ff)'
            : s.accentColor || '#7c50ff';
          const modeLabel = s.glassMode === 'light' ? t.settings.presetLight : t.settings.presetDark;
          const shapeLabel =
            s.cornerStyle === 'squircle' ? t.settings.squircle : t.settings.round;
          const summary = `${modeLabel} · ${s.glassOpacity}% · ${shapeLabel}`;
          const menuOpen = menuAnchor?.presetId === preset.id;

          return (
            <div
              key={preset.id}
              onClick={() => onApplyPreset(preset)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onApplyPreset(preset);
                }
              }}
              className="relative shrink-0 w-[calc((100%-12px)/2)] sm:w-[calc((100%-24px)/3)] lg:w-[calc((100%-48px)/5)] min-h-[108px] p-4 glass-panel-subtle hover:bg-white/10 transition-all cursor-pointer flex flex-col justify-between gap-3 text-left"
              style={
                menuOpen
                  ? { boxShadow: '0 0 0 1.5px var(--accent)' }
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-2 min-w-0 pt-0.5">
                  <span
                    className="color-swatch w-4 h-4 rounded-full shrink-0 border border-white/15"
                    style={{ background: swatchBg }}
                  />
                  <span className="text-sm font-semibold truncate">{preset.name}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => openMenu(e, preset, index)}
                  aria-label={t.settings.presetOptions}
                  title={t.settings.presetOptions}
                  aria-expanded={menuOpen}
                  className="w-7 h-7 -mr-1.5 -mt-1 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer shrink-0"
                  style={{ color: menuOpen ? 'var(--accent)' : 'var(--fg-secondary)' }}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1 min-w-0">
                <p className="text-xs truncate" style={{ color: 'var(--fg-muted)' }}>
                  {summary}
                </p>
                {s.glassPanelCustomColor && (
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                      style={{ backgroundColor: s.glassPanelColor || '#0e0e0f' }}
                    />
                    <span className="font-mono-num truncate">
                      {(s.glassPanelColor || '#0e0e0f').toUpperCase()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Fixed-position three-dots menu so it is never clipped by the horizontal scroll track */}
      <AnimatePresence>
        {menuAnchor && (
          <motion.div
            ref={menuRef}
            key={`preset-menu-${menuAnchor.presetId}`}
            initial={{ opacity: 0, scale: 0.94, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'fixed',
              top: menuAnchor.top,
              left: menuAnchor.left,
              width: 164,
              zIndex: 60,
            }}
            className="glass-bar rounded-xl p-1.5 shadow-2xl space-y-0.5"
          >
            {menuAnchor.index > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMovePreset(menuAnchor.presetId, 'left');
                  setMenuAnchor(null);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium hover:bg-neutral-500/25 transition-colors cursor-pointer text-left"
                style={{ color: 'var(--fg-primary)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                {t.settings.moveLeft}
              </button>
            )}
            {menuAnchor.index < presets.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMovePreset(menuAnchor.presetId, 'right');
                  setMenuAnchor(null);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium hover:bg-neutral-500/25 transition-colors cursor-pointer text-left"
                style={{ color: 'var(--fg-primary)' }}
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                {t.settings.moveRight}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeletePreset(menuAnchor.presetId);
                setMenuAnchor(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer text-left"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              {t.common.delete}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightweight Add Preset Modal */}
      <AnimatePresence>
        {addModalOpen && (
          <motion.div
            key="add-preset-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setAddModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.form
              key="add-preset-dialog"
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmitNewPreset}
              className="w-full max-w-sm glass-bar rounded-2xl p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold">
                  {t.settings.presetModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  aria-label={t.common.cancel}
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-transparent hover:bg-neutral-500/25 transition-colors cursor-pointer"
                  style={{ color: 'var(--fg-secondary)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <input
                ref={nameInputRef}
                type="text"
                maxLength={32}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder={t.settings.presetNamePlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-black/15 dark:bg-black/25 border border-white/15 outline-none focus:border-[var(--accent)]"
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium glass-panel-subtle hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: 'var(--fg-secondary)' }}
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold accent-btn cursor-pointer"
                >
                  {t.settings.savePreset}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
