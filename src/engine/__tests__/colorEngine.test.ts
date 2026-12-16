import { describe, expect, it } from 'vitest';
import { createDefaultThemeConfig } from '../schema';
import {
  computeThemeTokens,
  contrastRatio,
  deriveHarmonizedPalette,
  hexToRgb,
  mixHexOklab,
  normalizeHex,
  pickReadableText,
  pickReadableTextForStops,
} from '../colorEngine';

describe('colorEngine', () => {
  it('normalizes 3-char, 6-char, unprefixed, and partial/invalid hex inputs safely', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('1a2b3c')).toBe('#1A2B3C');
    expect(normalizeHex('#12', '#4F46E5')).toBe('#4F46E5');
    expect(normalizeHex('not-a-hex', '#0F172A')).toBe('#0F172A');
  });

  it('adapts dark and light sidebars with WCAG AA text contrast', () => {
    const darkCfg = createDefaultThemeConfig();
    darkCfg.palette.sidebarBg = '#0F172A';
    const darkTokens = computeThemeTokens(darkCfg);
    expect(darkTokens.sidebarIsDark).toBe(true);
    expect(darkTokens.contrastReport.sidebarText.ratio).toBeGreaterThanOrEqual(4.5);
    expect(darkTokens.contrastReport.sidebarText.passAA).toBe(true);

    const lightCfg = createDefaultThemeConfig();
    lightCfg.palette.sidebarBg = '#FFFFFF';
    const lightTokens = computeThemeTokens(lightCfg);
    expect(lightTokens.sidebarIsDark).toBe(false);
    expect(lightTokens.contrastReport.sidebarText.ratio).toBeGreaterThanOrEqual(4.5);
    expect(lightTokens.contrastReport.sidebarText.passAA).toBe(true);
  });

  it('picks dark text on bright yellow/cyan primaries and passes WCAG AA', () => {
    expect(pickReadableText('#FACC15')).toBe('#0F172A');
    expect(contrastRatio('#FACC15', '#0F172A')).toBeGreaterThanOrEqual(4.5);

    const cfg = createDefaultThemeConfig();
    cfg.palette.primary = '#FACC15';
    const tokens = computeThemeTokens(cfg);
    expect(tokens.onPrimary).toBe('#0F172A');
    expect(tokens.contrastReport.primaryButton.passAA).toBe(true);
  });

  it('evaluates contrast across ALL stops of a multi-stop gradient', () => {
    const res = pickReadableTextForStops(['#1E1B4B', '#4F46E5', '#0E7490']);
    expect(res.foreground).toBe('#FFFFFF');
    expect(res.minRatio).toBeGreaterThanOrEqual(4.5);

    const brightRes = pickReadableTextForStops(['#FEF08A', '#FDE047', '#FACC15']);
    expect(brightRes.foreground).toBe('#0F172A');
    expect(brightRes.minRatio).toBeGreaterThanOrEqual(4.5);
  });

  it('mixes cool slate with white in OKLAB without magenta/pink hue drift', () => {
    const mixed = mixHexOklab('#64748B', '#FFFFFF', 0.5);
    const { r, g, b } = hexToRgb(mixed);
    // Cool slate mixed with white must stay cool/neutral (r <= g <= b, never reddish r > b)
    expect(r).toBeLessThanOrEqual(b);
    expect(r).toBeGreaterThan(130);
    expect(b).toBeLessThan(240);
  });

  it('generates neutral-safe gradients using var(--ag-grad-space) and never in oklch', () => {
    const cfg = createDefaultThemeConfig();
    const tokens = computeThemeTokens(cfg);
    expect(tokens.brandGradient).toContain('var(--ag-grad-space)');
    expect(tokens.brandGradient).not.toContain('in oklch');
    expect(tokens.bannerGradient).not.toContain('in oklch');
    expect(tokens.stageColors.length).toBe(5);
  });

  it('derives a harmonized palette with valid 6-char hex codes', () => {
    const h = deriveHarmonizedPalette('#4F46E5');
    expect(h.accent).toMatch(/^#[0-9A-F]{6}$/);
    expect(h.hoverText).toMatch(/^#[0-9A-F]{6}$/);
    expect(h.midpoint).toMatch(/^#[0-9A-F]{6}$/);
  });
});
