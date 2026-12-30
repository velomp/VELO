import { useEffect, useRef } from 'react';
import { Play, Pause } from 'lucide-react';
import type { DailyMix, DailyMixPalette } from '../lib/mixes';
import { VeloLogo } from './VeloLogo';
import { useI18n } from '../lib/i18n';

interface MixArtworkProps {
  artworkUrl?: string;
  palette: DailyMixPalette;
  index: number;
  className?: string;
  size?: 'card' | 'hero';
}

function drawProceduralPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cols: number,
  palette: DailyMixPalette,
  seed: number
) {
  const cell = w / cols;
  const maxR = cell * 0.42;
  ctx.fillStyle = palette.dotColor;
  for (let row = 0; row < cols; row++) {
    for (let col = 0; col < cols; col++) {
      const nx = col / (cols - 1) - 0.5;
      const ny = row / (cols - 1) - 0.48;
      const dist = Math.hypot(nx, ny);
      const wave =
        Math.sin(nx * 5.2 + seed * 1.7) * Math.cos(ny * 4.8 - seed * 1.3) * 0.5 + 0.5;
      const ring = Math.cos(dist * 9 - seed * 0.9) * 0.5 + 0.5;
      const lum = Math.max(0, Math.min(1, wave * 0.58 + ring * 0.42 - dist * 0.48));
      const r = maxR * (0.14 + lum * 0.82);
      if (r < 0.6) continue;
      ctx.globalAlpha = 0.16 + lum * 0.72;
      ctx.beginPath();
      ctx.arc((col + 0.5) * cell, (row + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function renderHalftoneFromImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  cols: number,
  palette: DailyMixPalette
) {
  const off = document.createElement('canvas');
  off.width = cols;
  off.height = cols;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) return false;

  // Cover-crop image into square sampling canvas
  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  if (!side) return false;
  const sx = ((img.naturalWidth || img.width) - side) / 2;
  const sy = ((img.naturalHeight || img.height) - side) / 2;
  octx.drawImage(img, sx, sy, side, side, 0, 0, cols, cols);

  let pixels: Uint8ClampedArray;
  try {
    pixels = octx.getImageData(0, 0, cols, cols).data;
  } catch {
    return false;
  }

  // Paint rich moody background gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, palette.bgFrom);
  grad.addColorStop(1, palette.bgTo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle corner tint glow
  const glow = ctx.createRadialGradient(w * 0.25, h * 0.15, w * 0.05, w * 0.5, h * 0.5, w * 0.85);
  glow.addColorStop(0, `${palette.accentHex}38`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const cell = w / cols;
  const maxR = cell * 0.43;

  // Parse palette dot tint for blended color fidelity
  const pr = parseInt(palette.dotColor.slice(1, 3), 16) || 220;
  const pg = parseInt(palette.dotColor.slice(3, 5), 16) || 220;
  const pb = parseInt(palette.dotColor.slice(5, 7), 16) || 235;

  for (let row = 0; row < cols; row++) {
    for (let col = 0; col < cols; col++) {
      const i = (row * cols + col) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      // Perceptual luminance with gentle contrast lift so halftone shapes pop crisply
      const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const lum = Math.max(0.08, Math.min(1, Math.pow(rawLum, 0.85) * 1.08));

      // Blend cover RGB with the mix's signature tint so each card feels cohesive
      const dr = Math.round(r * 0.34 + pr * 0.66);
      const dg = Math.round(g * 0.34 + pg * 0.66);
      const db = Math.round(b * 0.34 + pb * 0.66);

      const radius = maxR * (0.14 + lum * 0.82);
      ctx.fillStyle = `rgba(${dr},${dg},${db},${(0.24 + lum * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc((col + 0.5) * cell, (row + 0.5) * cell, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return true;
}

export function MixArtwork({
  artworkUrl,
  palette,
  index,
  className = 'w-full aspect-square',
  size = 'card',
}: MixArtworkProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sizePx = 360;
    const cols = 30;
    canvas.width = sizePx;
    canvas.height = sizePx;

    // Immediate base gradient + procedural dot-matrix so there is zero flash
    const grad = ctx.createLinearGradient(0, 0, sizePx, sizePx);
    grad.addColorStop(0, palette.bgFrom);
    grad.addColorStop(1, palette.bgTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sizePx, sizePx);
    drawProceduralPattern(ctx, sizePx, sizePx, cols, palette, index * 1.9);

    if (!artworkUrl) return;

    let cancelled = false;
    const loadCandidate = (src: string, allowProxyFallback: boolean) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const ok = renderHalftoneFromImage(ctx, img, sizePx, sizePx, cols, palette);
        if (!ok && allowProxyFallback && /^https?:\/\//i.test(artworkUrl)) {
          loadCandidate(`/api/image-proxy?url=${encodeURIComponent(artworkUrl)}`, false);
        }
      };
      img.onerror = () => {
        if (cancelled) return;
        if (allowProxyFallback && /^https?:\/\//i.test(artworkUrl)) {
          loadCandidate(`/api/image-proxy?url=${encodeURIComponent(artworkUrl)}`, false);
        }
      };
      img.src = src;
    };

    const isSameOrigin = artworkUrl.startsWith('/') || artworkUrl.startsWith('data:');
    loadCandidate(artworkUrl, !isSameOrigin);

    return () => {
      cancelled = true;
    };
  }, [artworkUrl, palette, index]);

  const isHero = size === 'hero';

  return (
    <div
      className={`relative overflow-hidden select-none rounded-2xl ${className}`}
      style={{
        background: `linear-gradient(145deg, ${palette.bgFrom}, ${palette.bgTo})`,
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Subtle bottom scrim so bold MIX label stays ultra-legible */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5"
        style={{
          background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Top-left monochrome Velo logo mark */}
      <div className={`pointer-events-none absolute ${isHero ? 'top-3 left-3' : 'top-3 left-3'}`}>
        <VeloLogo
          className={isHero ? 'w-5 h-5 drop-shadow' : 'w-6 h-6 drop-shadow'}
          monoColor="#f4f4f6"
        />
      </div>

      {/* Bottom MIX N typography */}
      <div
        className={`pointer-events-none absolute inset-x-3 bottom-2.5 flex items-baseline justify-between leading-none font-display font-bold tracking-tight text-white drop-shadow ${
          isHero ? 'text-2xl' : 'text-[28px] xl:text-[30px]'
        }`}
      >
        <span>MIX</span>
        <span className="tabular-nums">{index}</span>
      </div>
    </div>
  );
}

interface MixCardProps {
  mix: DailyMix;
  isCurrentMixPlaying: boolean;
  onOpen: () => void;
  onPlay: () => void;
}

export function MixCard({ mix, isCurrentMixPlaying, onOpen, onPlay }: MixCardProps) {
  const { t } = useI18n();
  const displayName = t.discover.mixName(mix.index);
  const displaySubtitle =
    mix.subtitle === 'Mixed selection' ? t.discover.mixedSelection : mix.subtitle;

  return (
    <div className="group flex flex-col gap-2.5 min-w-0">
      <div className="relative">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-left rounded-2xl overflow-hidden cursor-pointer transition-transform duration-200 group-hover:scale-[1.015] shadow-lg"
          aria-label={t.discover.openMix(displayName)}
        >
          <MixArtwork
            artworkUrl={mix.leadArtwork}
            palette={mix.palette}
            index={mix.index}
          />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center accent-btn shadow-xl cursor-pointer transition-all duration-200 ${
            isCurrentMixPlaying
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
          aria-label={
            isCurrentMixPlaying
              ? t.discover.pauseMix(displayName)
              : t.discover.playMix(displayName)
          }
          title={
            isCurrentMixPlaying
              ? t.discover.pauseMix(displayName)
              : t.discover.playMix(displayName)
          }
        >
          {isCurrentMixPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <button type="button" onClick={onOpen} className="min-w-0 text-left cursor-pointer px-0.5">
        <div className="text-sm font-semibold truncate">{displayName}</div>
        <div className="text-xs truncate mt-0.5" style={{ color: 'var(--fg-muted)' }}>
          {displaySubtitle}
        </div>
      </button>
    </div>
  );
}
