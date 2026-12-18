import type { ThemeConfig } from './schema';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ContrastCheck {
  ratio: number;
  passAA: boolean;
  passLarge: boolean;
  foreground: '#FFFFFF' | '#0F172A';
}

export interface ThemeTokens {
  primary: string;
  primaryHover: string;
  primaryActive: string;
  primarySoft: string;
  primarySoftStrong: string;
  onPrimary: '#FFFFFF' | '#0F172A';

  accent: string;
  accentSoft: string;
  onAccent: '#FFFFFF' | '#0F172A';

  sidebarBg: string;
  sidebarIsDark: boolean;
  sidebarText: string;
  sidebarMuted: string;
  sidebarBorder: string;
  sidebarHoverBg: string;
  sidebarActiveBg: string;
  sidebarActiveText: string;

  canvasBg: string;
  canvasIsDark: boolean;
  surfaceBg: string;
  surfaceBorder: string;
  controlBg: string;
  controlHoverBg: string;
  controlBorder: string;
  focusRing: string;
  textPrimary: string;
  textSecondary: string;

  buttonBg: string;
  buttonHoverBg: string;
  buttonText: '#FFFFFF' | '#0F172A';
  buttonGradient: string;

  brandGradient: string;
  bannerGradient: string;
  auroraMeshGradient: string;
  loginGradient: string;
  onBanner: '#FFFFFF' | '#0F172A';

  radiusCard: string;
  radiusControl: string;
  stageColors: string[];

  contrastReport: {
    primaryButton: ContrastCheck;
    sidebarText: ContrastCheck;
    bannerText: ContrastCheck;
  };
}

