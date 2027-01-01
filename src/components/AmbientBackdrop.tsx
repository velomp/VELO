import { useEffect, useState } from 'react';
import type { ThemeSettings } from '../types/music';
import { GENERATED_WALLPAPERS } from '../lib/theme';

interface AmbientBackdropProps {
  settings: ThemeSettings;
  currentCover?: string;
  customBgUrl?: string | null;
  coverAverageColor?: string | null;
  coverSecondaryColor?: string | null;
  isPlaying?: boolean;
}

export function AmbientBackdrop({
  settings,
  currentCover,
  customBgUrl,
  coverAverageColor,
  coverSecondaryColor,
  isPlaying = true,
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
    settings.gradientEndFromCover && (coverSecondaryColor || coverAverageColor)
      ? (coverSecondaryColor || coverAverageColor)!
      : settings.gradientEnd;

  if (settings.backgroundMode === 'solid') {
    return (
      <div
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none transition-colors duration-300"
        style={{ backgroundColor: resolvedSolidBg }}
        aria-hidden="true"
      />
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
  );
}
