import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ThemeSettings } from '../types/music';
import { GENERATED_WALLPAPERS } from '../lib/theme';
import { audioEngine } from '../lib/audioEngine';

interface AmbientBackdropProps {
  settings: ThemeSettings;
  currentCover?: string;
  customBgUrl?: string | null;
  coverAverageColor?: string | null;
  isPlaying?: boolean;
  isSynthetic?: boolean;
  currentTimeRef?: RefObject<number>;
  uiShakeRef?: RefObject<HTMLDivElement | null>;
}

export function AmbientBackdrop({
  settings,
  currentCover,
  customBgUrl,
  coverAverageColor,
  isPlaying = true,
  isSynthetic = false,
  currentTimeRef,
  uiShakeRef,
}: AmbientBackdropProps) {
  const wallpaper =
    GENERATED_WALLPAPERS.find((w) => w.id === settings.wallpaperId) ||
    GENERATED_WALLPAPERS[0];

  let imageUrl: string | null = null;
  if (settings.backgroundMode === 'cover') {
    imageUrl = currentCover || null;
  } else if (settings.backgroundMode === 'wallpaper') {
    imageUrl = wallpaper.url;
  } else if (settings.backgroundMode === 'custom') {
    imageUrl = customBgUrl || wallpaper.url;
  }

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const reactionLayerRef = useRef<HTMLDivElement | null>(null);
  const lightLayerRef = useRef<HTMLDivElement | null>(null);

  const reactionEnabled = Boolean(settings.bgReactionEnabled);
  const shakeAmount = Math.min(100, Math.max(0, settings.bgReactionShake ?? 50));
  const lightAmount = Math.min(100, Math.max(0, settings.bgReactionLight ?? 50));
  const triggerSensitivity = Math.min(100, Math.max(0, settings.bgReactionSensitivity ?? 50));
  const shakeUI = Boolean(settings.bgReactionShakeUI);
  const vizSensitivity = settings.visualizerSensitivity ?? 1.25;

  useEffect(() => {
    const bgEl = reactionLayerRef.current;
    const lightEl = lightLayerRef.current;
    const uiEl = uiShakeRef?.current ?? null;

    const resetStyles = () => {
      if (bgEl) bgEl.style.transform = '';
      if (lightEl) lightEl.style.opacity = '0';
      if (uiEl) uiEl.style.transform = '';
    };

    if (!reactionEnabled || !isPlaying || (shakeAmount <= 0 && lightAmount <= 0)) {
      resetStyles();
      return resetStyles;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let lastHitMs = 0;
    let avgSubBass = 0;
    let hitImpulse = 0;
    let phase = 0;

    // Sensitivity only moves the trigger threshold, never the shake/light amplitude.
    // Higher slider = lower threshold (triggers more often); lower = only massive bass drops.
    const sensNorm = triggerSensitivity / 100;
    const minSubBass = 0.84 - sensNorm * 0.42; // 0%: 0.84, 50%: 0.63, 100%: 0.42
    const ratioNeeded = 1.48 - sensNorm * 0.4; // 0%: 1.48x avg, 50%: 1.28x avg, 100%: 1.08x avg
    const sustainLevel = Math.min(0.95, minSubBass + 0.14);

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      phase += dt;

      const tSec = currentTimeRef?.current ?? 0;
      const frame = audioEngine.peekOrSample(isPlaying, isSynthetic, tSec, vizSensitivity, dt);

      // Measure raw sub-bass kick bins (0..5) directly without visualizerSensitivity amplification
      let subSum = 0;
      const binCount = Math.min(6, frame.frequency.length);
      for (let i = 0; i < binCount; i++) subSum += frame.frequency[i];
      const subBass = binCount > 0 ? subSum / (binCount * 255) : 0;

      // Track rolling sub-bass baseline slowly so quiet intros stay still and drops stand out
      const avgAlpha = 1 - Math.exp(-1.15 * dt);
      avgSubBass = avgSubBass === 0 ? subBass : avgSubBass + (subBass - avgSubBass) * avgAlpha;

      const isStrongHit =
        subBass >= minSubBass &&
        subBass >= avgSubBass * ratioNeeded &&
        ts - lastHitMs > 130;
      const isSustainedHeavyBass = subBass >= sustainLevel;

      if (isStrongHit) {
        lastHitMs = ts;
        hitImpulse = 1;
      } else if (isSustainedHeavyBass) {
        hitImpulse = Math.max(hitImpulse, 0.82);
      } else {
        // Fast crisp decay back to dead-still zero between bass hits
        hitImpulse *= Math.exp(-14 * dt);
        if (hitImpulse < 0.025) hitImpulse = 0;
      }

      const shakeNorm = shakeAmount / 100;
      const lightNorm = lightAmount / 100;

      if (bgEl) {
        if (shakeNorm > 0 && hitImpulse > 0) {
          const maxPx = 15 * shakeNorm;
          const x =
            (Math.sin(phase * 52.3) * 0.6 + Math.sin(phase * 97.1) * 0.4) *
            hitImpulse *
            maxPx;
          const y =
            (Math.cos(phase * 58.7) * 0.6 + Math.sin(phase * 84.3) * 0.4) *
            hitImpulse *
            maxPx;
          const scale = 1 + hitImpulse * 0.036 * shakeNorm;
          bgEl.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        } else if (bgEl.style.transform) {
          bgEl.style.transform = '';
        }
      }

      if (lightEl) {
        if (lightNorm > 0 && hitImpulse > 0) {
          lightEl.style.opacity = Math.min(0.88, hitImpulse * lightNorm * 0.85).toFixed(3);
        } else if (lightEl.style.opacity !== '0') {
          lightEl.style.opacity = '0';
        }
      }

      if (uiEl) {
        if (shakeUI && shakeNorm > 0 && hitImpulse > 0.04) {
          const maxUiPx = 8.5 * shakeNorm;
          const ux =
            (Math.sin(phase * 46.7 + 1.1) * 0.65 + Math.cos(phase * 91.3) * 0.35) *
            hitImpulse *
            maxUiPx;
          const uy =
            (Math.cos(phase * 53.9 + 0.7) * 0.65 + Math.sin(phase * 79.1) * 0.35) *
            hitImpulse *
            maxUiPx;
          uiEl.style.transform = `translate3d(${ux.toFixed(2)}px, ${uy.toFixed(2)}px, 0)`;
        } else if (uiEl.style.transform) {
          uiEl.style.transform = '';
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resetStyles();
    };
  }, [reactionEnabled, isPlaying, isSynthetic, shakeAmount, lightAmount, triggerSensitivity, shakeUI, vizSensitivity, currentTimeRef, uiShakeRef]);

  const isDark = settings.glassMode === 'dark';
  const dimAlpha = Math.min(0.88, Math.max(0, settings.backgroundDim / 100));
  const useWarp = settings.backgroundMode === 'cover' && settings.ambientCoverWarp && imageUrl && !imgFailed;
  const effectiveBlur = Math.max(useWarp ? 42 : 0, settings.backgroundBlur);

  const resolvedSolidBg =
    settings.solidBackgroundFromCover && coverAverageColor
      ? coverAverageColor
      : settings.solidBackgroundColor || '#000000';
  const resolvedGradientStart =
    settings.gradientStartFromCover && coverAverageColor
      ? coverAverageColor
      : settings.gradientStart;
  const resolvedGradientEnd =
    settings.gradientEndFromCover && coverAverageColor
      ? coverAverageColor
      : settings.gradientEnd;

  const glowTint =
    (settings.accentFromCover && coverAverageColor ? coverAverageColor : settings.accentColor) ||
    '#7c50ff';

  const lightOverlay = reactionEnabled ? (
    <div
      ref={lightLayerRef}
      className="absolute inset-0 pointer-events-none"
      style={{
        opacity: 0,
        mixBlendMode: isDark ? 'screen' : 'soft-light',
        background: `radial-gradient(circle at 50% 45%, rgba(255, 255, 255, ${
          isDark ? '0.42' : '0.58'
        }) 0%, ${glowTint}4d 42%, transparent 80%)`,
        willChange: 'opacity',
      }}
    />
  ) : null;

  if (settings.backgroundMode === 'solid') {
    return (
      <div
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none transition-colors duration-300"
        style={{ backgroundColor: resolvedSolidBg }}
        aria-hidden="true"
      >
        {reactionEnabled && (
          <>
            <div
              ref={reactionLayerRef}
              className="absolute -inset-6 will-change-transform"
              style={{ backgroundColor: resolvedSolidBg }}
            />
            {lightOverlay}
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
      style={{
        backgroundColor: isDark ? '#050505' : '#f1f1f2',
      }}
      aria-hidden="true"
    >
      <div
        ref={reactionLayerRef}
        className={`absolute will-change-transform ${reactionEnabled ? '-inset-6' : 'inset-0'}`}
      >
        {settings.backgroundMode === 'gradient' ? (
          <div
            className="absolute inset-0 transition-all duration-700"
            style={{
              background: `radial-gradient(circle at 22% 18%, ${resolvedGradientStart} 0%, transparent 55%), radial-gradient(circle at 82% 80%, ${resolvedGradientEnd} 0%, transparent 58%), linear-gradient(145deg, ${resolvedGradientStart}, ${resolvedGradientEnd})`,
            }}
          />
        ) : useWarp && imageUrl ? (
          /* Layered YouTube-style ambient light warp using GPU-composited song cover layers */
          <div className="absolute inset-0 overflow-hidden">
            <img
              key={`base-${imageUrl}`}
              src={imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover scale-125 transition-all duration-700"
              style={{
                filter: `blur(${Math.max(55, effectiveBlur + 18)}px) saturate(${isDark ? 1.5 : 1.25}) brightness(${isDark ? 0.8 : 1.05})`,
                opacity: isDark ? 0.65 : 0.55,
              }}
            />
            <img
              key={`orbA-${imageUrl}`}
              src={imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className={`absolute -top-[20%] -left-[18%] w-[78vw] h-[78vw] max-w-[1100px] max-h-[1100px] rounded-full object-cover ambient-warp-a ${
                isPlaying ? '' : 'ambient-paused'
              }`}
              style={{
                filter: `blur(${effectiveBlur + 22}px) saturate(1.75)`,
                opacity: isDark ? 0.62 : 0.48,
                mixBlendMode: isDark ? 'screen' : 'normal',
              }}
            />
            <img
              key={`orbB-${imageUrl}`}
              src={imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className={`absolute -bottom-[24%] -right-[16%] w-[74vw] h-[74vw] max-w-[1050px] max-h-[1050px] rounded-full object-cover ambient-warp-b ${
                isPlaying ? '' : 'ambient-paused'
              }`}
              style={{
                filter: `blur(${effectiveBlur + 26}px) saturate(1.65)`,
                opacity: isDark ? 0.56 : 0.42,
                mixBlendMode: isDark ? 'screen' : 'normal',
              }}
            />
            <img
              key={`orbC-${imageUrl}`}
              src={imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className={`absolute top-[12%] left-[24%] w-[60vw] h-[60vw] max-w-[850px] max-h-[850px] rounded-full object-cover ambient-warp-c ${
                isPlaying ? '' : 'ambient-paused'
              }`}
              style={{
                filter: `blur(${effectiveBlur + 30}px) saturate(1.6)`,
                opacity: isDark ? 0.44 : 0.34,
                mixBlendMode: isDark ? 'screen' : 'normal',
              }}
            />
          </div>
        ) : (
          imageUrl &&
          !imgFailed && (
            <img
              key={imageUrl}
              src={imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover scale-110 transition-all duration-700 ease-out"
              style={{
                filter: `blur(${settings.backgroundBlur}px) saturate(${isDark ? 1.18 : 1.04})`,
              }}
            />
          )
        )}

        {/* Neutral Contrast Dim / Scrim Layer controlled by Background Dim slider */}
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            background: isDark
              ? `rgba(0, 0, 0, ${dimAlpha})`
              : `rgba(244, 244, 245, ${Math.min(0.82, dimAlpha * 0.92)})`,
          }}
        />
      </div>

      {lightOverlay}
    </div>
  );
}