export function normalizeHex(input: string, fallback = '#4F46E5'): string {
  const cleaned = (input ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return fallback.toUpperCase();
}

export function hexToRgb(hex: string): RgbColor {
  const safe = normalizeHex(hex);
  const num = parseInt(safe.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, Number(alpha.toFixed(3))));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function srgbChannelToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgbChannel(v: number): number {
  const clamped = Math.max(0, Math.min(1, v));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function pickReadableText(bgHex: string): '#FFFFFF' | '#0F172A' {
  const whiteRatio = contrastRatio(bgHex, '#FFFFFF');
  const darkRatio = contrastRatio(bgHex, '#0F172A');
  return whiteRatio >= darkRatio ? '#FFFFFF' : '#0F172A';
}

export function pickReadableTextForStops(stops: string[]): {
  foreground: '#FFFFFF' | '#0F172A';
  minRatio: number;
} {
  const validStops = stops.length > 0 ? stops : ['#4F46E5'];
  const minWhite = Math.min(...validStops.map((s) => contrastRatio(s, '#FFFFFF')));
  const minDark = Math.min(...validStops.map((s) => contrastRatio(s, '#0F172A')));
  if (minWhite >= minDark) {
    return { foreground: '#FFFFFF', minRatio: Number(minWhite.toFixed(2)) };
  }
  return { foreground: '#0F172A', minRatio: Number(minDark.toFixed(2)) };
}

// OKLAB conversion (Björn Ottosson) — Cartesian interpolation stays neutral-safe
function hexToOklab(hex: string): [number, number, number] {
  const { r, g, b } = hexToRgb(hex);
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToHex(L: number, a: number, b: number): string {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return rgbToHex({
    r: linearToSrgbChannel(lr),
    g: linearToSrgbChannel(lg),
    b: linearToSrgbChannel(lb),
  });
}

export function mixHexOklab(hexA: string, hexB: string, weightB: number): string {
  const t = Math.max(0, Math.min(1, weightB));
  const [L1, a1, b1] = hexToOklab(hexA);
  const [L2, a2, b2] = hexToOklab(hexB);
  return oklabToHex(L1 + (L2 - L1) * t, a1 + (a2 - a1) * t, b1 + (b2 - b1) * t);
}

function rgbToHsl({ r, g, b }: RgbColor): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex({
    r: (r + m) * 255,
    g: (g + m) * 255,
    b: (b + m) * 255,
  });
}

export function deriveHarmonizedPalette(primaryHex: string): {
  accent: string;
  hoverText: string;
  midpoint: string;
} {
  const safe = normalizeHex(primaryHex);
  const [h, s, l] = rgbToHsl(hexToRgb(safe));
  const accent = hslToHex(h + 42, Math.max(0.55, Math.min(0.88, s)), Math.max(0.42, Math.min(0.56, l)));
  const midpoint = hslToHex(h + 22, Math.max(0.58, Math.min(0.9, s)), Math.max(0.44, Math.min(0.58, l)));
  const hoverText = mixHexOklab(safe, '#0F172A', 0.28);
  return { accent, hoverText, midpoint };
}

export function computeThemeTokens(config: ThemeConfig): ThemeTokens {
  const primary = normalizeHex(config.palette.primary, '#4F46E5');
  const accent = normalizeHex(config.palette.accent, '#06B6D4');
  const sidebarBg = normalizeHex(config.palette.sidebarBg, '#FFFFFF');
  const canvasBg = normalizeHex(config.palette.canvasBg, '#F4F7FB');
  const midpoint = normalizeHex(config.gradient.midpoint, mixHexOklab(primary, accent, 0.5));
  const rawButton = config.buttonsPrivacy.syncButtonWithPrimary
    ? primary
    : normalizeHex(config.buttonsPrivacy.buttonColor, primary);

  const primaryHover = mixHexOklab(primary, '#0F172A', 0.14);
  const primaryActive = mixHexOklab(primary, '#0F172A', 0.24);
  const primarySoft = hexToRgba(primary, 0.11);
  const primarySoftStrong = hexToRgba(primary, 0.19);
  const onPrimary = pickReadableText(primary);

  const accentSoft = hexToRgba(accent, 0.14);
  const onAccent = pickReadableText(accent);

  const sidebarLum = relativeLuminance(sidebarBg);
  const sidebarIsDark = sidebarLum < 0.35;
  const sidebarText = sidebarIsDark ? '#F8FAFC' : '#0F172A';
  const sidebarMuted = sidebarIsDark ? 'rgba(248, 250, 252, 0.66)' : '#64748B';
  const sidebarBorder = sidebarIsDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0';
  const sidebarHoverBg = sidebarIsDark ? 'rgba(255, 255, 255, 0.08)' : hexToRgba(primary, 0.07);
  const sidebarActiveBg = sidebarIsDark ? hexToRgba(primary, 0.26) : hexToRgba(primary, 0.12);

  // Pick sidebar active text ensuring crisp contrast
  const preferredHover = normalizeHex(config.palette.hoverText, sidebarIsDark ? '#FFFFFF' : primary);
  const sidebarActiveText =
    contrastRatio(sidebarBg, preferredHover) >= 3.2
      ? preferredHover
      : sidebarIsDark
        ? '#FFFFFF'
        : primary;

  const canvasIsDark = relativeLuminance(canvasBg) < 0.35;
  const surfaceBg = canvasIsDark ? mixHexOklab(canvasBg, '#FFFFFF', 0.08) : '#FFFFFF';
  const surfaceBorder = canvasIsDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0';
  const controlBg = canvasIsDark ? mixHexOklab(canvasBg, '#FFFFFF', 0.12) : '#FFFFFF';
  const controlHoverBg = canvasIsDark ? mixHexOklab(canvasBg, '#FFFFFF', 0.18) : '#F8FAFC';
  const controlBorder = canvasIsDark ? 'rgba(255, 255, 255, 0.16)' : '#CBD5E1';
  const focusRing = hexToRgba(primary, canvasIsDark ? 0.38 : 0.24);
  const textPrimary = canvasIsDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = canvasIsDark ? '#94A3B8' : '#64748B';

  const buttonBg = rawButton;
  const buttonHoverBg = mixHexOklab(rawButton, '#0F172A', 0.14);
  const buttonText = pickReadableText(buttonBg);

  // Build neutral-safe OKLAB gradients (never `in oklch` with neutrals)
  const angle = Math.max(0, Math.min(360, Math.round(config.gradient.angle)));
  const intensityMix =
    config.gradient.intensity === 'subtle'
      ? 0.25
      : config.gradient.intensity === 'vivid'
        ? 0
        : 0.1;

  const stop1 = intensityMix > 0 ? mixHexOklab(primary, '#0F172A', intensityMix * 0.5) : primary;
  const stopMid = config.gradient.useMidpoint ? midpoint : mixHexOklab(primary, accent, 0.5);
  const stop2 = intensityMix > 0 ? mixHexOklab(accent, '#0F172A', intensityMix * 0.4) : accent;
  const deepBase = mixHexOklab(primary, '#0B1120', 0.62);

  const linearStops = config.gradient.useMidpoint
    ? `${stop1}, ${stopMid} 52%, ${stop2}`
    : `${stop1}, ${stop2}`;

  const brandGradient = `linear-gradient(${angle}deg var(--ag-grad-space), ${linearStops})`;
  const buttonGradient = `linear-gradient(${angle}deg var(--ag-grad-space), ${buttonBg}, ${mixHexOklab(buttonBg, accent, 0.72)})`;

  const auroraMeshGradient = [
    `radial-gradient(62% 110% at 12% 18%, ${hexToRgba(primary, 0.92)} 0%, transparent 62%)`,
    `radial-gradient(58% 105% at 88% 22%, ${hexToRgba(accent, 0.85)} 0%, transparent 64%)`,
    `radial-gradient(65% 120% at 52% 95%, ${hexToRgba(stopMid, 0.78)} 0%, transparent 66%)`,
    `linear-gradient(${angle}deg var(--ag-grad-space), ${deepBase}, ${mixHexOklab(accent, '#090D1A', 0.58)})`,
  ].join(', ');

  let bannerGradient = brandGradient;
  let bannerStopsForContrast: string[] = [stop1, stop2];

  if (config.gradient.type === 'aurora' || config.welcomeBanner.design === 'aurora-mesh') {
    bannerGradient = auroraMeshGradient;
    bannerStopsForContrast = [deepBase, stop1, stopMid];
  } else if (config.gradient.type === 'radial') {
    bannerGradient = `radial-gradient(circle at 18% 20%, ${stop1}, ${stopMid} 54%, ${stop2})`;
    bannerStopsForContrast = [stop1, stopMid, stop2];
  } else if (config.gradient.type === 'duotone') {
    const soft2 = mixHexOklab(primary, '#0F172A', 0.35);
    bannerGradient = `linear-gradient(${angle}deg var(--ag-grad-space), ${primary}, ${soft2})`;
    bannerStopsForContrast = [primary, soft2];
  } else {
    bannerStopsForContrast = config.gradient.useMidpoint ? [stop1, stopMid, stop2] : [stop1, stop2];
  }

  if (config.welcomeBanner.design === 'midnight-grid') {
    const gridBg = '#0B1120';
    bannerGradient = `linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px) 0 0 / 24px 24px, radial-gradient(65% 120% at 85% 15%, ${hexToRgba(primary, 0.55)}, transparent 70%), linear-gradient(135deg var(--ag-grad-space), ${gridBg}, ${deepBase})`;
    bannerStopsForContrast = [gridBg, deepBase];
  } else if (config.welcomeBanner.design === 'soft-tint') {
    const softStart = mixHexOklab(primary, '#FFFFFF', 0.86);
    const softEnd = mixHexOklab(accent, '#FFFFFF', 0.88);
    bannerGradient = `linear-gradient(${angle}deg var(--ag-grad-space), ${softStart}, ${softEnd})`;
    bannerStopsForContrast = [softStart, softEnd];
  } else if (config.welcomeBanner.design === 'frosted-glass') {
    const glassA = mixHexOklab(primary, '#0F172A', 0.3);
    const glassB = mixHexOklab(accent, '#0F172A', 0.35);
    bannerGradient = `linear-gradient(${angle}deg var(--ag-grad-space), ${hexToRgba(glassA, 0.88)}, ${hexToRgba(glassB, 0.82)})`;
    bannerStopsForContrast = [glassA, glassB];
  } else if (config.welcomeBanner.design === 'waves') {
    bannerGradient = `radial-gradient(120% 85% at 15% 110%, ${hexToRgba(accent, 0.5)} 0%, transparent 55%), radial-gradient(110% 80% at 88% -10%, ${hexToRgba(stopMid, 0.55)} 0%, transparent 55%), linear-gradient(${angle}deg var(--ag-grad-space), ${stop1}, ${deepBase})`;
    bannerStopsForContrast = [stop1, deepBase];
  } else if (config.welcomeBanner.design === 'horizon') {
    bannerGradient = `linear-gradient(180deg var(--ag-grad-space), ${deepBase} 0%, ${stop1} 65%, ${stop2} 100%)`;
    bannerStopsForContrast = [deepBase, stop1, stop2];
  }

  const loginGradient =
    config.login.layout === 'obsidian-dark'
      ? `radial-gradient(60% 90% at 80% 15%, ${hexToRgba(primary, 0.42)}, transparent 65%), linear-gradient(145deg var(--ag-grad-space), #090D1A, #111827)`
      : auroraMeshGradient;

  const bannerContrast = pickReadableTextForStops(bannerStopsForContrast);
  const buttonContrastRatio = contrastRatio(buttonBg, buttonText);
  const sidebarContrastRatio = contrastRatio(sidebarBg, sidebarText);

  const stageColors = [0, 0.25, 0.5, 0.75, 1].map((t) => mixHexOklab(primary, accent, t));

  const radiusCard =
    config.layout.cornerRadius === 'sharp'
      ? '8px'
      : config.layout.cornerRadius === 'soft'
        ? '18px'
        : '13px';
  const radiusControl =
    config.layout.cornerRadius === 'sharp'
      ? '6px'
      : config.layout.cornerRadius === 'soft'
        ? '12px'
        : '9px';

  return {
    primary,
    primaryHover,
    primaryActive,
    primarySoft,
    primarySoftStrong,
    onPrimary,
    accent,
    accentSoft,
    onAccent,
    sidebarBg,
    sidebarIsDark,
    sidebarText,
    sidebarMuted,
    sidebarBorder,
    sidebarHoverBg,
    sidebarActiveBg,
    sidebarActiveText,
    canvasBg,
    canvasIsDark,
    surfaceBg,
    surfaceBorder,
    controlBg,
    controlHoverBg,
    controlBorder,
    focusRing,
    textPrimary,
    textSecondary,
    buttonBg,
    buttonHoverBg,
    buttonText,
    buttonGradient,
    brandGradient,
    bannerGradient,
    auroraMeshGradient,
    loginGradient,
    onBanner: bannerContrast.foreground,
    radiusCard,
    radiusControl,
    stageColors,
    contrastReport: {
      primaryButton: {
        ratio: buttonContrastRatio,
        passAA: buttonContrastRatio >= 4.5,
        passLarge: buttonContrastRatio >= 3,
        foreground: buttonText,
      },
      sidebarText: {
        ratio: sidebarContrastRatio,
        passAA: sidebarContrastRatio >= 4.5,
        passLarge: sidebarContrastRatio >= 3,
        foreground: sidebarIsDark ? '#FFFFFF' : '#0F172A',
      },
      bannerText: {
        ratio: bannerContrast.minRatio,
        passAA: bannerContrast.minRatio >= 4.5,
        passLarge: bannerContrast.minRatio >= 3,
        foreground: bannerContrast.foreground,
      },
    },
  };
}
