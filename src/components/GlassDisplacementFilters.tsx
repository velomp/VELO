import { useEffect, useMemo } from 'react';

interface GlassDisplacementFiltersProps {
  refraction: number; // 0 to 80
  panelRadius: number; // 0 to 28 px
}

/**
 * Generates a smooth optical displacement map PNG (R=X, G=Y, 128=neutral)
 * combining a curved liquid-glass edge bevel with gentle interior refraction
 * so Chromium/Electron `backdrop-filter: url(#...)` physically morphs the
 * background behind Velo's glass surfaces.
 */
function buildDisplacementMapDataUri(radiusNorm: number): string {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  const cornerR = Math.min(0.42, Math.max(0.04, radiusNorm));
  const halfInner = 1 - cornerR;

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const cy = v * 2 - 1; // -1 .. +1
    const ay = Math.abs(cy);

    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const cx = u * 2 - 1; // -1 .. +1
      const ax = Math.abs(cx);

      // Rounded-box signed distance (negative inside, 0 at outer border)
      const qx = Math.max(ax - halfInner, 0);
      const qy = Math.max(ay - halfInner, 0);
      const cornerDist = Math.hypot(qx, qy);
      const insideDist = cornerDist > 0
        ? cornerR - cornerDist
        : cornerR + Math.min(halfInner - ax, halfInner - ay);

      // Normalized distance inward from the glass edge (0 = border, 1 = deep interior)
      const edgeDepth = Math.max(0, Math.min(1, insideDist / 0.34));

      // Outward/inward unit normal pointing from center toward nearest rounded edge
      let nx = 0;
      let ny = 0;
      if (cornerDist > 0.0001) {
        nx = (Math.sign(cx) * qx) / cornerDist;
        ny = (Math.sign(cy) * qy) / cornerDist;
      } else if (ax > ay) {
        nx = Math.sign(cx);
      } else {
        ny = Math.sign(cy);
      }

      // Smooth convex bevel profile: peaks smoothly inside the rim and tapers to 0
      // at the very outer 2px edge so Chromium doesn't sample dark out-of-bounds pixels.
      const rimGuard = Math.min(1, Math.max(0, insideDist / 0.018));
      const bevelProfile =
        Math.sin((1 - edgeDepth) * Math.PI) *
        Math.pow(1 - edgeDepth, 0.72) *
        rimGuard;

      // Gentle low-frequency organic morph across the glass face
      const interiorFade = Math.min(1, insideDist / 0.08);
      const waveX = Math.sin(v * Math.PI * 2.4 + 0.35) * Math.cos(u * Math.PI * 1.4) * 0.28;
      const waveY = Math.cos(u * Math.PI * 2.4 - 0.25) * Math.sin(v * Math.PI * 1.4) * 0.28;

      // Combine strong rounded bevel refraction + gentle interior liquid wave
      const dx = Math.max(-1, Math.min(1, -nx * bevelProfile * 0.92 + waveX * interiorFade));
      const dy = Math.max(-1, Math.min(1, -ny * bevelProfile * 0.92 + waveY * interiorFade));

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(128 + dx * 127);
      data[idx + 1] = Math.round(128 + dy * 127);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function isChromiumEngine(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /(Chrome|Chromium|Edg|Electron)\//i.test(ua) &&
    !/Firefox\//i.test(ua)
  );
}

export function GlassDisplacementFilters({
  refraction,
  panelRadius,
}: GlassDisplacementFiltersProps) {
  useEffect(() => {
    const supported = isChromiumEngine();
    document.documentElement.classList.toggle('supports-svg-backdrop', supported);
    return () => {
      document.documentElement.classList.remove('supports-svg-backdrop');
    };
  }, []);

  const radiusNorm = Math.min(0.38, Math.max(0.06, panelRadius / 72));
  const mapUri = useMemo(() => {
    if (typeof document === 'undefined') return '';
    return buildDisplacementMapDataUri(radiusNorm);
  }, [radiusNorm]);

  if (!mapUri) return null;

  const mainScale = Math.max(0, Math.min(80, refraction));
  const barScale = Math.round(mainScale * 0.85 * 10) / 10;
  const subtleScale = Math.round(mainScale * 0.42 * 10) / 10;

  return (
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
          id="velo-glass-refract"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={mapUri}
            preserveAspectRatio="none"
            result="dispMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale={mainScale}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <filter
          id="velo-glass-refract-bar"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={mapUri}
            preserveAspectRatio="none"
            result="dispMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale={barScale}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <filter
          id="velo-glass-refract-subtle"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={mapUri}
            preserveAspectRatio="none"
            result="dispMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale={subtleScale}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
