import { describe, expect, it } from 'vitest';
import { createDefaultThemeConfig } from '../schema';
import { computeThemeTokens } from '../colorEngine';
import { compileTheme, compileThemeBundle } from '../index';
import { GHL_SELECTORS, GHL_FLYOUT_SUBROUTES } from '../ghlSelectors';

describe('GHL selector registry', () => {
  it('defines classic, modern, and preview selector chains for all core parts', () => {
    expect(GHL_SELECTORS.sidebar.classic.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.sidebar.modern.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.sidebar.preview.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.piiTargets.classic.length).toBeGreaterThan(0);
    expect(Object.keys(GHL_FLYOUT_SUBROUTES).length).toBeGreaterThanOrEqual(6);
  });
});

describe('single-theme compiler', () => {
  it('scopes all production CSS under html[data-ag-theme="<id>"] and emits OKLAB @supports fallback', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'ad-ios-base';
    const out = compileTheme(cfg, { mode: 'production', compact: false });

    expect(out.css).toContain('html[data-ag-theme="ad-ios-base"]');
    expect(out.css).toContain('@supports (background: linear-gradient(in oklab, white, black))');
    expect(out.css).toContain('@import url(');
    expect(out.css).not.toContain('in oklch');
    expect(out.stats.themeCount).toBe(1);
    expect(out.stats.cssBytes).toBeGreaterThan(500);
    expect(out.stats.jsBytes).toBeGreaterThan(500);
  });

  it('auto-scopes Custom CSS Override when scopeToTheme is true and keeps global when false', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'clinic-pro';
    cfg.customCss = {
      code: '.custom-card { border-radius: 20px; }',
      scopeToTheme: true,
    };
    const scopedOut = compileTheme(cfg, { mode: 'production' });
    expect(scopedOut.css).toContain('html[data-ag-theme="clinic-pro"] {\n  .custom-card { border-radius: 20px; }\n}');

    cfg.customCss.scopeToTheme = false;
    const globalOut = compileTheme(cfg, { mode: 'production' });
    expect(globalOut.css).toContain('/* Global Custom CSS Override');
    expect(globalOut.css).toContain('.custom-card { border-radius: 20px; }');
    expect(globalOut.css).not.toContain('html[data-ag-theme="clinic-pro"] {\n  .custom-card');
  });

  it('produces syntactically valid JS (formatted & compact) even with quotes, backticks, newlines, and </script>', () => {
    const cfg = createDefaultThemeConfig();
    cfg.brand.name = `O'Connor "Growth" </script> \`Agency\``;
    cfg.welcomeBanner.subtitle = `Line 1\nLine 2 </script> {agency}`;
    cfg.login.headline = `Sign in to "O'Connor" <script>alert(1)</script>`;

    const formatted = compileTheme(cfg, { mode: 'production', compact: false });
    const compact = compileTheme(cfg, { mode: 'production', compact: true });

    expect(formatted.js).not.toContain('</script>');
    expect(compact.js).not.toContain('</script>');
    expect(formatted.js).toContain('__ADIOS_THEME_CONTROLLER__');
    expect(formatted.js).toContain('adios_debug');
    expect(formatted.js).toContain('diagnose');

    expect(() => new Function(formatted.js)).not.toThrow();
    expect(() => new Function(compact.js)).not.toThrow();
  });
});

describe('multi-theme bundle compiler', () => {
  it('compiles 1 All Sub-Accounts base theme + 2 Single Location themes with deduplicated fonts and isolated namespaces', () => {
    const base = createDefaultThemeConfig();
    base.id = 'agency-default';
    base.name = 'Agency Default';
    base.targeting.mode = 'all';
    base.fontId = 'plus-jakarta-sans';

    const clientA = createDefaultThemeConfig();
    clientA.id = 'dental-vip';
    clientA.name = 'Dental VIP';
    clientA.targeting.mode = 'single';
    clientA.targeting.locationId = 'LOC_DENTAL_01';
    clientA.palette.primary = '#059669';
    clientA.fontId = 'plus-jakarta-sans';

    const clientB = createDefaultThemeConfig();
    clientB.id = 'solar-co';
    clientB.name = 'Solar Co';
    clientB.targeting.mode = 'single';
    clientB.targeting.locationId = 'LOC_SOLAR_02';
    clientB.palette.primary = '#EA580C';
    clientB.fontId = 'sora';

    const bundle = compileThemeBundle([base, clientA, clientB], { compact: false });
    expect(bundle.stats.themeCount).toBe(3);

    // Font @import for plus-jakarta-sans should appear only ONCE (deduplicated)
    const jakartaMatches = bundle.css.match(/Plus\+Jakarta\+Sans/g) ?? [];
    expect(jakartaMatches.length).toBe(1);
    expect(bundle.css).toContain('Sora');

    // All 3 namespaces present
    expect(bundle.css).toContain('html[data-ag-theme="agency-default"]');
    expect(bundle.css).toContain('html[data-ag-theme="dental-vip"]');
    expect(bundle.css).toContain('html[data-ag-theme="solar-co"]');

    // JS embeds all 3 and parses cleanly
    expect(bundle.js).toContain('LOC_DENTAL_01');
    expect(bundle.js).toContain('LOC_SOLAR_02');
    expect(() => new Function(bundle.js)).not.toThrow();
  });

  it('produces preview-mode CSS using semantic data-ghl-part selectors', () => {
    const cfg = createDefaultThemeConfig();
    const tokens = computeThemeTokens(cfg);
    const out = compileTheme(cfg, { mode: 'preview' });
    expect(out.css).toContain('[data-ghl-part="sidebar"]');
    expect(out.css).toContain(tokens.primary);
  });
});
