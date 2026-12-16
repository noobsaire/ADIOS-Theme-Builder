import { describe, expect, it } from 'vitest';
import { createDefaultThemeConfig } from '../schema';
import { computeThemeTokens } from '../colorEngine';
import {
  buildLoaderSnippet,
  compileHostedScript,
  compileTheme,
  compileThemeBundle,
} from '../index';
import { GHL_SELECTORS, GHL_FLYOUT_SUBROUTES, GHL_MENU_ID_MAP } from '../ghlSelectors';

describe('GHL selector registry', () => {
  it('defines classic, modern, and preview selector chains for all core parts', () => {
    expect(GHL_SELECTORS.sidebar.classic.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.sidebar.modern.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.sidebar.preview.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.piiTargets.classic.length).toBeGreaterThan(0);
    expect(Object.keys(GHL_FLYOUT_SUBROUTES).length).toBeGreaterThanOrEqual(6);
  });

  it('scopes sidebar selectors accurately without polluting bare .sidebar-v2-location wrapper', () => {
    expect(GHL_SELECTORS.sidebar.classic).not.toContain('.sidebar-v2-location');
    expect(GHL_SELECTORS.sidebar.classic).toContain('#sidebar-v2 .default-bg-color');
    expect(GHL_SELECTORS.sidebar.classic).toContain('.sidebar-v2-location #sidebar-v2');
    expect(GHL_SELECTORS.sidebar.classic).toContain('.sidebar-v2-agency #sidebar-v2');
    expect(GHL_SELECTORS.navItemText.classic.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.sidebarControls.classic.length).toBeGreaterThan(0);
    expect(GHL_MENU_ID_MAP.launchpad).toContain('sb_launchpad');
    expect(GHL_MENU_ID_MAP.contacts).toContain('sb_contacts');
    expect(GHL_MENU_ID_MAP.settings).toContain('sb_settings');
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

describe('hosted JS compiler and loader snippet', () => {
  it('bundles CSS + fonts + runtime JS into one self-contained valid script with safe escaping', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'agency-main';
    cfg.name = 'Agency Main';
    cfg.customCss = {
      code: '.note::after { content: "</style></script>"; }',
      scopeToTheme: true,
    };

    const res = compileHostedScript([cfg], { slug: 'Agency Main!' });
    expect(res.slug).toBe('agency-main');
    expect(res.filename).toBe('agency-main.js');
    expect(res.targetSummary).toBe('All Sub-Accounts');
    expect(res.hostedJs).toContain('adios-hosted-css-agency-main');
    expect(res.hostedJs).toContain('__ADIOS_THEME_CONTROLLER__');
    expect(res.hostedJs).not.toContain('</script>');
    expect(res.hostedJs).not.toContain('</style>');
    expect(() => new Function(res.hostedJs)).not.toThrow();
  });

  it('applies targetOverrideLocationId and extracts Location ID from a full GHL URL', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'vip-client';
    const res = compileHostedScript([cfg], {
      slug: 'vip-client',
      targetOverrideLocationId: 'https://app.gohighlevel.com/v2/location/LocXYZ98765/dashboard',
    });

    expect(res.locationId).toBe('LocXYZ98765');
    expect(res.targetSummary).toBe('Location ID: LocXYZ98765');
    expect(res.hostedJs).toContain('LocXYZ98765');
    expect(() => new Function(res.hostedJs)).not.toThrow();
  });

  it('compiles a multi-theme bundle into one hosted JS file with target summary', () => {
    const base = createDefaultThemeConfig();
    base.id = 'base-all';
    base.targeting.mode = 'all';

    const override = createDefaultThemeConfig();
    override.id = 'sub-one';
    override.targeting.mode = 'single';
    override.targeting.locationId = 'SUB_LOC_1';

    const res = compileHostedScript([base, override], { slug: 'agency-suite', compact: true });
    expect(res.targetSummary).toBe('Multi-Theme Bundle (1 base, 1 location override)');
    expect(res.hostedJs).toContain('base-all');
    expect(res.hostedJs).toContain('sub-one');
    expect(res.hostedJs).toContain('SUB_LOC_1');
    expect(() => new Function(res.hostedJs)).not.toThrow();
  });

  it('builds valid GHL Custom JS and HTML tag loader snippets with defer', () => {
    const ghlJs = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com/',
      slug: 'client-portal',
      targetSummary: 'Location ID: ABC123',
      style: 'ghl-js',
    });
    expect(ghlJs).toContain('https://themes.ad-ios.com/scripts/client-portal.js');
    expect(ghlJs).toContain('Target: Location ID: ABC123');
    expect(ghlJs).toContain('s.defer = true');
    expect(() => new Function(ghlJs)).not.toThrow();

    const htmlTag = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'client-portal',
      style: 'html-tag',
    });
    expect(htmlTag).toBe('<script src="https://themes.ad-ios.com/scripts/client-portal.js" defer></script>');
  });
});

