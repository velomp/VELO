import type { ThemeSettings } from '../types/music';

export interface WallpaperOption {
  id: string;
  label: string;
  url: string;
  mode: 'dark' | 'light';
}

export const GENERATED_WALLPAPERS: WallpaperOption[] = [
  {
    id: 'obsidian-silk',
    label: 'Obsidian Silk',
    url: '/src/assets/images/bg_obsidian_silk_1797225375593.jpg',
    mode: 'dark',
  },
  {
    id: 'aurora-glass',
    label: 'Aurora Glass',
    url: '/src/assets/images/bg_aurora_glass_1797225376166.jpg',
    mode: 'dark',
  },
  {
    id: 'amber-dusk',
    label: 'Amber Dusk',
    url: '/src/assets/images/bg_amber_dusk_1797225376364.jpg',
    mode: 'dark',
  },
  {
    id: 'pearl-mist',
    label: 'Pearl Mist',
    url: '/src/assets/images/bg_pearl_mist_1797225376912.jpg',
    mode: 'light',
  },
  {
    id: 'frutiger-aero',
    label: 'Frutiger Aero',
    url: '/src/assets/images/bg_frutiger_aero_1797286021315.jpg',
    mode: 'light',
  },
];

export const DEFAULT_COVER_ART = '/src/assets/images/cover_featured_showcase_1797225376903.jpg';

export const DEFAULT_LOGO_COLOR = '#7c50ff';

export const ACCENT_SWATCHES = [
  { name: 'Velo Violet', value: '#7c50ff' },
  { name: 'Yellow', value: '#faff6e' },
  { name: 'Lime', value: '#9fff57' },
  { name: 'Sage', value: '#dcf4ca' },
  { name: 'Blue', value: '#508bff' },
  { name: 'Pink', value: '#fbcaff' },
  { name: 'Mint', value: '#caffe9' },
  { name: 'Red', value: '#ff4545' },
  { name: 'Violet', value: '#8d76ff' },
];

export const SOLID_BG_SWATCHES = [
  '#000000',
  '#111114',
  '#0b1020',
  '#150b1f',
  '#091512',
  '#1c1412',
  '#e5e7eb',
  '#f4f1ea',
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  language: 'en',
  accentColor: DEFAULT_LOGO_COLOR,
  accentFromCover: false,
  logoColor: DEFAULT_LOGO_COLOR,
  logoFromCover: false,
  glassMode: 'dark',
  backgroundMode: 'solid',
  ambientCoverWarp: true,
  navigationStyle: 'sidebar',
  wallpaperId: 'obsidian-silk',
  gradientStart: '#0f172a',
  gradientEnd: '#1e1b4b',
  solidBackgroundColor: '#000000',
  gradientStartFromCover: false,
  gradientEndFromCover: false,
  solidBackgroundFromCover: false,
  backgroundBlur: 38,
  backgroundDim: 48,
  bgReactionEnabled: false,
  bgReactionShake: 50,
  bgReactionLight: 50,
  bgReactionSensitivity: 50,
  bgReactionShakeUI: false,
  glassOpacity: 36,
  glassBlur: 24,
  glassRefraction: 36,
  panelRadius: 18,
  cornerStyle: 'round',
  glassPanelCustomColor: false,
  glassPanelFromCover: false,
  glassPanelColor: '#0e0e0f',
  glassReflectionCustomColor: false,
  glassReflectionFromCover: false,
  glassReflectionColor: '#ffffff',
  glassTextCustomColor: false,
  glassTextFromCover: false,
  glassTextColor: '#fafafa',
  fontPairing: 'modern',
  customFontFamily: '',
  visualizerStyle: 'bars',
  visualizerColorMode: 'accent',
  visualizerColor: DEFAULT_LOGO_COLOR,
  visualizerFromCover: false,
  visualizerSensitivity: 1.25,
  visualizerMirror: true,
  lyricsFontSize: 28,
  lyricsOffsetSec: 0,
  lyricsRomanizeCyrillic: true,
  lyricsColor: DEFAULT_LOGO_COLOR,
  lyricsFromCover: false,
  lyricsVisualizerEnabled: true,
  lyricsVisualizerBottomOpacity: 70,
  lyricsVisualizerTopOpacity: 30,
  compactVisualizerInPlayer: true,
  coverScaleWithSpace: false,
  wholeScreenCover: false,
  wholeScreenCoverUI: true,
  coverTintEnabled: false,
  coverTintColor: '#ff4545',
  coverTintFromCover: false,
};

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 56,
      g: parseInt(clean[1] + clean[1], 16) || 189,
      b: parseInt(clean[2] + clean[2], 16) || 248,
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  }
  return { r: 56, g: 189, b: 248 };
}

export function getContrastText(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  // Relative luminance approximation (YIQ)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? '#0b0f17' : '#f8fafc';
}

export function lightenHex(hex: string, mixWithWhite = 0.29): string {
  const { r, g, b } = hexToRgb(hex);
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  const nr = r + (255 - r) * mixWithWhite;
  const ng = g + (255 - g) * mixWithWhite;
  const nb = b + (255 - b) * mixWithWhite;
  return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
}

const CUSTOM_FONT_LINK_ID = 'velo-custom-google-font';
const CUSTOM_FONT_FACE_STYLE_ID = 'velo-custom-font-face';

