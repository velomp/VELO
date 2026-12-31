import { useEffect, useRef } from 'react';
import type { VisualizerColorMode, VisualizerStyle } from '../types/music';
import { audioEngine } from '../lib/audioEngine';
import { hexToRgb } from '../lib/theme';

interface VisualizerCanvasProps {
  isPlaying: boolean;
  isSynthetic: boolean;
  currentTime: number;
  style: VisualizerStyle;
  colorMode: VisualizerColorMode;
  accentColor: string;
  coverColor?: string | null;
  coverSecondaryColor?: string | null;
  sensitivity: number;
  mirror: boolean;
  compact?: boolean;
  minimal?: boolean;
  disableAmbientWash?: boolean;
  orbInnerRadiusRatio?: number;
  coverArt?: string;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  hueShift: number;
}

export function VisualizerCanvas({
  isPlaying,
  isSynthetic,
  currentTime,
  style,
  colorMode,
  accentColor,
  coverColor,
  coverSecondaryColor,
  sensitivity,
  mirror,
  compact = false,
  minimal = false,
  disableAmbientWash = false,
  orbInnerRadiusRatio,
  className = 'w-full h-full',
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    isPlaying,
    isSynthetic,
    currentTime,
    style,
    colorMode,
    accentColor,
    coverColor,
    coverSecondaryColor,
    sensitivity,
    mirror,
    compact,
    minimal,
    disableAmbientWash,
    orbInnerRadiusRatio,
  });

  stateRef.current = {
    isPlaying,
    isSynthetic,
    currentTime,
    style,
    colorMode,
    accentColor,
    coverColor,
    coverSecondaryColor,
    sensitivity,
    mirror,
    compact,
    minimal,
    disableAmbientWash,
    orbInnerRadiusRatio,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const peaks = new Float32Array(96);
    const particles: Particle[] = [];
    for (let i = 0; i < (compact ? 26 : 72); i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.0022,
        vy: (Math.random() - 0.5) * 0.0022,
        r: compact ? 1.5 + Math.random() * 2.2 : 2 + Math.random() * 5,
        alpha: 0.25 + Math.random() * 0.65,
        hueShift: Math.random(),
      });
    }

    let phase = 0;
    let rafId = 0;
    let lastTimestamp = performance.now();

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(w * dpr);
      const nextH = Math.round(h * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const getPalette = (s: typeof stateRef.current) => {
      if (s.colorMode === 'mono') {
        return {
          c1: { r: 241, g: 245, b: 249 },
          c2: { r: 148, g: 163, b: 184 },
        };
      }
      if (s.colorMode === 'cover') {
        if (s.coverColor) {
          const c1 = hexToRgb(s.coverColor);
          const c2 = s.coverSecondaryColor
            ? hexToRgb(s.coverSecondaryColor)
            : {
                r: Math.min(255, Math.round(c1.r * 0.72 + 70)),
                g: Math.min(255, Math.round(c1.g * 0.72 + 70)),
                b: Math.min(255, Math.round(c1.b * 0.72 + 70)),
              };
          return { c1, c2 };
        }
        // Soft neutral silver while cover palette loads (never fall back to button color)
        return {
          c1: { r: 226, g: 232, b: 240 },
          c2: { r: 148, g: 163, b: 184 },
        };
      }
      const c1 = hexToRgb(s.accentColor);
      return {
        c1,
        c2: c1,
      };
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(w * dpr);
        const targetH = Math.round(h * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const s = stateRef.current;
        const frame = audioEngine.sample(
          s.isPlaying,
          s.isSynthetic,
          s.currentTime,
          s.sensitivity,
          dt
        );
        phase += (s.isPlaying ? 1.5 + frame.energy * 2.4 : 0.3) * dt;

        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
        const { c1, c2 } = getPalette(s);
        const isSpectrum = s.colorMode === 'spectrum';

        const colorAt = (t: number, alpha = 1) => {
          if (isSpectrum) {
            const hue = (phase * 36 + t * 280) % 360;
            return `hsla(${hue}, 82%, 64%, ${alpha})`;
          }
          const r = Math.round(c1.r + (c2.r - c1.r) * t);
          const g = Math.round(c1.g + (c2.g - c1.g) * t);
          const b = Math.round(c1.b + (c2.b - c1.b) * t);
          return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        };

        if (s.style === 'bars') {
          const barCount = s.compact
            ? 24
            : s.minimal
              ? s.mirror
                ? Math.min(72, Math.max(24, Math.floor(w / 22)))
                : Math.min(36, Math.max(20, Math.floor(w / 18)))
              : Math.min(72, Math.max(36, Math.floor(w / 14)));
          const gap = s.compact ? 2 : s.minimal ? 6 : 5;
          const totalGap = gap * (barCount - 1);
          const barW = Math.max(2, (w - totalGap) / barCount);
          const usableBins = Math.min(frame.frequency.length - 8, 96);
          const peakDrop = 0.72 * dt;

          // Single shared gradient across canvas width for crisp 60-120fps performance
          const sharedGrad = ctx.createLinearGradient(0, 0, w, 0);
          sharedGrad.addColorStop(0, colorAt(0, s.minimal ? 0.78 : 0.92));
          sharedGrad.addColorStop(0.5, colorAt(0.55, s.minimal ? 0.86 : 0.96));
          sharedGrad.addColorStop(1, colorAt(1, s.minimal ? 0.78 : 0.92));

          const maxH = s.mirror ? h * 0.44 : s.minimal ? h * 0.92 : h * 0.88;
          ctx.fillStyle = sharedGrad;
          ctx.beginPath();
          for (let i = 0; i < barCount; i++) {
            const norm = i / Math.max(1, barCount - 1);
            const mirrorIdx = s.mirror ? Math.abs(norm - 0.5) * 2 : norm;
            const bin = Math.min(usableBins - 1, Math.floor(Math.pow(mirrorIdx, 1.15) * usableBins));
            const raw = frame.frequency[bin] / 255;
            const val = Math.min(1, raw * s.sensitivity * 0.9);
            peaks[i] = Math.max(val, peaks[i] - peakDrop);

            const barH = Math.max(s.compact ? 2 : s.minimal ? 3 : 4, val * maxH);
            const x = i * (barW + gap);
            const radius = Math.min(barW / 2, s.minimal ? 4 : 6);

            if (s.mirror) {
              ctx.roundRect(x, h / 2 - barH, barW, barH * 2, radius);
            } else {
              ctx.roundRect(x, h - barH, barW, barH, [radius, radius, 1, 1]);
            }
          }
          ctx.fill();

          if (!s.compact && !s.minimal) {
            ctx.fillStyle = colorAt(0.2, 0.82);
            ctx.beginPath();
            for (let i = 0; i < barCount; i++) {
              const x = i * (barW + gap);
              const py = s.mirror
                ? h / 2 - peaks[i] * maxH - 6
                : Math.max(2, h - peaks[i] * maxH - 6);
              ctx.roundRect(x, py, barW, 3, 2);
            }
            ctx.fill();
          }
        } else if (s.style === 'orb') {
          const cx = w / 2;
          const cy = h / 2;
          const minDim = Math.min(w, h);
          const hasCustomRadius = typeof s.orbInnerRadiusRatio === 'number' && s.orbInnerRadiusRatio > 0;
          const baseRadius = minDim * (hasCustomRadius ? s.orbInnerRadiusRatio! : 0.24);
          const dynamicRadius = baseRadius;
          const glowRadius = hasCustomRadius ? minDim * 0.5 : dynamicRadius * 2.05;
          const spokeOffset = hasCustomRadius ? 5 : 6;
          const maxSpokeLen = hasCustomRadius
            ? Math.max(8, minDim * 0.49 - dynamicRadius - spokeOffset)
            : baseRadius * (s.compact ? 0.65 : 0.88);
          const spokes = s.compact ? 42 : 96;

          // Ambient ring glow
          const glow = ctx.createRadialGradient(
            cx,
            cy,
            dynamicRadius * (hasCustomRadius ? 0.82 : 0.65),
            cx,
            cy,
            glowRadius
          );
          glow.addColorStop(0, colorAt(0.2, 0.26 + frame.bass * 0.22));
          glow.addColorStop(0.6, colorAt(0.8, 0.08));
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
          ctx.fill();

          // Smooth inner ring
          ctx.strokeStyle = colorAt(0.3, hasCustomRadius ? 0.62 : 0.55);
          ctx.lineWidth = s.compact ? 1.5 : 2;
          ctx.beginPath();
          ctx.arc(cx, cy, dynamicRadius, 0, Math.PI * 2);
          ctx.stroke();

          // Harmonic radial bars
          for (let i = 0; i < spokes; i++) {
            const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2 + phase * 0.2;
            const bin = Math.floor((i / spokes) * 72);
            const sym = bin > 36 ? 72 - bin : bin;
            const mag = Math.min(1, (frame.frequency[sym] / 255) * s.sensitivity);
            const len = mag * maxSpokeLen;
            const x1 = cx + Math.cos(angle) * (dynamicRadius + 4);
            const y1 = cy + Math.sin(angle) * (dynamicRadius + 4);
            const x2 = cx + Math.cos(angle) * (dynamicRadius + spokeOffset + len);
            const y2 = cy + Math.sin(angle) * (dynamicRadius + spokeOffset + len);

            ctx.strokeStyle = colorAt(i / spokes, 0.55 + mag * 0.45);
            ctx.lineWidth = s.compact ? 1.6 : 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
        } else if (s.style === 'wave') {
          const layers = s.compact ? 2 : 4;
          for (let l = 0; l < layers; l++) {
            const t = l / Math.max(1, layers - 1);
            const amp = (s.compact ? h * 0.26 : h * 0.22) * (0.45 + frame.energy * 0.85) * (1 - l * 0.14);
            const steps = s.compact ? 32 : 80;
            const pts: Array<[number, number]> = [];
            for (let i = 0; i <= steps; i++) {
              const x = (i / steps) * w;
              const norm = i / steps;
              const bin = Math.min(90, Math.floor(norm * 64) + l * 6);
              const f = (frame.frequency[bin] / 255) * s.sensitivity;
              const wave =
                Math.sin(norm * Math.PI * (3 + l) + phase * (1.2 + l * 0.25)) *
                amp *
                (0.4 + f * 0.85);
              const envelope = Math.sin(norm * Math.PI);
              const y = h * (s.compact ? 0.55 : 0.52 + l * 0.05) + wave * envelope;
              pts.push([x, y]);
            }

            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let i = 0; i < pts.length; i++) {
              ctx.lineTo(pts[i][0], pts[i][1]);
            }
            ctx.lineTo(w, h);
            ctx.closePath();

            const fillGrad = ctx.createLinearGradient(0, h * 0.25, 0, h);
            fillGrad.addColorStop(0, colorAt(t, s.compact ? 0.30 : 0.24 - l * 0.04));
            fillGrad.addColorStop(0.85, colorAt(1 - t, 0.02));
            fillGrad.addColorStop(1, colorAt(1 - t, 0));
            ctx.fillStyle = fillGrad;
            ctx.fill();

            ctx.beginPath();
            for (let i = 0; i < pts.length; i++) {
              if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
              else ctx.lineTo(pts[i][0], pts[i][1]);
            }
            ctx.strokeStyle = colorAt(t, 0.72 - l * 0.12);
            ctx.lineWidth = s.compact ? 1.5 : 2;
            ctx.stroke();
          }
        } else if (s.style === 'particles') {
          const speedBoost = 1 + frame.energy * 1.4;
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.x += p.vx * (s.isPlaying ? speedBoost : 0.25);
            p.y += p.vy * (s.isPlaying ? speedBoost : 0.25);
            if (p.x < -0.05) p.x = 1.05;
            if (p.x > 1.05) p.x = -0.05;
            if (p.y < -0.05) p.y = 1.05;
            if (p.y > 1.05) p.y = -0.05;

            const px = p.x * w;
            const py = p.y * h;
            const pr = p.r * (1 + frame.energy * 1.45);

            const rad = ctx.createRadialGradient(px, py, 0, px, py, pr * 3);
            rad.addColorStop(0, colorAt(p.hueShift, Math.min(0.95, p.alpha * (0.65 + frame.energy * 0.55))));
            rad.addColorStop(1, colorAt(p.hueShift, 0));
            ctx.fillStyle = rad;
            ctx.beginPath();
            ctx.arc(px, py, pr * 3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Connect nearby particles softly on full visualizer
          if (!s.compact) {
            ctx.lineWidth = 1;
            for (let i = 0; i < particles.length; i++) {
              for (let j = i + 1; j < particles.length; j++) {
                const dx = (particles[i].x - particles[j].x) * w;
                const dy = (particles[i].y - particles[j].y) * h;
                const dist = Math.hypot(dx, dy);
                if (dist < 115) {
                  ctx.strokeStyle = colorAt(
                    (particles[i].hueShift + particles[j].hueShift) / 2,
                    (1 - dist / 115) * (0.12 + frame.mid * 0.25)
                  );
                  ctx.beginPath();
                  ctx.moveTo(particles[i].x * w, particles[i].y * h);
                  ctx.lineTo(particles[j].x * w, particles[j].y * h);
                  ctx.stroke();
                }
              }
            }
          }
        } else if (s.style === 'oscilloscope') {
          const td = frame.timeDomain;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';

          ctx.beginPath();
          for (let i = 0; i < td.length; i++) {
            const x = (i / (td.length - 1)) * w;
            const v = ((td[i] - 128) / 128) * s.sensitivity;
            const y = h / 2 + v * h * (s.compact ? 0.42 : 0.36);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          if (!s.compact) {
            ctx.lineWidth = 8;
            ctx.strokeStyle = colorAt(0.25, 0.22);
            ctx.stroke();
          }
          ctx.lineWidth = s.compact ? 1.8 : 2.6;
          ctx.strokeStyle = colorAt(0.25, 0.96);
          ctx.stroke();

          if (!s.compact && s.mirror) {
            ctx.beginPath();
            for (let i = 0; i < td.length; i++) {
              const x = (i / (td.length - 1)) * w;
              const v = ((td[i] - 128) / 128) * s.sensitivity;
              const y = h / 2 - v * h * 0.28;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = colorAt(0.85, 0.46);
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [compact]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-label="Audio reactive visualizer"
    />
  );
}