describe('GHL v2 layout fixes and AppUtils SPA integration', () => {
  it('styles light sidebar .nav-title text, nav icons (excluding agency logo), and switcher/search controls', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'light-sidebar-test';
    cfg.palette.sidebarBg = '#FFFFFF';
    const out = compileTheme(cfg, { mode: 'production', compact: false });

    expect(out.css).toContain('.nav-title');
    expect(out.css).toContain('var(--ag-sidebar-text)');
    expect(out.css).toContain('#sidebar-v2 nav a img');
    expect(out.css).toContain('brightness(0) saturate(100%)');
    expect(out.css).toContain('#sidebar-v2 nav a svg');
    expect(out.css).not.toMatch(/#sidebar-v2\s+img\b/);
    expect(out.css).toContain('#location-switcher-sidbar-v2');
    expect(out.css).toContain('#globalSearchOpener');
  });

  it('styles dark sidebar nav icons with white-invert filter and translucent controls', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'dark-sidebar-test';
    cfg.palette.sidebarBg = '#0F172A';
    const out = compileTheme(cfg, { mode: 'production', compact: false });

    expect(out.css).toContain('brightness(0) invert(1)');
    expect(out.css).toContain('#location-switcher-sidbar-v2');
    expect(out.css).toContain('rgba(255, 255, 255, 0.08)');
  });

  it('emits full horizontal top-bar layout and main content offset rules when navMode is topbar', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'topbar-test';
    cfg.layout.navMode = 'topbar';
    const out = compileTheme(cfg, { mode: 'production', compact: false });

    expect(out.css).toContain('.hl_nav-header > nav');
    expect(out.css).toContain('flex-direction: row !important');
    expect(out.css).toContain('.hl_wrapper');
    expect(out.css).toContain('.hl_header');
    expect(out.css).toContain('padding-top: 58px !important');
  });

  it('integrates official GHL AppUtils lifecycle, routing, storage, location tagging, and safe DOM injection', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'apputils-test';
    const formatted = compileTheme(cfg, { mode: 'production', compact: false });
    const compact = compileTheme(cfg, { mode: 'production', compact: true });

    expect(formatted.js).toContain("window.addEventListener('routeLoaded'");
    expect(formatted.js).toContain("window.addEventListener('routeChangeEvent'");
    expect(formatted.js).toContain("document.addEventListener('routeChangeEvent'");
    expect(formatted.js).toContain('RouteHelper');
    expect(formatted.js).toContain('getCurrentRoute');
    expect(formatted.js).toContain('getCurrentLocation');
    expect(formatted.js).toContain('getCurrentUser');
    expect(formatted.js).toContain('StoreEvents');
    expect(formatted.js).toContain('adios_privacy_blur');
    expect(formatted.js).toContain('data-ghl-location-id');
    expect(formatted.js).toContain('data-custom-injected');
    expect(formatted.js).toContain('.nav-title');
    expect(formatted.js).toContain('#template-power-dialer');
    expect(formatted.js).toContain('host.insertBefore(btn, host.firstChild)');

    expect(() => new Function(formatted.js)).not.toThrow();
    expect(() => new Function(compact.js)).not.toThrow();
  });

  it('targets HighRise (.hr-*) and Switchyard (.pmd-app/.app-shell) New UI selectors and prevents logo pollution', () => {
    expect(GHL_SELECTORS.cardSurface.modern).toContain('.hr-card');
    expect(GHL_SELECTORS.primaryButton.modern).toContain('.hr-button--primary-type');
    expect(GHL_SELECTORS.primaryButton.modern).toContain('.hr-button--primary');
    expect(GHL_SELECTORS.primaryButton.classic).toContain('.btn.btn-primary:not(.btn-circle)');
    expect(GHL_SELECTORS.dashboardMain.modern).toContain('#location-dashboard');
    expect(GHL_SELECTORS.dashboardMain.modern).toContain('.hr-wrapper-container');
    expect(GHL_SELECTORS.opportunitiesBoard.modern).toContain('.crm-opportunities-board');
    expect(GHL_SELECTORS.opportunityStageHeader.modern).toContain('.crm-opportunities-stage-header');
    expect(GHL_SELECTORS.opportunityCard.modern).toContain('.crm-opportunities-card');
    expect(GHL_SELECTORS.piiTargets.modern).toContain('a[data-tour="opp-card-name"]');
    expect(GHL_MENU_ID_MAP['ai-agents']).toContain('sb_vibe');

    const cfg = createDefaultThemeConfig();
    cfg.id = 'new-ui-test';
    const out = compileTheme(cfg, { mode: 'production', compact: false });

    expect(out.css).toContain('--app-shell-page: var(--ag-canvas-bg)');
    expect(out.css).toContain('--app-shell-surface: var(--ag-surface-bg)');
    expect(out.css).toContain('--app-shell-ring: var(--ag-surface-border)');
    expect(out.css).toContain('--app-shell-brand: var(--ag-primary)');
    expect(out.css).toContain('.grid-stack-item-content:has(> .hr-card)');
    expect(out.css).toContain('.hr-button--primary-type .hr-button__border');
    expect(out.css).toContain('.crm-opportunities-board > .stage-column-transition:nth-child(5n+1) .crm-opportunities-stage-header');
    expect(out.css).toContain('var(--ag-stage-5)');
    expect(out.css).toContain('#location-switcher-sidbar-v2 svg path[stroke]');
    expect(out.css).toContain('#location-switcher-sidbar-v2 svg rect[fill="#fff"]');
    expect(out.css).toContain('background-color: transparent !important');
    expect(out.css).toContain('scrollbar-width: thin');
    expect(out.css).toContain('linear-gradient(145deg,');
    expect(out.css).toContain('#sidebar-v2 a#sb_dashboard:has(> img)::before');
    expect(out.css).toContain('background: transparent !important');
    expect(out.css).toContain('filter: brightness(0) invert(1) !important');
    expect(out.css).not.toMatch(/#sidebar-v2\s+img\b/);
    expect(GHL_SELECTORS.sidebarNavList.classic).not.toContain('#sidebar-v2 .lead-connector');
  });

  it('emits solid tiles icon styling when iconStyle is tiles and fixes sidebar ordering & welcome banner parity in JS', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'tiles-and-banner-test';
    cfg.menuStyle.iconStyle = 'tiles';
    const out = compileTheme(cfg, { mode: 'production', compact: false });
    const compact = compileTheme(cfg, { mode: 'production', compact: true });
    const hosted = compileHostedScript([cfg], { slug: 'tiles-and-banner-test', compact: true });

    expect(out.css).toContain('background: var(--ag-primary) !important');
    expect(out.css).toContain('#sidebar-v2 a#sb_dashboard:has(> img)::before');
    expect(out.css).not.toContain('linear-gradient(145deg, var(--ag-primary)');

    expect(out.js).toContain('.pmd-app, .app-shell, .hr-wrapper-container');
    expect(out.js).toContain("child.id === 'sb_ask-ai'");
    expect(out.js).toContain('String(100 + c)');
    expect(out.js).toContain('data-ag-banner-link');
    expect(out.js).toContain('contacts/smart_list/All');
    expect(out.js).toContain('opportunities/list');
    expect(out.js).toContain('sanitizeBannerPhotoUrl');
    expect(out.js).toContain('margin:12px 16px 14px;');
    expect(out.js).toContain("document.getElementById('app') || document.body");
    expect(out.js).toContain('adios_active_theme_');

    expect(() => new Function(out.js)).not.toThrow();
    expect(() => new Function(compact.js)).not.toThrow();
    expect(() => new Function(hosted.hostedJs)).not.toThrow();
  });

  it('produces standalone @import-free hostedCss, 0ms localStorage cache loader, and fast CSS/preload snippets', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'fast-load-test';
    const res = compileHostedScript([cfg], { slug: 'fast-load-test', compact: true });

    expect(res.cssFilename).toBe('fast-load-test.css');
    expect(res.hostedCss.length).toBeGreaterThan(200);
    expect(res.hostedCss).not.toContain('@import');
    expect(res.hostedJs).toContain('adios_theme_cache_fast-load-test');
    expect(res.hostedJs).toContain('fonts.googleapis.com');
    expect(res.hostedJs).toContain('preconnect');
    expect(() => new Function(res.hostedJs)).not.toThrow();

    const ghlJs = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'fast-load-test',
      style: 'ghl-js',
    });
    expect(ghlJs).toContain('adios_theme_cache_fast-load-test');
    expect(ghlJs).toContain('adios_active_theme_');
    expect(ghlJs).toContain('preconnect');
    expect(() => new Function(ghlJs)).not.toThrow();

    const cssImport = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'fast-load-test',
      style: 'css-import',
      version: 1700000000,
    });
    expect(cssImport).toContain('@import url("https://themes.ad-ios.com/scripts/fast-load-test.css?v=1700000000");');

    const fastHead = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'fast-load-test',
      style: 'fast-head',
      version: 1700000000,
    });
    expect(fastHead).toContain('rel="preconnect"');
    expect(fastHead).toContain('rel="preload" href="https://themes.ad-ios.com/scripts/fast-load-test.css?v=1700000000" as="style"');
    expect(fastHead).toContain('rel="preload" href="https://themes.ad-ios.com/scripts/fast-load-test.js?v=1700000000" as="script"');
  });
});