export function sanitizeFontFamilyName(raw: string): string {
  return raw
    .replace(/["'`;<>\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

const WEIGHT_KEYWORDS: Record<string, number> = {
  thin: 100,
  hairline: 100,
  extralight: 200,
  ultralight: 200,
  light: 300,
  regular: 400,
  normal: 400,
  book: 400,
  medium: 500,
  semibold: 600,
  demibold: 600,
  bold: 700,
  extrabold: 800,
  ultrabold: 800,
  black: 900,
  heavy: 900,
};

function toTitleCaseFontName(value: string): string {
  return value.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

interface ParsedLocalFontSpec {
  exactName: string;
  baseFamily: string;
  candidates: string[];
  weight: number | null;
  isItalic: boolean;
}

function parseLocalFontSpec(raw: string): ParsedLocalFontSpec {
  const clean = sanitizeFontFamilyName(raw);
  if (!clean) {
    return { exactName: '', baseFamily: '', candidates: [], weight: null, isItalic: false };
  }

  const words = clean.split(/\s+/);
  let weight: number | null = null;
  let isItalic = false;
  let splitIdx = words.length;

  while (splitIdx > 1) {
    const lower = words[splitIdx - 1].toLowerCase().replace(/[^a-z]/g, '');
    if (lower === 'italic' || lower === 'oblique') {
      isItalic = true;
      splitIdx -= 1;
    } else if (lower in WEIGHT_KEYWORDS) {
      if (weight === null) weight = WEIGHT_KEYWORDS[lower];
      splitIdx -= 1;
    } else {
      break;
    }
  }

  const baseWords = words.slice(0, splitIdx);
  const styleWords = words.slice(splitIdx);
  const baseFamily = baseWords.join(' ');
  const titleExact = toTitleCaseFontName(clean);
  const titleBase = toTitleCaseFontName(baseFamily);

  const candidates = new Set<string>([clean, titleExact]);
  if (styleWords.length > 0 && baseWords.length > 0) {
    const styleJoinedTitle = styleWords.map(toTitleCaseFontName).join('');
    const styleJoinedExact = styleWords.join('');
    const baseJoinedTitle = baseWords.map(toTitleCaseFontName).join('');
    const baseJoinedExact = baseWords.join('');
    candidates.add(`${titleBase}-${styleJoinedTitle}`);
    candidates.add(`${baseFamily}-${styleJoinedExact}`);
    candidates.add(`${baseJoinedTitle}-${styleJoinedTitle}`);
    candidates.add(`${baseJoinedTitle}${styleJoinedTitle}`);
    candidates.add(`${baseJoinedExact}${styleJoinedExact}`);
    candidates.add(`${titleBase} ${styleWords.map(toTitleCaseFontName).join(' ')}`);
  }

  return {
    exactName: clean,
    baseFamily: styleWords.length > 0 ? titleBase : clean,
    candidates: [...candidates].filter(Boolean),
    weight,
    isItalic,
  };
}

function ensureCustomFontFaceRule(spec: ParsedLocalFontSpec) {
  const existing = document.getElementById(CUSTOM_FONT_FACE_STYLE_ID) as HTMLStyleElement | null;
  if (!spec.exactName) {
    existing?.remove();
    return;
  }
  const srcList = spec.candidates.map((name) => `local("${name}")`).join(', ');
  const css = `@font-face { font-family: "VeloCustom"; src: ${srcList}; font-weight: 100 900; }`;
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return;
  }
  const style = document.createElement('style');
  style.id = CUSTOM_FONT_FACE_STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}

function ensureGoogleFontLoaded(fontName: string) {
  const clean = sanitizeFontFamilyName(fontName);
  const existing = document.getElementById(CUSTOM_FONT_LINK_ID) as HTMLLinkElement | null;
  if (!clean) {
    existing?.remove();
    return;
  }
  const encoded = encodeURIComponent(clean).replace(/%20/g, '+');
  const href = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap`;
  if (existing) {
    if (existing.href !== href) existing.href = href;
    return;
  }
  const link = document.createElement('link');
  link.id = CUSTOM_FONT_LINK_ID;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export function resolveThemeColors(
  settings: ThemeSettings,
  coverAverageColor?: string | null
): {
  accentColor: string;
  lyricsColor: string;
  logoColor: string;
  visualizerColor: string;
  panelColor: string;
  reflectionColor: string;
  textColor: string;
} {
  const isDark = settings.glassMode === 'dark';
  const defaultPanel = isDark ? '#0e0e0f' : '#ffffff';
  const defaultReflection = '#ffffff';
  const defaultText = isDark ? '#fafafa' : '#0f172a';

  const accentColor =
    settings.accentFromCover && coverAverageColor ? coverAverageColor : settings.accentColor;
  const lyricsColor =
    settings.lyricsFromCover && coverAverageColor
      ? coverAverageColor
      : settings.lyricsColor || accentColor;
  const logoColor =
    settings.logoFromCover && coverAverageColor
      ? coverAverageColor
      : settings.logoColor || DEFAULT_LOGO_COLOR;
  const visualizerColor =
    settings.visualizerFromCover && coverAverageColor
      ? coverAverageColor
      : settings.visualizerColor || accentColor;
  const panelColor = !settings.glassPanelCustomColor
    ? defaultPanel
    : settings.glassPanelFromCover && coverAverageColor
      ? coverAverageColor
      : settings.glassPanelColor || defaultPanel;
  const reflectionColor = !settings.glassReflectionCustomColor
    ? defaultReflection
    : settings.glassReflectionFromCover && coverAverageColor
      ? coverAverageColor
      : settings.glassReflectionColor || defaultReflection;
  const textColor = !settings.glassTextCustomColor
    ? defaultText
    : settings.glassTextFromCover && coverAverageColor
      ? coverAverageColor
      : settings.glassTextColor || defaultText;

  return {
    accentColor,
    lyricsColor,
    logoColor,
    visualizerColor,
    panelColor,
    reflectionColor,
    textColor,
  };
}

export function applyThemeToDocument(
  settings: ThemeSettings,
  coverAverageColor?: string | null
) {
  const root = document.documentElement;
  const resolved = resolveThemeColors(settings, coverAverageColor);
  const accentRgb = hexToRgb(resolved.accentColor);
  const isDark = settings.glassMode === 'dark';

  root.classList.toggle('dark', isDark);

  root.style.setProperty('--accent', resolved.accentColor);
  root.style.setProperty('--accent-rgb', `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`);
  root.style.setProperty('--accent-contrast', getContrastText(resolved.accentColor));

  root.style.setProperty('--logo-color', resolved.logoColor);
  root.style.setProperty('--logo-inner-color', lightenHex(resolved.logoColor, 0.29));

  const opacity = Math.min(0.9, Math.max(0.08, settings.glassOpacity / 100));
  root.style.setProperty('--glass-opacity', String(opacity));
  root.style.setProperty('--glass-blur', `${settings.glassBlur}px`);
  root.setAttribute('data-glass-refract', (settings.glassRefraction ?? 36) > 0 ? 'on' : 'off');
  root.style.setProperty('--bg-blur', `${settings.backgroundBlur}px`);
  root.style.setProperty('--bg-dim', String(settings.backgroundDim / 100));

  if (settings.glassPanelCustomColor) {
    const panelRgb = hexToRgb(resolved.panelColor);
    root.style.setProperty('--glass-base-rgb', `${panelRgb.r}, ${panelRgb.g}, ${panelRgb.b}`);
  } else {
    root.style.removeProperty('--glass-base-rgb');
  }

  if (settings.glassReflectionCustomColor) {
    const refRgb = hexToRgb(resolved.reflectionColor);
    root.style.setProperty('--glass-border', `rgba(${refRgb.r}, ${refRgb.g}, ${refRgb.b}, 0.11)`);
    root.style.setProperty(
      '--glass-specular',
      `rgba(${refRgb.r}, ${refRgb.g}, ${refRgb.b}, ${isDark ? 0.14 : 0.72})`
    );
    root.style.setProperty(
      '--glass-reflection-subtle',
      `rgba(${refRgb.r}, ${refRgb.g}, ${refRgb.b}, 0.08)`
    );
  } else {
    root.style.removeProperty('--glass-border');
    root.style.removeProperty('--glass-specular');
    root.style.removeProperty('--glass-reflection-subtle');
  }

  if (settings.glassTextCustomColor) {
    const textRgb = hexToRgb(resolved.textColor);
    root.style.setProperty('--fg-primary', resolved.textColor);
    root.style.setProperty('--fg-secondary', `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.78)`);
    root.style.setProperty('--fg-muted', `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.56)`);
  } else {
    root.style.removeProperty('--fg-primary');
    root.style.removeProperty('--fg-secondary');
    root.style.removeProperty('--fg-muted');
  }
  const r = settings.panelRadius;
  const isSquircle = settings.cornerStyle === 'squircle';
  // Squircle curves ramp up gradually so a slightly larger nominal radius matches visual roundness
  const effectiveR = isSquircle ? Math.round(r * 1.28) : r;
  root.setAttribute('data-corner-style', isSquircle ? 'squircle' : 'round');
  root.style.setProperty('--panel-radius', `${effectiveR}px`);
  root.style.setProperty('--radius-bar', `${Math.max(0, Math.round(effectiveR * 0.92))}px`);
  root.style.setProperty('--radius-sub', `${Math.max(0, Math.round(effectiveR * 0.78))}px`);
  root.style.setProperty('--radius-btn', `${Math.max(0, Math.round(effectiveR * 0.62))}px`);
  const swatchPct = r <= 0 ? 0 : r >= 28 ? 50 : Math.round((r / 28) * 50);
  root.style.setProperty('--swatch-radius', swatchPct === 0 ? '0px' : `${swatchPct}%`);
  root.style.setProperty('--corner-shape', isSquircle ? 'squircle' : 'round');
  root.style.setProperty('--lyrics-size', `${settings.lyricsFontSize}px`);
  const lyricsRgb = hexToRgb(resolved.lyricsColor);
  root.style.setProperty('--lyrics-color', resolved.lyricsColor);
  root.style.setProperty('--lyrics-color-rgb', `${lyricsRgb.r}, ${lyricsRgb.g}, ${lyricsRgb.b}`);

  if (settings.fontPairing === 'custom') {
    const spec = parseLocalFontSpec(settings.customFontFamily || '');
    if (spec.exactName) {
      ensureCustomFontFaceRule(spec);
      ensureGoogleFontLoaded(spec.baseFamily);
      const families = new Set<string>(['"VeloCustom"']);
      if (spec.baseFamily && spec.baseFamily !== spec.exactName) {
        families.add(`"${spec.baseFamily}"`);
      }
      families.add(`"${spec.exactName}"`);
      families.add('sans-serif');
      const stack = [...families].join(', ');
      root.style.setProperty('--font-display', stack);
      root.style.setProperty('--font-body', stack);
      root.style.setProperty('--font-synthesis', 'none');
      if (spec.weight !== null) {
        root.style.setProperty('--custom-font-weight', String(spec.weight));
      } else {
        root.style.removeProperty('--custom-font-weight');
      }
      if (spec.isItalic) {
        root.style.setProperty('--custom-font-style', 'italic');
      } else {
        root.style.removeProperty('--custom-font-style');
      }
      return;
    }
  }
  document.getElementById(CUSTOM_FONT_FACE_STYLE_ID)?.remove();
  document.getElementById(CUSTOM_FONT_LINK_ID)?.remove();
  root.style.removeProperty('--font-synthesis');
  root.style.removeProperty('--custom-font-weight');
  root.style.removeProperty('--custom-font-style');

  switch (settings.fontPairing) {
    case 'editorial':
      root.style.setProperty('--font-display', "'Fraunces', Georgia, serif");
      root.style.setProperty('--font-body', "'Plus Jakarta Sans', system-ui, sans-serif");
      break;
    case 'geometric':
      root.style.setProperty('--font-display', "'DM Sans', system-ui, sans-serif");
      root.style.setProperty('--font-body', "'DM Sans', system-ui, sans-serif");
      break;
    case 'grotesk':
      root.style.setProperty('--font-display', "'Space Grotesk', system-ui, sans-serif");
      root.style.setProperty('--font-body', "'Inter', system-ui, sans-serif");
      break;
    case 'inter':
      root.style.setProperty('--font-display', "'Inter', system-ui, sans-serif");
      root.style.setProperty('--font-body', "'Inter', system-ui, sans-serif");
      break;
    case 'rounded':
      root.style.setProperty('--font-display', "'Nunito', system-ui, sans-serif");
      root.style.setProperty('--font-body', "'Nunito', system-ui, sans-serif");
      break;
    case 'serif':
      root.style.setProperty('--font-display', "'Playfair Display', Georgia, serif");
      root.style.setProperty('--font-body', "'Plus Jakarta Sans', system-ui, sans-serif");
      break;
    case 'mono':
      root.style.setProperty('--font-display', "'JetBrains Mono', ui-monospace, monospace");
      root.style.setProperty('--font-body', "'JetBrains Mono', ui-monospace, monospace");
      break;
    case 'modern':
    default:
      root.style.setProperty('--font-display', "'Outfit', system-ui, sans-serif");
      root.style.setProperty('--font-body', "'Plus Jakarta Sans', system-ui, sans-serif");
      break;
  }
}

export interface CoverPalette {
  primary: string;
  secondary: string;
  average: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHue(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

function readPaletteFromUrl(src: string): Promise<CoverPalette | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // Sample at higher resolution so small colored text/logos keep pure un-blended pixels
        const maxEdge = 128;
        const natW = img.naturalWidth || img.width || maxEdge;
        const natH = img.naturalHeight || img.height || maxEdge;
        const scale = Math.min(1, maxEdge / Math.max(natW, natH));
        const width = Math.max(16, Math.round(natW * scale));
        const height = Math.max(16, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        const data = ctx.getImageData(0, 0, width, height).data;

        interface ChromaticSample {
          r: number;
          g: number;
          b: number;
          hue: number;
          sat: number;
          delta: number;
          max: number;
          weight: number;
        }

        // 36 circular hue bins (10° each) so pure red across 350°–10° never splits across buckets
        const hueBinWeights = new Float64Array(36);
        const chromatic: ChromaticSample[] = [];
        let graySum = 0;
        let grayCount = 0;
        let avgRSum = 0;
        let avgGSum = 0;
        let avgBSum = 0;
        let avgCount = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 128) continue;
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          avgRSum += pr;
          avgGSum += pg;
          avgBSum += pb;
          avgCount++;
          const max = Math.max(pr, pg, pb);
          const min = Math.min(pr, pg, pb);
          const delta = max - min;
          const sat = max > 0 ? delta / max : 0;

          // Keep pure vivid colors (including #ff0000 where max=255); only exclude near-white/gray neutrals
          if (max > 30 && min < 242 && delta > 16 && sat > 0.14) {
            const hue = rgbToHue(pr, pg, pb);
            const weight = sat * sat * (0.35 + max / 255);
            const bin = Math.floor(hue / 10) % 36;
            hueBinWeights[bin] += weight;
            chromatic.push({ r: pr, g: pg, b: pb, hue, sat, delta, max, weight });
          } else {
            graySum += (pr + pg + pb) / 3;
            grayCount++;
          }
        }

        // Compute the true average color across the entire cover image
        let average = DEFAULT_LOGO_COLOR;
        if (avgCount > 0) {
          let ar = avgRSum / avgCount;
          let ag = avgGSum / avgCount;
          let ab = avgBSum / avgCount;
          const avgMax = Math.max(ar, ag, ab);
          if (avgMax < 72) {
            // Keep very dark covers legible on dark glass while preserving their exact tint
            const boost = avgMax > 2 ? 96 / avgMax : 1;
            ar = avgMax > 2 ? Math.min(255, ar * boost) : 96;
            ag = avgMax > 2 ? Math.min(255, ag * boost) : 96;
            ab = avgMax > 2 ? Math.min(255, ab * boost) : 96;
          }
          average = rgbToHex(ar, ag, ab);
        }

        const minChromaticPixels = Math.max(4, Math.floor(avgCount * 0.0005));
        if (chromatic.length < minChromaticPixels) {
          // Monochrome artwork (e.g., black & white album cover): use crisp silver/white instead of button color
          const avgGray = grayCount > 0 ? graySum / grayCount : 210;
          const bright = Math.max(185, Math.min(248, avgGray > 120 ? avgGray : avgGray + 120));
          const dim = Math.max(120, bright - 70);
          resolve({
            primary: rgbToHex(bright, bright, bright),
            secondary: rgbToHex(dim, dim, dim),
            average,
          });
          return;
        }

        const hueDistance = (a: number, b: number) => {
          const d = Math.abs(a - b) % 360;
          return d > 180 ? 360 - d : d;
        };

        const smoothedScores = new Float64Array(36);
        let bestBin = 0;
        let bestScore = -1;
        for (let i = 0; i < 36; i++) {
          const s =
            hueBinWeights[(i + 35) % 36] * 0.7 +
            hueBinWeights[i] +
            hueBinWeights[(i + 1) % 36] * 0.7;
          smoothedScores[i] = s;
          if (s > bestScore) {
            bestScore = s;
            bestBin = i;
          }
        }

        const peakHue = bestBin * 10 + 5;
        const primaryCluster = chromatic.filter((p) => hueDistance(p.hue, peakHue) <= 20);
        const chromaticRatio = chromatic.length / Math.max(1, avgCount);
        const isMostlyMonochrome = chromaticRatio < 0.25;

        const computeClusterColor = (
          cluster: ChromaticSample[],
          monochromeAccent: boolean
        ): [number, number, number] => {
          let peakSat = 0;
          for (const p of cluster) {
            if (p.sat > peakSat) peakSat = p.sat;
          }

          const satCutoff = monochromeAccent
            ? Math.max(0.18, peakSat * 0.88)
            : peakSat * 0.65;
          let core = cluster.filter((p) => p.sat >= satCutoff);
          if (core.length === 0) core = cluster;

          // For monochrome covers with colored text/accents, prefer the bright vivid core over dim splatter/fringes
          if (monochromeAccent && core.length > 3) {
            const maxValues = core.map((p) => p.max).sort((a, b) => a - b);
            const refVal = maxValues[Math.floor((maxValues.length - 1) * 0.9)];
            const brightCore = core.filter((p) => p.max >= refVal * 0.72);
            if (brightCore.length >= Math.max(3, Math.floor(core.length * 0.12))) {
              core = brightCore;
            }
          }

          let rSum = 0;
          let gSum = 0;
          let bSum = 0;
          let wSum = 0;
          for (const p of core) {
            const w = monochromeAccent
              ? p.sat * p.sat * p.sat * (p.delta / 255)
              : p.sat * p.sat * (0.4 + p.max / 255);
            rSum += p.r * w;
            gSum += p.g * w;
            bSum += p.b * w;
            wSum += w;
          }
          if (wSum <= 0) return [cluster[0].r, cluster[0].g, cluster[0].b];
          return [rSum / wSum, gSum / wSum, bSum / wSum];
        };

        const liftColor = (r: number, g: number, b: number) => {
          const max = Math.max(r, g, b);
          if (max < 150) {
            const boost = 175 / Math.max(1, max);
            return [Math.min(255, r * boost), Math.min(255, g * boost), Math.min(255, b * boost)];
          }
          return [r, g, b];
        };

        const [rawPR, rawPG, rawPB] = computeClusterColor(
          primaryCluster.length > 0 ? primaryCluster : chromatic,
          isMostlyMonochrome
        );
        const [pR, pG, pB] = liftColor(rawPR, rawPG, rawPB);
        const primary = rgbToHex(pR, pG, pB);

        // Pick a contrasting secondary hue at least 50° away if it has meaningful presence
        let secondBin = -1;
        let secondScore = 0;
        for (let i = 0; i < 36; i++) {
          const binHue = i * 10 + 5;
          if (hueDistance(binHue, peakHue) < 50) continue;
          if (smoothedScores[i] > secondScore && smoothedScores[i] >= bestScore * 0.14) {
            secondScore = smoothedScores[i];
            secondBin = i;
          }
        }

        let secondary: string;
        if (secondBin >= 0) {
          const secondHue = secondBin * 10 + 5;
          const secondaryCluster = chromatic.filter((p) => hueDistance(p.hue, secondHue) <= 20);
          const [rawSR, rawSG, rawSB] = computeClusterColor(
            secondaryCluster.length > 0 ? secondaryCluster : chromatic,
            isMostlyMonochrome
          );
          const [sR, sG, sB] = liftColor(rawSR, rawSG, rawSB);
          secondary = rgbToHex(sR, sG, sB);
        } else {
          // Harmonious lighter/darker shade of the cover's own dominant color
          secondary = rgbToHex(
            Math.min(255, pR * 0.72 + 72),
            Math.min(255, pG * 0.72 + 72),
            Math.min(255, pB * 0.72 + 72)
          );
        }

        resolve({ primary, secondary, average });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function extractCoverPaletteFromImage(imageUrl: string): Promise<CoverPalette | null> {
  if (!imageUrl) return null;
  // Local/data/blob/same-origin artwork reads directly
  if (
    imageUrl.startsWith('/') ||
    imageUrl.startsWith('data:') ||
    imageUrl.startsWith('blob:')
  ) {
    return readPaletteFromUrl(imageUrl);
  }
  // Try CORS-safe direct load first; fall back to our server image proxy if tainted/blocked
  const direct = await readPaletteFromUrl(imageUrl);
  if (direct) return direct;
  return readPaletteFromUrl(`/api/image-proxy?url=${encodeURIComponent(imageUrl)}`);
}

export async function extractDominantColorFromImage(imageUrl: string): Promise<string | null> {
  const palette = await extractCoverPaletteFromImage(imageUrl);
  return palette?.primary || null;
}

export interface ImportedAppearancePayload {
  settings: Partial<ThemeSettings>;
  customBgUrl?: string | null;
  customBgInvalid?: boolean;
}

const VALID_GLASS_MODES = new Set(['dark', 'light']);
const VALID_BG_MODES = new Set(['cover', 'wallpaper', 'custom', 'gradient', 'solid']);
const VALID_NAV_STYLES = new Set(['sidebar', 'menu']);
const VALID_CORNER_STYLES = new Set(['round', 'squircle']);
const VALID_FONT_PAIRINGS = new Set([
  'modern',
  'geometric',
  'editorial',
  'grotesk',
  'inter',
  'rounded',
  'serif',
  'mono',
  'custom',
]);
const VALID_VISUALIZER_STYLES = new Set(['bars', 'orb', 'wave', 'particles', 'oscilloscope']);
const VALID_VISUALIZER_COLORS = new Set(['accent', 'cover', 'mono', 'spectrum']);
const VALID_WALLPAPER_IDS = new Set(GENERATED_WALLPAPERS.map((w) => w.id));

function normalizeHexColor(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

function clampNumber(val: unknown, min: number, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.min(max, Math.max(min, val));
}

const IMAGE_MIME_ALIASES: Record<string, string> = {
  png: 'png',
  'x-png': 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  pjpeg: 'jpeg',
  webp: 'webp',
  gif: 'gif',
  avif: 'avif',
  bmp: 'bmp',
  'x-ms-bmp': 'bmp',
  'x-icon': 'x-icon',
  'vnd.microsoft.icon': 'x-icon',
  heic: 'heic',
  heif: 'heif',
  tiff: 'tiff',
  tif: 'tiff',
};

function detectRasterMimeFromBase64(b64: string): string | null {
  if (b64.startsWith('iVBORw0KGgo')) return 'png';
  if (b64.startsWith('/9j/')) return 'jpeg';
  if (b64.startsWith('UklGR')) return 'webp';
  if (b64.startsWith('R0lGOD')) return 'gif';
  if (b64.startsWith('Qk')) return 'bmp';
  return null;
}

function sanitizeImageDataUrl(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^data:([^;,]+)(?:;[^;,=]+=[^;,]+)*;base64,([\s\S]+)$/i);
  if (!match) return null;

  const rawMime = match[1].trim().toLowerCase();
  // Strip any whitespace/line breaks introduced by chat apps or editors and normalize URL-safe base64
  let cleanBase64 = match[2].replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!cleanBase64 || !/^[a-z0-9+/=]+$/i.test(cleanBase64)) return null;

  // Strip stray trailing padding and re-pad properly
  cleanBase64 = cleanBase64.replace(/=+$/g, '');
  const rem = cleanBase64.length % 4;
  if (rem === 1) return null;
  if (rem === 2) cleanBase64 += '==';
  else if (rem === 3) cleanBase64 += '=';

  let normalizedMime: string | null = null;
  if (rawMime.startsWith('image/')) {
    const subtype = rawMime.slice('image/'.length);
    normalizedMime = IMAGE_MIME_ALIASES[subtype] || null;
  } else if (rawMime === 'application/octet-stream') {
    normalizedMime = detectRasterMimeFromBase64(cleanBase64);
  }

  if (!normalizedMime) return null;
  return `data:image/${normalizedMime};base64,${cleanBase64}`;
}

export function verifyImageDataUrlDecodes(dataUrl: string): Promise<boolean> {
  if (typeof Image === 'undefined') return Promise.resolve(true);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve((img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0);
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

const EXPORT_IMAGE_MAX_CHARS = 42_000;

export async function compressImageDataUrlForExport(
  dataUrl: string,
  targetMaxChars = EXPORT_IMAGE_MAX_CHARS
): Promise<string> {
  const cleanSource = sanitizeImageDataUrl(dataUrl) || dataUrl;
  if (!cleanSource || cleanSource.length <= targetMaxChars) return cleanSource;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return cleanSource;

  return new Promise((resolve) => {
    const img = new Image();
    if (!cleanSource.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;
        const maxLongEdge = Math.max(natW, natH);
        const dimSteps = [960, 720, 540, 400, 320];
        const qualitySteps = [0.68, 0.5, 0.34, 0.22];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(cleanSource);
          return;
        }

        let best = '';
        const recordCandidate = (raw: string) => {
          const normalized = sanitizeImageDataUrl(raw);
          if (!normalized || normalized.length <= 32) return null;
          if (!best || normalized.length < best.length) {
            best = normalized;
          }
          return normalized;
        };

        for (const maxDim of dimSteps) {
          const scale = Math.min(1, maxDim / Math.max(1, maxLongEdge));
          const w = Math.max(1, Math.round(natW * scale));
          const h = Math.max(1, Math.round(natH * scale));
          canvas.width = w;
          canvas.height = h;
          ctx.clearRect(0, 0, w, h);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

          for (const q of qualitySteps) {
            let candidate: string | null = null;
            try {
              const webp = canvas.toDataURL('image/webp', q);
              if (webp.startsWith('data:image/webp')) {
                candidate = recordCandidate(webp);
              }
            } catch {
              candidate = null;
            }
            if (candidate && candidate.length <= targetMaxChars) {
              resolve(candidate.length < cleanSource.length ? candidate : cleanSource);
              return;
            }

            try {
              ctx.save();
              ctx.globalCompositeOperation = 'destination-over';
              ctx.fillStyle = '#0e0e0f';
              ctx.fillRect(0, 0, w, h);
              ctx.restore();
              const jpeg = canvas.toDataURL('image/jpeg', q);
              // Redraw clean image for next iteration
              ctx.clearRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              const jpegCandidate = recordCandidate(jpeg);
              if (jpegCandidate && jpegCandidate.length <= targetMaxChars) {
                resolve(jpegCandidate.length < cleanSource.length ? jpegCandidate : cleanSource);
                return;
              }
            } catch {
              // ignore jpeg encoding failure
            }
          }
        }

        resolve(best && best.length < cleanSource.length ? best : cleanSource);
      } catch {
        resolve(cleanSource);
      }
    };
    img.onerror = () => resolve(cleanSource);
    img.src = cleanSource;
  });
}

export function serializeAppearanceText(
  settings: ThemeSettings,
  customBgUrl?: string | null
): string {
  const { language: _lang, ...visualSettings } = settings;
  const payload: {
    format: 'velo-appearance';
    version: 1;
    settings: Omit<ThemeSettings, 'language'>;
    customBackground?: string;
  } = {
    format: 'velo-appearance',
    version: 1,
    settings: visualSettings,
  };
  if (settings.backgroundMode === 'custom' && customBgUrl) {
    payload.customBackground = sanitizeImageDataUrl(customBgUrl) || customBgUrl;
  }
  return JSON.stringify(payload, null, 2);
}

export function parseAppearanceText(raw: string): ImportedAppearancePayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip optional markdown code fences if shared via chat
  const stripped = trimmed
    .replace(/^```(?:json)?\s*\r?\n?/i, '')
    .replace(/\r?\n?```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const rawSettings: Record<string, unknown> =
    record.settings && typeof record.settings === 'object' && !Array.isArray(record.settings)
      ? (record.settings as Record<string, unknown>)
      : record;

  let customBgUrl: string | null | undefined = undefined;
  let customBgInvalid = false;

  const rawBgValue =
    record.customBackground ??
    rawSettings.customBackground ??
    record.customBgUrl ??
    rawSettings.customBgUrl ??
    record.backgroundImage ??
    rawSettings.backgroundImage;

  if (typeof rawBgValue === 'string' && rawBgValue.trim().length > 0) {
    const bgCandidate = sanitizeImageDataUrl(rawBgValue);
    if (bgCandidate) {
      customBgUrl = bgCandidate;
    } else {
      customBgInvalid = true;
    }
  }

  const sanitized: Partial<ThemeSettings> = {};
  let validFieldCount = 0;

  const setHex = (
    key:
      | 'accentColor'
      | 'logoColor'
      | 'gradientStart'
      | 'gradientEnd'
      | 'solidBackgroundColor'
      | 'glassPanelColor'
      | 'glassReflectionColor'
      | 'glassTextColor'
      | 'lyricsColor'
      | 'visualizerColor'
      | 'coverTintColor'
  ) => {
    const hex = normalizeHexColor(rawSettings?.[key]);
    if (hex) {
      sanitized[key] = hex;
      validFieldCount++;
    }
  };

  const setBool = (
    key:
      | 'accentFromCover'
      | 'logoFromCover'
      | 'ambientCoverWarp'
      | 'glassPanelCustomColor'
      | 'glassPanelFromCover'
      | 'glassReflectionCustomColor'
      | 'glassReflectionFromCover'
      | 'glassTextCustomColor'
      | 'glassTextFromCover'
      | 'visualizerMirror'
      | 'visualizerFromCover'
      | 'lyricsFromCover'
      | 'lyricsRomanizeCyrillic'
      | 'lyricsVisualizerEnabled'
      | 'compactVisualizerInPlayer'
      | 'coverScaleWithSpace'
      | 'wholeScreenCover'
      | 'wholeScreenCoverUI'
      | 'coverTintEnabled'
      | 'coverTintFromCover'
      | 'gradientStartFromCover'
      | 'gradientEndFromCover'
      | 'solidBackgroundFromCover'
      | 'bgReactionEnabled'
      | 'bgReactionShakeUI'
  ) => {
    if (typeof rawSettings?.[key] === 'boolean') {
      sanitized[key] = rawSettings[key] as boolean;
      validFieldCount++;
    }
  };

  setHex('accentColor');
  setHex('logoColor');
  setHex('gradientStart');
  setHex('gradientEnd');
  setHex('solidBackgroundColor');
  setHex('glassPanelColor');
  setHex('glassReflectionColor');
  setHex('glassTextColor');
  setHex('lyricsColor');
  setHex('visualizerColor');
  setHex('coverTintColor');

  setBool('accentFromCover');
  setBool('logoFromCover');
  setBool('ambientCoverWarp');
  setBool('glassPanelCustomColor');
  setBool('glassPanelFromCover');
  setBool('glassReflectionCustomColor');
  setBool('glassReflectionFromCover');
  setBool('glassTextCustomColor');
  setBool('glassTextFromCover');
  setBool('visualizerMirror');
  setBool('visualizerFromCover');
  setBool('lyricsFromCover');
  setBool('lyricsRomanizeCyrillic');
  setBool('lyricsVisualizerEnabled');
  setBool('compactVisualizerInPlayer');
  setBool('coverScaleWithSpace');
  setBool('wholeScreenCover');
  setBool('wholeScreenCoverUI');
  setBool('coverTintEnabled');
  setBool('coverTintFromCover');
  setBool('gradientStartFromCover');
  setBool('gradientEndFromCover');
  setBool('solidBackgroundFromCover');
  setBool('bgReactionEnabled');
  setBool('bgReactionShakeUI');

  if (typeof rawSettings.glassMode === 'string' && VALID_GLASS_MODES.has(rawSettings.glassMode)) {
    sanitized.glassMode = rawSettings.glassMode as ThemeSettings['glassMode'];
    validFieldCount++;
  }
  if (
    typeof rawSettings.backgroundMode === 'string' &&
    VALID_BG_MODES.has(rawSettings.backgroundMode)
  ) {
    sanitized.backgroundMode = rawSettings.backgroundMode as ThemeSettings['backgroundMode'];
    validFieldCount++;
  }
  if (
    typeof rawSettings.navigationStyle === 'string' &&
    VALID_NAV_STYLES.has(rawSettings.navigationStyle)
  ) {
    sanitized.navigationStyle = rawSettings.navigationStyle as ThemeSettings['navigationStyle'];
    validFieldCount++;
  }
  if (typeof rawSettings.wallpaperId === 'string' && VALID_WALLPAPER_IDS.has(rawSettings.wallpaperId)) {
    sanitized.wallpaperId = rawSettings.wallpaperId;
    validFieldCount++;
  }
  if (typeof rawSettings.cornerStyle === 'string' && VALID_CORNER_STYLES.has(rawSettings.cornerStyle)) {
    sanitized.cornerStyle = rawSettings.cornerStyle as ThemeSettings['cornerStyle'];
    validFieldCount++;
  }
  if (typeof rawSettings.fontPairing === 'string' && VALID_FONT_PAIRINGS.has(rawSettings.fontPairing)) {
    sanitized.fontPairing = rawSettings.fontPairing as ThemeSettings['fontPairing'];
    validFieldCount++;
  }
  if (typeof rawSettings.customFontFamily === 'string') {
    sanitized.customFontFamily = sanitizeFontFamilyName(rawSettings.customFontFamily);
    validFieldCount++;
  }
  if (
    typeof rawSettings.visualizerStyle === 'string' &&
    VALID_VISUALIZER_STYLES.has(rawSettings.visualizerStyle)
  ) {
    sanitized.visualizerStyle = rawSettings.visualizerStyle as ThemeSettings['visualizerStyle'];
    validFieldCount++;
  }
  if (
    typeof rawSettings.visualizerColorMode === 'string' &&
    VALID_VISUALIZER_COLORS.has(rawSettings.visualizerColorMode)
  ) {
    sanitized.visualizerColorMode =
      rawSettings.visualizerColorMode as ThemeSettings['visualizerColorMode'];
    validFieldCount++;
  }

  const numField = (
    key:
      | 'backgroundBlur'
      | 'backgroundDim'
      | 'bgReactionShake'
      | 'bgReactionLight'
      | 'bgReactionSensitivity'
      | 'glassOpacity'
      | 'glassBlur'
      | 'glassRefraction'
      | 'panelRadius'
      | 'visualizerSensitivity'
      | 'lyricsFontSize'
      | 'lyricsOffsetSec'
      | 'lyricsVisualizerBottomOpacity'
      | 'lyricsVisualizerTopOpacity',
    min: number,
    max: number,
    roundInt = true
  ) => {
    const num = clampNumber(rawSettings?.[key], min, max);
    if (num !== null) {
      sanitized[key] = roundInt ? Math.round(num) : Math.round(num * 100) / 100;
      validFieldCount++;
    }
  };

  numField('backgroundBlur', 0, 80);
  numField('backgroundDim', 0, 85);
  numField('bgReactionShake', 0, 100);
  numField('bgReactionLight', 0, 100);
  numField('bgReactionSensitivity', 0, 100);
  numField('glassOpacity', 12, 82);
  numField('glassBlur', 6, 48);
  numField('glassRefraction', 0, 80);
  numField('panelRadius', 0, 28);
  numField('visualizerSensitivity', 0.4, 2.5, false);
  numField('lyricsFontSize', 18, 38);
  numField('lyricsOffsetSec', -3, 3, false);
  numField('lyricsVisualizerBottomOpacity', 0, 100);
  numField('lyricsVisualizerTopOpacity', 0, 100);

  if (validFieldCount === 0 && !customBgUrl) {
    return null;
  }

  return {
    settings: sanitized,
    customBgUrl,
    customBgInvalid,
  };
}
