import { describe, expect, it, vi } from 'vitest';
import { createDefaultAgencyConfig, createDefaultThemeConfig } from '../schema';
import { computeThemeTokens } from '../colorEngine';
import {
  buildLoaderSnippet,
  buildRuntimeThemePayload,
  compileAgencyBundle,
  compileHostedScript,
  compileTheme,
  compileThemeBundle,
  sha256Hex,
  shortContentHash,
} from '../index';
import {
  GHL_SELECTORS,
  GHL_FLYOUT_SUBROUTES,
  GHL_MENU_ID_MAP,
  type GhlPartKey,
} from '../ghlSelectors';

const CLASSIC_FIXTURES = import.meta.glob<string>('../../../fixtures/classic/*.html', {
  eager: true,
  query: '?raw',
  import: 'default',
});

const DIAGNOSTICS_CAPTURES = import.meta.glob<{
  selectorAudit: Record<string, Record<string, number>>;
}>('../../../diagnostics/*.json', {
  eager: true,
  import: 'default',
});

describe('GHL selector registry', () => {
  it('defines shell and surfaces selector chains with zero preview or New-UI-only selectors', () => {
    expect(GHL_SELECTORS.sidebar.shell.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.cardSurface.surfaces.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.piiTargets.shell.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.piiTargets.surfaces.length).toBeGreaterThan(0);
    expect(Object.keys(GHL_FLYOUT_SUBROUTES).length).toBeGreaterThanOrEqual(6);

    for (const entry of Object.values(GHL_SELECTORS)) {
      expect('preview' in entry).toBe(false);
      const prod = [...entry.shell, ...entry.surfaces];
      expect(prod.length).toBeGreaterThan(0);
      for (const sel of prod) {
        expect(sel).not.toMatch(/\[data-testid=/);
        expect(sel).not.toMatch(/\.v2-/);
        expect(sel).not.toMatch(/\.hl-v2-/);
      }
    }
  });

  it('scopes Classic shell selectors accurately without polluting bare .sidebar-v2-location wrapper', () => {
    expect(GHL_SELECTORS.sidebar.shell).not.toContain('.sidebar-v2-location');
    expect(GHL_SELECTORS.sidebar.shell).toContain('#sidebar-v2');
    expect(GHL_SELECTORS.sidebar.shell).toContain('#sidebar-v2.default-bg-color');
    expect(GHL_SELECTORS.sidebar.shell).toContain('.sidebar-v2-location #sidebar-v2');
    expect(GHL_SELECTORS.navItemText.shell.length).toBeGreaterThan(0);
    expect(GHL_SELECTORS.sidebarControls.shell.length).toBeGreaterThan(0);
    expect(GHL_MENU_ID_MAP.launchpad).toContain('sb_launchpad');
    expect(GHL_MENU_ID_MAP.contacts).toContain('sb_contacts');
    expect(GHL_MENU_ID_MAP.settings).toContain('sb_settings');
  });

  it('narrows dashboardMain to .pmd-app__side-dock-main-surface + #location-dashboard and proves .hr-wrapper-container over-applies on fixtures', () => {
    expect(GHL_SELECTORS.dashboardMain.shell).toEqual(['.pmd-app__side-dock-main-surface']);
    expect(GHL_SELECTORS.dashboardMain.surfaces).toEqual(['#location-dashboard']);

    // Prove on captured fixtures that .hr-wrapper-container matches non-canvas widgets/modals
    const dashboardHtml = CLASSIC_FIXTURES['../../../fixtures/classic/dashboard.html'];
    const calendarsHtml = CLASSIC_FIXTURES['../../../fixtures/classic/calendars.html'];
    const conversationsHtml = CLASSIC_FIXTURES['../../../fixtures/classic/conversations.html'];

    expect(dashboardHtml).toMatch(/id="send-review-request-modal-container"[^>]*>\s*<div[^>]*class="[^"]*hr-wrapper-container/);
    expect(dashboardHtml).toMatch(/id="template-power-dialer"[^>]*>\s*<div[^>]*class="[^"]*hr-wrapper-container/);
    expect(calendarsHtml).toMatch(/id="CalendarOnboardingChat"[\s\S]{0,120}hr-wrapper-container/);
    expect(conversationsHtml).toMatch(/id="contacts-highrise-right-side-bar-wrapper"/);
    expect(conversationsHtml).toMatch(/class="[^"]*hr-wrapper-container[^"]*"[^>]*id="contacts-highrise-right-side-bar-wrapper"/);
  });

  it('retains matches for every previously matching part across all 12 audited GHL diagnostics captures', () => {
    const entries = Object.entries(DIAGNOSTICS_CAPTURES).sort(([a], [b]) => a.localeCompare(b));
    expect(entries.length).toBe(12);

    const intentionallyNarrowed = new Set([
      '.hr-wrapper-container',
      '.hl_wrapper',
      '#dashboard-wrapper',
      '.location-dashboard-wrapper',
    ]);

    for (const [file, data] of entries) {
      for (const [partKey, counts] of Object.entries(data.selectorAudit)) {
        const entry = GHL_SELECTORS[partKey as GhlPartKey];
        const trimmedSet = new Set([...entry.shell, ...entry.surfaces]);

        const prevMatched = Object.entries(counts).filter(([, c]) => c > 0);
        const nowMatched = prevMatched.filter(([sel]) => trimmedSet.has(sel));

        // No part that previously matched on a screen may drop to 0 matches
        if (prevMatched.length > 0) {
          expect(nowMatched.length, `${file} :: ${partKey}`).toBeGreaterThan(0);
        }

        // Every verified selector from non-dashboardMain parts must still be present
        for (const [sel] of prevMatched) {
          if (partKey === 'dashboardMain' && intentionallyNarrowed.has(sel)) continue;
          expect(trimmedSet.has(sel), `${file} :: ${partKey} lost ${sel}`).toBe(true);
        }
      }
    }
  });
});

describe('single-theme compiler', () => {
  it('scopes all production CSS under html[data-ag-theme="<id>"] and emits OKLAB @supports fallback', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'ad-ios-base';
    const out = compileTheme(cfg, { compact: false });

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
    const scopedOut = compileTheme(cfg);
    expect(scopedOut.css).toContain('html[data-ag-theme="clinic-pro"] {\n  .custom-card { border-radius: 20px; }\n}');

    cfg.customCss.scopeToTheme = false;
    const globalOut = compileTheme(cfg);
    expect(globalOut.css).toContain('/* Global Custom CSS Override');
    expect(globalOut.css).toContain('.custom-card { border-radius: 20px; }');
    expect(globalOut.css).not.toContain('html[data-ag-theme="clinic-pro"] {\n  .custom-card');
  });

  it('produces syntactically valid JS (formatted & compact) even with quotes, backticks, newlines, and </script>', () => {
    const cfg = createDefaultThemeConfig();
    cfg.brand.name = `O'Connor "Growth" </script> \`Agency\``;
    cfg.welcomeBanner.subtitle = `Line 1\nLine 2 </script> {agency}`;
    cfg.login.headline = `Sign in to "O'Connor" <script>alert(1)</script>`;

    const formatted = compileTheme(cfg, { compact: false });
    const compact = compileTheme(cfg, { compact: true });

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
  it('keeps global custom CSS before later themes’ structural rules', () => {
    const base = createDefaultThemeConfig();
    base.id = 'global-base';
    base.customCss = { code: 'body { background-color: hotpink !important; }', scopeToTheme: false };

    const location = createDefaultThemeConfig();
    location.id = 'global-location';

    const css = compileThemeBundle([base, location]).css;
    const globalOverrideIndex = css.indexOf('body { background-color: hotpink !important; }');
    const laterThemeStructuralIndex = css.indexOf('html[data-ag-theme="global-location"] body,');

    expect(globalOverrideIndex).toBeGreaterThan(-1);
    expect(laterThemeStructuralIndex).toBeGreaterThan(globalOverrideIndex);
  });

  it('emits shared structural rules once while keeping theme tokens and feature overrides isolated', () => {
    const base = createDefaultThemeConfig();
    base.id = 'shared-base';
    base.name = 'Shared Base';
    base.fontId = 'inter';
    base.menuStyle.iconStyle = 'brand';
    base.customCss.code = '.base-only { color: red; }';

    const location = createDefaultThemeConfig();
    location.id = 'shared-location';
    location.name = 'Shared Location';
    location.fontId = 'sora';
    location.palette.primary = '#059669';
    location.menuStyle.iconStyle = 'tiles';
    location.customCss.code = '.location-only { color: blue; }';

    const bundle = compileThemeBundle([base, location]);

    expect(bundle.css.match(/\) body,/g)).toHaveLength(1);
    expect(bundle.css).toContain(':is(html[data-ag-theme="shared-base"], html[data-ag-theme="shared-location"])');
    expect(bundle.css.match(/--ag-primary:/g)).toHaveLength(2);
    expect(bundle.css).toContain('@import url(');
    expect(bundle.css).toContain('fonts.googleapis.com/css2?family=Sora');
    expect(bundle.css).toContain('html[data-ag-theme="shared-base"] #sidebar-v2 nav a i');
    expect(bundle.css).toContain('html[data-ag-theme="shared-location"] #sidebar-v2 nav a:has(> img)::before');
    expect(bundle.css).toContain('html[data-ag-theme="shared-base"] {\n  .base-only { color: red; }\n}');
    expect(bundle.css).toContain('html[data-ag-theme="shared-location"] {\n  .location-only { color: blue; }\n}');
  });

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

  it('compiles production GHL selectors unconditionally without synthetic data-ghl-part selectors', () => {
    const cfg = createDefaultThemeConfig();
    const tokens = computeThemeTokens(cfg);
    const out = compileTheme(cfg);
    expect(out.css).toContain('#sidebar-v2');
    expect(out.css).toContain('.hr-card');
    expect(out.css).toContain('.hr-button--primary');
    expect(out.css).toContain('.pmd-app__side-dock-main-surface');
    expect(out.css).toContain(tokens.primary);
    expect(out.css).not.toContain('data-ghl-part');
    expect(out.js.length).toBeGreaterThan(0);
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
    expect(res.runtimeFilename).toMatch(/^agency-main\.runtime\.[a-f0-9]{12}\.js$/);
    expect(res.targetSummary).toBe('All Sub-Accounts');
    expect(res.themeAssets).toHaveLength(1);
    expect(res.themeAssets[0].cssFilename).toMatch(/^agency-main\.agency-main\.[a-f0-9]{12}\.css$/);
    expect(res.themeAssets[0].css).toContain('html[data-ag-theme="agency-main"]');
    expect(res.runtimeJs).toContain('__ADIOS_THEME_CONTROLLER__');
    expect(res.runtimeJs).not.toContain('html[data-ag-theme="agency-main"]');
    expect(res.runtimeJs).not.toContain('</script>');
    expect(res.loaderJs).toContain(res.runtimeFilename);
    expect(res.loaderJs).not.toContain('</script>');
    expect(() => new Function(res.loaderJs)).not.toThrow();
    expect(() => new Function(res.runtimeJs)).not.toThrow();

    // Verify pure-TS SHA-256 against official NIST SHA-256 vectors and determinism
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('The quick brown fox jumps over the lazy dog')).toBe(
      'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592'
    );
    expect(shortContentHash(res.themeAssets[0].css)).toBe(res.themeAssets[0].cssHash);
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
    expect(res.runtimeJs).toContain('LocXYZ98765');
    expect(() => new Function(res.loaderJs)).not.toThrow();
    expect(() => new Function(res.runtimeJs)).not.toThrow();
  });

  it('compiles a multi-theme bundle into split JS-only runtime and per-theme hashed CSS files', () => {
    const base = createDefaultThemeConfig();
    base.id = 'base-all';
    base.targeting.mode = 'all';

    const override = createDefaultThemeConfig();
    override.id = 'sub-one';
    override.targeting.mode = 'single';
    override.targeting.locationId = 'SUB_LOC_1';

    const res = compileHostedScript([base, override], { slug: 'agency-suite', compact: true });
    expect(res.targetSummary).toBe('Multi-Theme Bundle (1 base, 1 location override)');
    expect(res.themeAssets).toHaveLength(2);
    expect(res.themeAssets.map((t) => t.key)).toEqual(['base-all', 'sub-one']);
    expect(res.runtimeJs).toContain('base-all');
    expect(res.runtimeJs).toContain('sub-one');
    expect(res.runtimeJs).toContain('SUB_LOC_1');
    expect(res.runtimeJs).not.toContain('--ag-sidebar-bg:');
    expect(() => new Function(res.loaderJs)).not.toThrow();
    expect(() => new Function(res.runtimeJs)).not.toThrow();
  });

  it('builds valid GHL Custom JS, 2-Line Split, and HTML tag loader snippets without minute cache-busters', () => {
    const ghlJs = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com/',
      slug: 'client-portal',
      targetSummary: 'Location ID: ABC123',
      style: 'ghl-js',
    });
    expect(ghlJs).toContain('https://themes.ad-ios.com/scripts/client-portal.js');
    expect(ghlJs).toContain('Target: Location ID: ABC123');
    expect(ghlJs).toContain('s.defer = true');
    expect(ghlJs).not.toContain('Date.now()');
    expect(ghlJs).toContain('adios_theme_cache_client-portal_');
    expect(() => new Function(ghlJs)).not.toThrow();

    const splitJs = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'client-portal',
      style: 'split-js',
    });
    expect(splitJs).toContain("s.setAttribute('data-css-mode', 'external')");
    expect(splitJs).not.toContain('localStorage');
    expect(splitJs).not.toContain('Date.now()');
    expect(() => new Function(splitJs)).not.toThrow();

    const htmlTag = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'client-portal',
      style: 'html-tag',
    });
    expect(htmlTag).toBe('<script src="https://themes.ad-ios.com/scripts/client-portal.js" fetchpriority="high" defer></script>');
  });
});

describe('GHL v2 layout fixes and AppUtils SPA integration', () => {
  it('styles light sidebar .nav-title text, nav icons (excluding agency logo), and switcher/search controls', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'light-sidebar-test';
    cfg.palette.sidebarBg = '#FFFFFF';
    const out = compileTheme(cfg, { compact: false });

    expect(out.css).toContain('.nav-title');
    expect(out.css).toContain('var(--ag-sidebar-text)');
    expect(out.css).toContain('#sidebar-v2 nav a img');
    expect(out.css).toContain('brightness(0) saturate(100%)');
    expect(out.css).toContain('#sidebar-v2 nav a i');
    expect(out.css).not.toContain('#sidebar-v2 nav a svg');
    expect(out.css).not.toContain('.sidebar-image-icon');
    expect(out.css).not.toMatch(/#sidebar-v2\s+img\b/);
    expect(out.css).toContain('#location-switcher-sidbar-v2');
    expect(out.css).toContain('#globalSearchOpener');
  });

  it('styles dark sidebar nav icons with white-invert filter and translucent controls', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'dark-sidebar-test';
    cfg.palette.sidebarBg = '#0F172A';
    const out = compileTheme(cfg, { compact: false });

    expect(out.css).toContain('brightness(0) invert(1)');
    expect(out.css).toContain('#location-switcher-sidbar-v2');
    expect(out.css).toContain('rgba(255, 255, 255, 0.08)');
  });

  it('emits full horizontal top-bar layout and main content offset rules when navMode is topbar', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'topbar-test';
    cfg.layout.navMode = 'topbar';
    const out = compileTheme(cfg, { compact: false });

    expect(out.css).toContain('#sidebar-v2 .lead-connector');
    expect(out.css).toContain('#sidebar-v2 .hl_nav-settings');
    expect(out.css).toContain('position: static !important');
    expect(out.css).toContain('#sidebar-v2 .hl_collapse-button');
    expect(out.css).toContain('#sidebar-v2 .divider');
    expect(out.css).toContain('.hl_nav-header > nav');
    expect(out.css).toContain('flex-direction: row !important');
    expect(out.css).toContain('.sidebar-v2-location > section.w-full');
    expect(out.css).toContain('.hl_wrapper');
    expect(out.css).toContain('.hl_header');
    expect(out.css).toContain('padding-top: 58px !important');
  });

  it('integrates official GHL AppUtils lifecycle, routing, storage, location tagging, and safe DOM injection', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'apputils-test';
    const formatted = compileTheme(cfg, { compact: false });
    const compact = compileTheme(cfg, { compact: true });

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

  it('targets HighRise (.hr-*) and NaiveUI (.n-*) embedded surfaces inside the Classic shell and prevents logo pollution', () => {
    expect(GHL_SELECTORS.cardSurface.surfaces).toContain('.hr-card');
    expect(GHL_SELECTORS.primaryButton.surfaces).toContain('.hr-button--primary-type');
    expect(GHL_SELECTORS.primaryButton.surfaces).toContain('.hr-button--primary');
    expect(GHL_SELECTORS.primaryButton.surfaces).toContain('.n-button--primary-type');
    expect(GHL_SELECTORS.dashboardMain.shell).toContain('.pmd-app__side-dock-main-surface');
    expect(GHL_SELECTORS.dashboardMain.surfaces).toContain('#location-dashboard');
    expect(GHL_SELECTORS.dashboardMain.surfaces).not.toContain('.hr-wrapper-container');
    expect(GHL_SELECTORS.opportunitiesBoard.surfaces).toContain('.crm-opportunities-board');
    expect(GHL_SELECTORS.opportunityStageHeader.surfaces).toContain('.crm-opportunities-stage-header');
    expect(GHL_SELECTORS.opportunityCard.surfaces).toContain('.crm-opportunities-card');
    expect(GHL_SELECTORS.piiTargets.shell).toContain('#location-switcher-sidbar-v2 .hl_switcher-loc-name');
    expect(GHL_SELECTORS.piiTargets.surfaces).toContain('.crm-opportunities-stage-value');
    expect(GHL_MENU_ID_MAP['ai-agents']).toContain('sb_vibe');

    const cfg = createDefaultThemeConfig();
    cfg.id = 'classic-surfaces-test';
    const out = compileTheme(cfg, { compact: false });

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
    expect(out.css).toContain('#sidebar-v2 nav a span:has(> i)');
    expect(out.css).not.toContain('#sidebar-v2 nav a svg');
    expect(out.css).not.toContain('.sidebar-image-icon');
    expect(out.css).not.toContain('[data-testid="sidebar"]');
    expect(out.css).toContain('background: transparent !important');
    expect(out.css).toContain('filter: brightness(0) invert(1) !important');
    expect(out.css).not.toMatch(/#sidebar-v2\s+img\b/);
    expect(GHL_SELECTORS.sidebarNavList.shell).not.toContain('#sidebar-v2 .lead-connector');
  });

  it('emits solid tiles icon styling (including <i> custom links), deletes detectLayout/data-ag-layout, and fixes sidebar ordering & welcome banner parity in JS', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'tiles-and-banner-test';
    cfg.menuStyle.iconStyle = 'tiles';
    const out = compileTheme(cfg, { compact: false });
    const compact = compileTheme(cfg, { compact: true });
    const hosted = compileHostedScript([cfg], { slug: 'tiles-and-banner-test', compact: true });

    expect(out.css).toContain('background: var(--ag-primary) !important');
    expect(out.css).toContain('#sidebar-v2 a#sb_dashboard:has(> img)::before');
    expect(out.css).toContain('#sidebar-v2 nav a span:has(> i)');
    expect(out.css).not.toContain('linear-gradient(145deg, var(--ag-primary)');
    expect(out.css).not.toContain('#sidebar-v2 nav a svg');
    expect(out.css).not.toContain('.sidebar-image-icon');

    expect(out.js).not.toContain('detectLayout');
    expect(out.js).not.toContain('data-ag-layout');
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
    expect(() => new Function(hosted.loaderJs)).not.toThrow();
    expect(() => new Function(hosted.runtimeJs)).not.toThrow();
  });

  it('makes diagnose() wait/retry until #sidebar-v2 has nav links and caps at 10 s', async () => {
    vi.useFakeTimers();
    try {
      const cfg = createDefaultThemeConfig();
      cfg.id = 'diagnose-wait-test';
      const out = compileTheme(cfg, { compact: false });

      let hasLinks = false;
      const attrs = new Map<string, string>();
      const logs: unknown[][] = [];

      const mockDoc = {
        documentElement: {
          setAttribute: (k: string, v: string) => attrs.set(k, v),
          removeAttribute: (k: string) => attrs.delete(k),
          getAttribute: (k: string) => attrs.get(k) ?? null,
          hasAttribute: (k: string) => attrs.has(k),
        },
        head: { querySelector: () => null, lastElementChild: null, appendChild: () => {} },
        body: { appendChild: () => {} },
        getElementById: () => null,
        querySelector: (sel: string) =>
          hasLinks && GHL_SELECTORS.navItem.shell.includes(sel) ? { tagName: 'A' } : null,
        querySelectorAll: (sel: string) =>
          hasLinks && GHL_SELECTORS.navItem.shell.includes(sel) ? [{ tagName: 'A' }] : [],
        addEventListener: () => {},
      };

      const mockWindow: Record<string, unknown> = {
        location: { pathname: '/v2/location/LOC_1/dashboard', hostname: 'app.ad-ios.com', search: '' },
        addEventListener: () => {},
        getComputedStyle: () => ({ backgroundColor: 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)' }),
        console: {
          group: () => {},
          log: (...args: unknown[]) => logs.push(args),
          table: () => {},
          groupEnd: () => {},
          warn: () => {},
        },
      };

      const mockHistory = { pushState: () => {}, replaceState: () => {} };
      const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
      class MockMutationObserver {
        observe() {}
      }

      const runner = new Function(
        'window',
        'document',
        'history',
        'localStorage',
        'sessionStorage',
        'MutationObserver',
        'console',
        out.js
      );
      runner(
        mockWindow,
        mockDoc,
        mockHistory,
        mockStorage,
        mockStorage,
        MockMutationObserver,
        mockWindow.console
      );

      const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
        diagnose: () => Promise<Array<{ part: string; matchedCount: number; matchedSelector: string }>>;
      };
      expect(ctrl).toBeTruthy();
      expect(attrs.has('data-ag-layout')).toBe(false);

      // Case 1: links appear after 600ms -> resolves with TimedOut: false
      let resolved1 = false;
      const p1 = ctrl.diagnose().then((r) => {
        resolved1 = true;
        return r;
      });
      await vi.advanceTimersByTimeAsync(400);
      expect(resolved1).toBe(false);
      hasLinks = true;
      await vi.advanceTimersByTimeAsync(250);
      const report1 = await p1;
      expect(resolved1).toBe(true);
      expect(report1.find((r) => r.part === 'navItem')?.matchedCount).toBeGreaterThan(0);
      expect(logs.some((l) => l.includes('TimedOut:') && l[l.indexOf('TimedOut:') + 1] === false)).toBe(true);

      // Case 2: immediate resolution when links already exist
      logs.length = 0;
      const report2 = await ctrl.diagnose();
      expect(report2.find((r) => r.part === 'navItem')?.matchedCount).toBeGreaterThan(0);
      expect(logs.some((l) => l.includes('WaitedMs:') && l[l.indexOf('WaitedMs:') + 1] === 0)).toBe(true);

      // Case 3: links never appear -> caps at 10 s with TimedOut: true
      hasLinks = false;
      logs.length = 0;
      let resolved3 = false;
      const p3 = ctrl.diagnose().then((r) => {
        resolved3 = true;
        return r;
      });
      await vi.advanceTimersByTimeAsync(9600);
      expect(resolved3).toBe(false);
      await vi.advanceTimersByTimeAsync(600);
      const report3 = await p3;
      expect(resolved3).toBe(true);
      expect(report3.find((r) => r.part === 'navItem')?.matchedCount).toBe(0);
      expect(logs.some((l) => l.includes('TimedOut:') && l[l.indexOf('TimedOut:') + 1] === true)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('produces @import-free sidecarCss, hash-versioned localStorage cache loader, and clean external-CSS split snippets', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'fast-load-test';
    const res = compileHostedScript([cfg], { slug: 'fast-load-test', compact: true });

    expect(res.cssFilename).toBe('fast-load-test.css');
    expect(res.sidecarCss.length).toBeGreaterThan(200);
    expect(res.sidecarCss).not.toContain('@import');
    expect(res.runtimeJs).toContain('adios_theme_cache_');
    expect(res.runtimeJs).toContain('fonts.googleapis.com');
    expect(res.runtimeJs).toContain('preconnect');
    expect(() => new Function(res.loaderJs)).not.toThrow();
    expect(() => new Function(res.runtimeJs)).not.toThrow();

    const ghlJs = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'fast-load-test',
      style: 'ghl-js',
    });
    expect(ghlJs).toContain('adios_theme_cache_fast-load-test_');
    expect(ghlJs).toContain('adios_active_theme_');
    expect(ghlJs).toContain('preconnect');
    expect(ghlJs).not.toContain('Date.now()');
    expect(() => new Function(ghlJs)).not.toThrow();

    const cssImport = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'fast-load-test',
      style: 'css-import',
    });
    expect(cssImport).toContain('@import url("https://themes.ad-ios.com/scripts/fast-load-test.css");');
    expect(cssImport).not.toContain('?v=');
  });
});

interface MockStyleBag {
  _map: Map<string, { value: string; priority: string }>;
  cssText: string;
  display: string;
  flexDirection: string;
  order: string;
  left: string;
  top: string;
  borderColor: string;
  background: string;
  color: string;
  getPropertyValue: (prop: string) => string;
  getPropertyPriority: (prop: string) => string;
  setProperty: (prop: string, val: string, priority?: string) => void;
  removeProperty: (prop: string) => string;
}

function createMockStyle(initial: Record<string, string> = {}): MockStyleBag {
  const map = new Map<string, { value: string; priority: string }>();
  for (const [k, v] of Object.entries(initial)) {
    map.set(k, { value: v, priority: '' });
  }
  const toKebab = (p: string) => p.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
  const bag: Record<string, unknown> = {
    _map: map,
    cssText: '',
    getPropertyValue(prop: string) {
      return map.get(toKebab(prop))?.value ?? '';
    },
    getPropertyPriority(prop: string) {
      return map.get(toKebab(prop))?.priority ?? '';
    },
    setProperty(prop: string, val: string, priority = '') {
      const k = toKebab(prop);
      if (val === '' || val === null || val === undefined) {
        map.delete(k);
      } else {
        map.set(k, { value: String(val), priority: priority || '' });
      }
    },
    removeProperty(prop: string) {
      const k = toKebab(prop);
      const prev = map.get(k)?.value ?? '';
      map.delete(k);
      return prev;
    },
  };
  for (const prop of ['display', 'flexDirection', 'order', 'left', 'top', 'borderColor', 'background', 'color']) {
    Object.defineProperty(bag, prop, {
      get() {
        return map.get(toKebab(prop))?.value ?? '';
      },
      set(v: string) {
        const k = toKebab(prop);
        if (v === '' || v === null || v === undefined) map.delete(k);
        else map.set(k, { value: String(v), priority: '' });
      },
      enumerable: true,
    });
  }
  return bag as unknown as MockStyleBag;
}

interface MockEl {
  tagName: string;
  id: string;
  className: string;
  textContent: string;
  innerHTML: string;
  isConnected: boolean;
  parentNode: MockEl | null;
  parentElement: MockEl | null;
  children: MockEl[];
  firstChild: MockEl | null;
  style: MockStyleBag;
  attrs: Map<string, string>;
  listeners: Map<string, Array<(...args: unknown[]) => void>>;
  rect: { left: number; top: number; right: number; bottom: number; width: number; height: number };
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  removeAttribute: (k: string) => void;
  hasAttribute: (k: string) => boolean;
  addEventListener: (type: string, fn: (...args: unknown[]) => void) => void;
  removeEventListener: (type: string, fn: (...args: unknown[]) => void) => void;
  dispatch: (type: string, ev?: Record<string, unknown>) => void;
  appendChild: (child: MockEl) => MockEl;
  insertBefore: (child: MockEl, ref: MockEl | null) => MockEl;
  prepend: (child: MockEl) => void;
  remove: () => void;
  querySelector: (sel: string) => MockEl | null;
  querySelectorAll: (sel: string) => MockEl[];
  closest: (sel: string) => MockEl | null;
  contains: (node: unknown) => boolean;
  getBoundingClientRect: () => { left: number; top: number; right: number; bottom: number; width: number; height: number };
}

function createMockEl(
  tagName: string,
  opts: {
    id?: string;
    className?: string;
    textContent?: string;
    attrs?: Record<string, string>;
    style?: Record<string, string>;
    rect?: { left: number; top: number; right: number; bottom: number; width: number; height: number };
  } = {}
): MockEl {
  const attrs = new Map<string, string>(Object.entries(opts.attrs ?? {}));
  if (opts.id) attrs.set('id', opts.id);
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const el: MockEl = {
    tagName: tagName.toUpperCase(),
    id: opts.id ?? '',
    className: opts.className ?? '',
    textContent: opts.textContent ?? '',
    innerHTML: '',
    isConnected: true,
    parentNode: null,
    parentElement: null,
    children: [],
    get firstChild() {
      return el.children[0] ?? null;
    },
    style: createMockStyle(opts.style),
    attrs,
    listeners,
    rect: opts.rect ?? { left: 0, top: 80, right: 220, bottom: 116, width: 220, height: 36 },
    setAttribute(k, v) {
      attrs.set(k, v);
      if (k === 'id') el.id = v;
    },
    getAttribute(k) {
      if (k === 'id') return el.id || null;
      return attrs.has(k) ? attrs.get(k)! : null;
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    hasAttribute(k) {
      return attrs.has(k);
    },
    addEventListener(type, fn) {
      const arr = listeners.get(type) ?? [];
      if (!arr.includes(fn)) arr.push(fn);
      listeners.set(type, arr);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatch(type, ev = {}) {
      const arr = (listeners.get(type) ?? []).slice();
      for (const fn of arr) fn({ target: el, preventDefault() {}, ...ev });
    },
    appendChild(child) {
      if (child.parentNode) child.remove();
      child.parentNode = el;
      child.parentElement = el;
      child.isConnected = el.isConnected;
      el.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentNode) child.remove();
      child.parentNode = el;
      child.parentElement = el;
      child.isConnected = el.isConnected;
      const idx = ref ? el.children.indexOf(ref) : -1;
      if (idx >= 0) el.children.splice(idx, 0, child);
      else el.children.push(child);
      return child;
    },
    prepend(child) {
      el.insertBefore(child, el.children[0] ?? null);
    },
    remove() {
      if (el.parentNode) {
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
      }
      el.parentNode = null;
      el.parentElement = null;
      el.isConnected = false;
    },
    querySelector(sel) {
      return el.querySelectorAll(sel)[0] ?? null;
    },
    querySelectorAll(sel) {
      const results: MockEl[] = [];
      const walk = (node: MockEl) => {
        for (const c of node.children) {
          if (matchesSimpleSelector(c, sel)) results.push(c);
          walk(c);
        }
      };
      walk(el);
      return results;
    },
    closest(sel) {
      let cur: MockEl | null = el;
      while (cur) {
        if (matchesSimpleSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    contains(node) {
      if (node === el) return true;
      return el.children.some((c) => c.contains(node));
    },
    getBoundingClientRect() {
      return el.rect;
    },
  };
  return el;
}

function matchesSimpleSelector(el: MockEl, sel: string): boolean {
  const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const leaf = tokens[tokens.length - 1];
    if (matchesToken(el, leaf)) {
      if (tokens.length === 1) return true;
      let ancestor = el.parentElement;
      let ti = tokens.length - 2;
      while (ancestor && ti >= 0) {
        if (matchesToken(ancestor, tokens[ti])) ti--;
        ancestor = ancestor.parentElement;
      }
      if (ti < 0) return true;
    }
  }
  return false;
}

function matchesToken(el: MockEl, token: string): boolean {
  if (token === '*') return true;
  const tagMatch = token.match(/^([a-zA-Z0-9_-]+)/);
  if (tagMatch && !token.startsWith('.') && !token.startsWith('#') && !token.startsWith('[')) {
    if (el.tagName.toLowerCase() !== tagMatch[1].toLowerCase()) return false;
  }
  const idMatch = token.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch && el.id !== idMatch[1]) return false;
  const classMatches = token.match(/\.([a-zA-Z0-9_-]+)/g) ?? [];
  const elClasses = el.className.split(/\s+/).filter(Boolean);
  for (const cm of classMatches) {
    if (!elClasses.includes(cm.slice(1))) return false;
  }
  return true;
}

describe('PatchManager restore semantics', () => {
  it('exports buildRuntimeThemePayload and restores original inline order, display, flexDirection, and nav-title text', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'patch-test';
    cfg.targeting.mode = 'single';
    cfg.targeting.locationId = 'LOC_1';
    const convItem = cfg.menuItems.find((m) => m.id === 'conversations')!;
    convItem.label = 'Team Inbox';
    convItem.visible = false;

    const payload = buildRuntimeThemePayload([cfg]);
    expect(payload).toHaveLength(1);
    expect(payload[0].key).toBe('patch-test');

    const root = createMockEl('div', { id: 'app' });
    const sidebar = createMockEl('aside', { id: 'sidebar-v2' });
    const navHeader = createMockEl('div', { className: 'hl_nav-header' });
    const nav = createMockEl('nav');
    const askAi = createMockEl('a', { id: 'sb_ask-ai', style: { order: '9' } });
    const convLink = createMockEl('a', { id: 'sb_conversations', attrs: { href: '' }, style: { order: '2' } });
    const convTitle = createMockEl('span', { className: 'nav-title', textContent: 'Conversations' });
    convLink.appendChild(convTitle);
    nav.appendChild(askAi);
    nav.appendChild(convLink);
    navHeader.appendChild(nav);
    sidebar.appendChild(navHeader);
    root.appendChild(sidebar);

    const body = createMockEl('body');
    body.appendChild(root);
    const head = createMockEl('head');
    const html = createMockEl('html');
    html.appendChild(head);
    html.appendChild(body);

    const allById = (id: string): MockEl | null => {
      if (html.id === id) return html;
      return html.querySelector('#' + id);
    };

    const mockDoc = {
      documentElement: html,
      head,
      body,
      getElementById: allById,
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const mockWindow: Record<string, unknown> = {
      location: { pathname: '/v2/location/LOC_1/dashboard', hostname: 'app.ad-ios.com', search: '' },
      innerWidth: 1280,
      innerHeight: 800,
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };

    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
    }

    const out = compileTheme(cfg, { compact: false });
    new Function(
      'window', 'document', 'history', 'localStorage', 'sessionStorage', 'MutationObserver', 'console',
      out.js
    )(mockWindow, mockDoc, mockHistory, mockStorage, mockStorage, MockMutationObserver, mockWindow.console);

    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
      register: (list: unknown[], opts?: { replace?: boolean; sourceId?: string }) => void;
      evaluate: () => void;
    };

    // 1. Initial patch applied
    expect(nav.style.display).toBe('flex');
    expect(nav.style.flexDirection).toBe('column');
    expect(convLink.style.display).toBe('none');
    expect(convTitle.textContent).toBe('Team Inbox');
    expect(askAi.style.order).toBe('-1');

    // 2. Revert visibility & label back to defaultLabel
    convItem.visible = true;
    convItem.label = convItem.defaultLabel;
    ctrl.register(buildRuntimeThemePayload([cfg]));
    expect(convLink.style.display).toBe('');
    expect(convTitle.textContent).toBe('Conversations');

    // 3. Switch to topbar -> restores nav display/flexDirection and unmatched sibling order
    cfg.layout.navMode = 'topbar';
    ctrl.register(buildRuntimeThemePayload([cfg]));
    expect(nav.style.display).toBe('');
    expect(nav.style.flexDirection).toBe('');
    expect(askAi.style.order).toBe('9');

    // 4. Navigate to unthemed location -> restores convLink original inline order '2'
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/OTHER_LOC/dashboard';
    ctrl.evaluate();
    expect(convLink.style.order).toBe('2');
    expect(convTitle.textContent).toBe('Conversations');

    // 5. Detached element during restoreAll must not throw
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_1/dashboard';
    cfg.layout.navMode = 'sidebar';
    ctrl.register(buildRuntimeThemePayload([cfg]));
    convLink.isConnected = false;
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/OTHER_LOC/dashboard';
    expect(() => ctrl.evaluate()).not.toThrow();
  });
});

describe('FlyoutManager lifecycle and matching', () => {
  it('matches by MENU_ID_MAP with empty href, supports hover-bridge/Escape, tears down cleanly, and clamps in topbar mode', async () => {
    vi.useFakeTimers();
    try {
      const cfg = createDefaultThemeConfig();
      cfg.id = 'flyout-test';
      cfg.targeting.mode = 'all';
      cfg.layout.hoverFlyouts = true;

      const root = createMockEl('div', { id: 'app' });
      const sidebar = createMockEl('aside', { id: 'sidebar-v2' });
      const navHeader = createMockEl('div', { className: 'hl_nav-header' });
      const nav = createMockEl('nav');
      const convLink = createMockEl('a', {
        id: 'sb_conversations',
        attrs: { href: '' },
        rect: { left: 0, top: 100, right: 220, bottom: 136, width: 220, height: 36 },
      });
      const mktLink = createMockEl('a', {
        id: 'sb_email-marketing',
        attrs: { href: '' },
        rect: { left: 950, top: 760, right: 1170, bottom: 796, width: 220, height: 36 },
      });
      nav.appendChild(convLink);
      nav.appendChild(mktLink);
      navHeader.appendChild(nav);
      sidebar.appendChild(navHeader);
      root.appendChild(sidebar);

      const body = createMockEl('body');
      body.appendChild(root);
      const head = createMockEl('head');
      const html = createMockEl('html');
      html.appendChild(head);
      html.appendChild(body);

      const docListeners = new Map<string, Array<(...args: unknown[]) => void>>();
      const mockDoc = {
        documentElement: html,
        head,
        body,
        getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
        createElement: (tag: string) => {
          const el = createMockEl(tag, {
            rect: { left: 0, top: 0, right: 200, bottom: 160, width: 200, height: 160 },
          });
          return el;
        },
        querySelector: (sel: string) => html.querySelector(sel),
        querySelectorAll: (sel: string) => html.querySelectorAll(sel),
        addEventListener: (type: string, fn: (...args: unknown[]) => void) => {
          const arr = docListeners.get(type) ?? [];
          if (!arr.includes(fn)) arr.push(fn);
          docListeners.set(type, arr);
        },
        removeEventListener: (type: string, fn: (...args: unknown[]) => void) => {
          const arr = docListeners.get(type);
          if (!arr) return;
          const idx = arr.indexOf(fn);
          if (idx >= 0) arr.splice(idx, 1);
        },
        dispatch: (type: string, ev: Record<string, unknown> = {}) => {
          for (const fn of (docListeners.get(type) ?? []).slice()) fn(ev);
        },
      };

      const mockWindow: Record<string, unknown> = {
        location: { pathname: '/v2/location/LOC_1/dashboard', hostname: 'app.ad-ios.com', search: '' },
        innerWidth: 1024,
        innerHeight: 768,
        addEventListener: () => {},
        removeEventListener: () => {},
        getComputedStyle: () => ({ backgroundColor: 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)' }),
        console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
      };

      const mockHistory = { pushState: () => {}, replaceState: () => {} };
      const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
      class MockMutationObserver {
        observe() {}
        disconnect() {}
      }

      const out = compileTheme(cfg, { compact: false });
      new Function(
        'window', 'document', 'history', 'localStorage', 'sessionStorage', 'MutationObserver', 'console',
        out.js
      )(mockWindow, mockDoc, mockHistory, mockStorage, mockStorage, MockMutationObserver, mockWindow.console);

      const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
        register: (list: unknown[], opts?: { replace?: boolean; sourceId?: string }) => void;
      };

      // 1. Hover sb_conversations with href=""
      nav.dispatch('mouseover', { target: convLink });
      const pop = mockDoc.getElementById('adios-hover-flyout')!;
      expect(pop).toBeTruthy();
      expect(pop.style.display).toBe('block');
      expect(pop.innerHTML).toContain('Unread Inbox');
      expect(pop.innerHTML).toContain('/v2/location/LOC_1/conversations/conversations');

      // 2. Hover sb_email-marketing (mapped via MENU_ID_MAP.marketing)
      nav.dispatch('mouseover', { target: mktLink });
      expect(pop.innerHTML).toContain('Social Planner');

      // 3. mouseleave schedules 160ms hide; mouseenter on pop cancels it
      nav.dispatch('mouseleave', { target: nav });
      await vi.advanceTimersByTimeAsync(100);
      expect(pop.style.display).toBe('block');
      pop.dispatch('mouseenter', { target: pop });
      await vi.advanceTimersByTimeAsync(200);
      expect(pop.style.display).toBe('block');

      // Leaving pop hides after 160ms
      pop.dispatch('mouseleave', { target: pop });
      await vi.advanceTimersByTimeAsync(170);
      expect(pop.style.display).toBe('none');

      // 4. Escape hides immediately
      nav.dispatch('mouseover', { target: convLink });
      expect(pop.style.display).toBe('block');
      mockDoc.dispatch('keydown', { key: 'Escape' });
      expect(pop.style.display).toBe('none');

      // 5. Disabling hoverFlyouts removes popup and listeners
      cfg.layout.hoverFlyouts = false;
      ctrl.register(buildRuntimeThemePayload([cfg]));
      expect(mockDoc.getElementById('adios-hover-flyout')).toBeNull();
      expect(nav.getAttribute('data-ag-flyout-bound')).toBeNull();
      nav.dispatch('mouseover', { target: convLink });
      expect(mockDoc.getElementById('adios-hover-flyout')).toBeNull();

      // 6. Re-enabling after disable works (no stale closure) + topbar positioning & viewport clamping
      cfg.layout.hoverFlyouts = true;
      cfg.layout.navMode = 'topbar';
      ctrl.register(buildRuntimeThemePayload([cfg]));
      nav.dispatch('mouseover', { target: mktLink });
      const pop2 = mockDoc.getElementById('adios-hover-flyout')!;
      expect(pop2).toBeTruthy();
      expect(pop2.style.display).toBe('block');
      // Viewport is 1024x768, pop is 200x160 -> clamped <= 816 left, <= 600 top
      expect(parseFloat(pop2.style.left)).toBeLessThanOrEqual(816);
      expect(parseFloat(pop2.style.top)).toBeLessThanOrEqual(600);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Controller lifecycle: narrow observer, destroy, and source-scoped register', () => {
  it('supports Option A register() sourceId coexistence, replace:true, and emits sourceId in compileHostedScript', () => {
    const base = createDefaultThemeConfig();
    base.id = 'base-theme';
    base.targeting.mode = 'all';

    const locA = createDefaultThemeConfig();
    locA.id = 'loc-a-theme';
    locA.targeting.mode = 'single';
    locA.targeting.locationId = 'LOC_A';

    const locB = createDefaultThemeConfig();
    locB.id = 'loc-b-theme';
    locB.targeting.mode = 'single';
    locB.targeting.locationId = 'LOC_B';

    const hosted = compileHostedScript([base], { slug: 'agency-main', compact: false });
    expect(hosted.runtimeJs).toContain('sourceId: "agency-main"');

    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    const app = createMockEl('div', { id: 'app' });
    body.appendChild(app);
    html.appendChild(head);
    html.appendChild(body);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const mockWindow: Record<string, unknown> = {
      location: { pathname: '/v2/location/LOC_A/dashboard', hostname: 'app.ad-ios.com', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
    }

    const out = compileTheme(base, { compact: false });
    new Function(
      'window', 'document', 'history', 'localStorage', 'sessionStorage', 'MutationObserver', 'console',
      out.js
    )(mockWindow, mockDoc, mockHistory, mockStorage, mockStorage, MockMutationObserver, mockWindow.console);

    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
      register: (list: unknown[], opts?: { replace?: boolean; sourceId?: string }) => void;
      evaluate: () => void;
    };

    // Two distinct sources coexist
    ctrl.register(buildRuntimeThemePayload([locA]), { sourceId: 'src-a' });
    ctrl.register(buildRuntimeThemePayload([locB]), { sourceId: 'src-b' });
    expect(html.getAttribute('data-ag-theme')).toBe('loc-a-theme');

    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_B/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('loc-b-theme');

    // Re-registering src-a replaces only src-a, preserving src-b
    ctrl.register([], { sourceId: 'src-a' });
    expect(html.getAttribute('data-ag-theme')).toBe('loc-b-theme');
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_A/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('base-theme');

    // replace: true wipes all previous sources
    ctrl.register(buildRuntimeThemePayload([locA]), { replace: true });
    expect(html.getAttribute('data-ag-theme')).toBe('loc-a-theme');
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_B/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();
  });

  it('narrows MutationObserver to #sidebar-v2 and .hl_header, uses fallback until mounted, and tears down completely on destroy()', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'lifecycle-test';
    cfg.targeting.mode = 'all';
    cfg.layout.hoverFlyouts = true;
    const convItem = cfg.menuItems.find((m) => m.id === 'conversations')!;
    convItem.label = 'Custom Inbox';

    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    const app = createMockEl('div', { id: 'app' });
    body.appendChild(app);
    html.appendChild(head);
    html.appendChild(body);

    const winListeners = new Map<string, Array<(...args: unknown[]) => void>>();
    const docListeners = new Map<string, Array<(...args: unknown[]) => void>>();

    const mockDoc = {
      documentElement: html,
      head,
      body,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: (t: string, fn: (...args: unknown[]) => void) => {
        const arr = docListeners.get(t) ?? [];
        arr.push(fn);
        docListeners.set(t, arr);
      },
      removeEventListener: (t: string, fn: (...args: unknown[]) => void) => {
        const arr = docListeners.get(t);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      },
    };

    const mockWindow: Record<string, unknown> = {
      location: { pathname: '/v2/location/LOC_1/dashboard', hostname: 'app.ad-ios.com', search: '' },
      innerWidth: 1280,
      innerHeight: 800,
      addEventListener: (t: string, fn: (...args: unknown[]) => void) => {
        const arr = winListeners.get(t) ?? [];
        arr.push(fn);
        winListeners.set(t, arr);
      },
      removeEventListener: (t: string, fn: (...args: unknown[]) => void) => {
        const arr = winListeners.get(t);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      },
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };

    const origPush = () => 'origPush';
    const origReplace = () => 'origReplace';
    const mockHistory = { pushState: origPush, replaceState: origReplace };
    const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

    const observers: Array<{
      cb: (mutations: Array<{ target: MockEl }>) => void;
      targets: MockEl[];
      disconnected: boolean;
    }> = [];

    class TrackingMutationObserver {
      cb: (mutations: Array<{ target: MockEl }>) => void;
      targets: MockEl[] = [];
      disconnected = false;
      constructor(cb: (mutations: Array<{ target: MockEl }>) => void) {
        this.cb = cb;
        observers.push(this);
      }
      observe(target: MockEl) {
        this.disconnected = false;
        this.targets.push(target);
      }
      disconnect() {
        this.disconnected = true;
        this.targets = [];
      }
    }

    const out = compileTheme(cfg, { compact: false });
    new Function(
      'window', 'document', 'history', 'localStorage', 'sessionStorage', 'MutationObserver', 'console',
      out.js
    )(mockWindow, mockDoc, mockHistory, mockStorage, mockStorage, TrackingMutationObserver, mockWindow.console);

    // Before #sidebar-v2 and .hl_header exist, fallback observes #app
    expect(observers.some((o) => o.targets.includes(app))).toBe(true);

    // Mount #sidebar-v2 and .hl_header, then trigger fallback mutation
    const sidebar = createMockEl('aside', { id: 'sidebar-v2' });
    const navHeader = createMockEl('div', { className: 'hl_nav-header' });
    const nav = createMockEl('nav');
    const convLink = createMockEl('a', { id: 'sb_conversations', attrs: { href: '' }, style: { order: '2' } });
    const convTitle = createMockEl('span', { className: 'nav-title', textContent: 'Conversations' });
    convLink.appendChild(convTitle);
    nav.appendChild(convLink);
    navHeader.appendChild(nav);
    sidebar.appendChild(navHeader);
    const header = createMockEl('header', { className: 'hl_header' });
    const controls = createMockEl('div', { className: 'hl_header--controls' });
    header.appendChild(controls);
    app.appendChild(sidebar);
    app.appendChild(header);

    const fallback = observers.find((o) => o.targets.includes(app))!;
    fallback.cb([{ target: app }]);

    // Fallback should disconnect and narrow observer should watch #sidebar-v2 and .hl_header
    expect(fallback.disconnected).toBe(true);
    const narrow = observers.find((o) => o.targets.includes(sidebar) && o.targets.includes(header));
    expect(narrow).toBeTruthy();

    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
      evaluate: () => void;
      destroy: () => void;
    };
    ctrl.evaluate();
    expect(convTitle.textContent).toBe('Custom Inbox');
    expect(mockDoc.getElementById('adios-privacy-eye')).toBeTruthy();
    expect(mockHistory.pushState).not.toBe(origPush);

    // destroy() tears down everything cleanly
    ctrl.destroy();
    expect(observers.every((o) => o.disconnected)).toBe(true);
    expect(mockHistory.pushState).toBe(origPush);
    expect(mockHistory.replaceState).toBe(origReplace);
    expect(winListeners.get('popstate')?.length ?? 0).toBe(0);
    expect(winListeners.get('routeLoaded')?.length ?? 0).toBe(0);
    expect(winListeners.get('routeChangeEvent')?.length ?? 0).toBe(0);
    expect(docListeners.get('routeChangeEvent')?.length ?? 0).toBe(0);
    expect(mockDoc.getElementById('adios-privacy-eye')).toBeNull();
    expect(mockDoc.getElementById('adios-hover-flyout')).toBeNull();
    expect(convTitle.textContent).toBe('Conversations');
    expect(convLink.style.order).toBe('2');
    expect(html.getAttribute('data-ag-theme')).toBeNull();
    expect(html.getAttribute('data-ag-scope')).toBeNull();
    expect(html.getAttribute('data-ag-topbar')).toBeNull();
    expect(html.getAttribute('data-ag-privacy')).toBeNull();
    expect(html.getAttribute('data-ghl-location-id')).toBeNull();
    expect(mockWindow.__ADIOS_THEME_CONTROLLER__).toBeUndefined();
  });

  it('drains MutationObserver takeRecords() in patchDom() so self-mutations do not trigger deferred re-runs', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'drain-test';
    cfg.targeting.mode = 'all';

    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    const app = createMockEl('div', { id: 'app' });
    const sidebar = createMockEl('aside', { id: 'sidebar-v2' });
    const header = createMockEl('header', { className: 'hl_header' });
    const controls = createMockEl('div', { className: 'hl_header--controls' });
    header.appendChild(controls);
    app.appendChild(sidebar);
    app.appendChild(header);
    body.appendChild(app);
    html.appendChild(head);
    html.appendChild(body);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const mockWindow: Record<string, unknown> = {
      location: { pathname: '/v2/location/LOC_1/dashboard', hostname: 'app.ad-ios.com', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

    let takeRecordsCalls = 0;
    class DrainTrackingObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        takeRecordsCalls++;
        return [];
      }
    }

    const out = compileTheme(cfg, { compact: false });
    new Function(
      'window', 'document', 'history', 'localStorage', 'sessionStorage', 'MutationObserver', 'console',
      out.js
    )(mockWindow, mockDoc, mockHistory, mockStorage, mockStorage, DrainTrackingObserver, mockWindow.console);

    expect(takeRecordsCalls).toBeGreaterThan(0);
  });

  it('prunes disconnected nodes from PatchManager on subsequent evaluate() under the same theme key', () => {
    const cfg = createDefaultThemeConfig();
    cfg.id = 'prune-test';
    cfg.targeting.mode = 'all';
    const convItem = cfg.menuItems.find((m) => m.id === 'conversations')!;
    convItem.label = 'Renamed Inbox';

    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    const app = createMockEl('div', { id: 'app' });
    const sidebar = createMockEl('aside', { id: 'sidebar-v2' });
    const navHeader = createMockEl('div', { className: 'hl_nav-header' });
    const nav = createMockEl('nav');
    const convLink1 = createMockEl('a', { id: 'sb_conversations', attrs: { href: '' }, style: { order: '2' } });
    const convTitle1 = createMockEl('span', { className: 'nav-title', textContent: 'Conversations' });
    convLink1.appendChild(convTitle1);
    nav.appendChild(convLink1);
    navHeader.appendChild(nav);
    sidebar.appendChild(navHeader);
    app.appendChild(sidebar);
    body.appendChild(app);
    html.appendChild(head);
    html.appendChild(body);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const mockWindow: Record<string, unknown> = {
      location: { pathname: '/v2/location/LOC_1/dashboard', hostname: 'app.ad-ios.com', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    const mockStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() { return []; }
    }

    const out = compileTheme(cfg, { compact: false });
    new Function(
      'window', 'document', 'history', 'localStorage', 'sessionStorage', 'MutationObserver', 'console',
      out.js
    )(mockWindow, mockDoc, mockHistory, mockStorage, mockStorage, MockMutationObserver, mockWindow.console);

    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
      evaluate: () => void;
      destroy: () => void;
    };
    expect(convTitle1.textContent).toBe('Renamed Inbox');

    // Simulate SPA route swap detaching convLink1/convTitle1 and mounting fresh nodes under same activeKey
    convLink1.remove();
    convTitle1.isConnected = false;
    const convLink2 = createMockEl('a', { id: 'sb_conversations', attrs: { href: '' }, style: { order: '5' } });
    const convTitle2 = createMockEl('span', { className: 'nav-title', textContent: 'Conversations' });
    convLink2.appendChild(convTitle2);
    nav.appendChild(convLink2);

    ctrl.evaluate();
    expect(convTitle2.textContent).toBe('Renamed Inbox');

    // Prove PatchManager dropped its reference to detached convLink1/convTitle1:
    // even if marked connected again, destroy() must only restore convLink2/convTitle2, not convLink1/convTitle1.
    convLink1.isConnected = true;
    convTitle1.isConnected = true;
    ctrl.destroy();
    expect(convTitle2.textContent).toBe('Conversations');
    expect(convLink2.style.order).toBe('5');
    expect(convTitle1.textContent).toBe('Renamed Inbox');
  });

  it('registers HighRise/NaiveUI primitives, emits dark-canvas control tokens, and deduplicates shared controls in P3 bundles', () => {
    const expectedParts = [
      'secondaryButton',
      'inputField',
      'selectControl',
      'checkboxControl',
      'badgeTag',
      'dropdownSurface',
      'cardHeader',
      'highriseProvider',
    ] as const;

    for (const part of expectedParts) {
      expect(GHL_SELECTORS[part].surfaces.length).toBeGreaterThan(0);
    }

    const darkCfg = createDefaultThemeConfig();
    darkCfg.id = 'dark-agency';
    darkCfg.palette.canvasBg = '#0F172A';
    const tokens = computeThemeTokens(darkCfg);
    expect(tokens.canvasIsDark).toBe(true);
    expect(tokens.textPrimary).toBe('#F8FAFC');
    expect(tokens.controlBg).not.toBe('#FFFFFF');

    const singleOut = compileTheme(darkCfg, { compact: false });
    expect(singleOut.css).toContain('--ag-control-bg:');
    expect(singleOut.css).toContain('--ag-control-border:');
    expect(singleOut.css).toContain('--ag-focus-ring:');
    expect(singleOut.css).toContain('html[data-ag-theme="dark-agency"] .hr-button--default-type');
    expect(singleOut.css).toContain('html[data-ag-theme="dark-agency"] .hr-config-provider');

    const secondCfg = createDefaultThemeConfig();
    secondCfg.id = 'light-agency';
    secondCfg.targeting.mode = 'single';
    secondCfg.targeting.locationId = 'LOC_LIGHT';
    const bundleOut = compileThemeBundle([darkCfg, secondCfg], { compact: false });
    expect(bundleOut.css).toContain(
      ':is(html[data-ag-theme="dark-agency"], html[data-ag-theme="light-agency"]) .hr-config-provider'
    );
  });

  it('gates Motion & Transition Effects on motionPreset and prefers-reduced-motion', () => {
    const noMotionCfg = createDefaultThemeConfig();
    noMotionCfg.id = 'no-motion';
    noMotionCfg.layout.motionPreset = 'none';
    const noMotionCss = compileTheme(noMotionCfg, { compact: false }).css;
    expect(noMotionCss).toContain('--ag-motion-fast: 0ms;');
    expect(noMotionCss).not.toContain('@keyframes adiosFadeSlideIn');
    expect(noMotionCss).not.toContain('translateY(-2px)');

    const smoothCfg = createDefaultThemeConfig();
    smoothCfg.id = 'smooth-motion';
    smoothCfg.layout.motionPreset = 'smooth';
    smoothCfg.layout.cardHoverLift = true;
    smoothCfg.layout.routeTransitions = true;
    smoothCfg.layout.buttonMicroInteractions = true;
    smoothCfg.layout.navHoverSlide = true;
    const smoothCss = compileTheme(smoothCfg, { compact: false }).css;
    expect(smoothCss).toContain('@keyframes adiosFadeSlideIn');
    expect(smoothCss).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(smoothCss).toContain('translateY(-2px)');
    expect(smoothCss).toContain('translateX(3px)');
    expect(smoothCss).toContain('scale(0.98)');
  });
});

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
    removeItem(k: string) {
      map.delete(k);
    },
    has(k: string) {
      return map.has(k);
    },
    keys() {
      return Array.from(map.keys());
    },
  };
}

describe('compileAgencyBundle, explicit-location targeting, hostname gate, and 0-theme reset', () => {
  it('compiles explicit locationThemes + agencyConfig, enforces unique locationIds, gates *.gohighlevel.com, and prunes stale localStorage caches', () => {
    const t1 = createDefaultThemeConfig();
    t1.id = 'thm-alpha';
    t1.name = 'Alpha Theme';
    t1.palette.primary = '#2563EB';

    const t2 = createDefaultThemeConfig();
    t2.id = 'thm-beta';
    t2.name = 'Beta Theme';
    t2.palette.primary = '#059669';

    const agencyConfig = createDefaultAgencyConfig();
    agencyConfig.applyToLogin = true;
    agencyConfig.applyToAgency = false;
    agencyConfig.login.enabled = true;
    agencyConfig.brand.domain = 'app.ad-ios.com';

    // Duplicate locationId across two locationThemes must throw
    expect(() =>
      compileAgencyBundle({
        slug: 'ad-ios',
        agencyDomain: 'app.ad-ios.com',
        locationThemes: [
          { theme: t1, locationIds: ['LOC_1', 'LOC_DUP'] },
          { theme: t2, locationIds: ['LOC_DUP'] },
        ],
        agencyConfig,
      })
    ).toThrow(/LOC_DUP/);

    const bundle = compileAgencyBundle(
      {
        slug: 'ad-ios',
        agencyDomain: 'https://App.Ad-Ios.com:443/v2',
        locationThemes: [
          { theme: t1, locationIds: [' LOC_1 ', 'LOC_1', 'LOC_2'] },
          { theme: t2, locationIds: ['LOC_3'] },
        ],
        agencyConfig,
      },
      { compact: true, origin: 'https://themes.ad-ios.com' }
    );

    expect(bundle.slug).toBe('ad-ios');
    expect(bundle.filename).toBe('ad-ios.js');
    expect(bundle.runtimeFilename).toMatch(/^ad-ios\.runtime\.[a-f0-9]{12}\.js$/);
    expect(bundle.themeAssets.map((a) => a.key)).toEqual(['thm-alpha', 'thm-beta', 'agency-global']);
    expect(bundle.targetSummary).toContain('3 sub-accounts');
    expect(bundle.targetSummary).toContain('2 themes');
    expect(bundle.targetSummary).toContain('Login active');
    expect(() => new Function(bundle.loaderJs)).not.toThrow();
    expect(() => new Function(bundle.runtimeJs)).not.toThrow();

    // Evaluate compiled runtime in mocked browser environment
    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    const app = createMockEl('div', { id: 'app' });
    body.appendChild(app);
    html.appendChild(head);
    html.appendChild(body);

    const hostedStyle = createMockEl('style', {
      id: 'adios-hosted-css-ad-ios',
      attrs: { 'data-css-hash': 'stalehash' },
    });
    head.appendChild(hostedStyle);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      currentScript: null,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const mockWindow: Record<string, unknown> = {
      location: { hostname: 'app.ad-ios.com', pathname: '/v2/location/LOC_1/dashboard', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };

    const storage = createMemoryStorage({
      'adios_active_theme_loc:LOC_UNASSIGNED': 'removed-theme',
      'adios_theme_cache_ad-ios_removed-theme': '{"hash":"old","css":"body{}"}',
      'adios_theme_cache_ad-ios_thm-alpha': '{"hash":"old","css":"body{}"}',
    });
    const session = createMemoryStorage();
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }

    new Function(
      'window',
      'document',
      'history',
      'localStorage',
      'sessionStorage',
      'MutationObserver',
      'console',
      bundle.runtimeJs
    )(mockWindow, mockDoc, mockHistory, storage, session, MockMutationObserver, mockWindow.console);

    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
      evaluate: () => void;
    };

    // LOC_1 on app.ad-ios.com -> thm-alpha + stale removedKey pruned
    expect(html.getAttribute('data-ag-theme')).toBe('thm-alpha');
    expect(html.getAttribute('data-ag-scope')).toBe('location');
    expect(storage.getItem('adios_active_theme_loc:LOC_1')).toBe('thm-alpha');
    expect(storage.has('adios_theme_cache_ad-ios_removed-theme')).toBe(false);
    expect(storage.has('adios_theme_cache_ad-ios_thm-alpha')).toBe(true);

    // LOC_2 -> thm-alpha; LOC_3 -> thm-beta
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_2/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('thm-alpha');

    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_3/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('thm-beta');

    // Unassigned location -> native GHL + clears active theme key + unmounts hosted style
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_UNASSIGNED/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();
    expect(html.getAttribute('data-ag-scope')).toBeNull();
    expect(html.getAttribute('data-ag-topbar')).toBeNull();
    expect(storage.has('adios_active_theme_loc:LOC_UNASSIGNED')).toBe(false);
    expect(mockDoc.getElementById('adios-hosted-css-ad-ios')).toBeNull();

    // /agency_dashboard with applyToAgency: false -> native GHL
    (mockWindow.location as { pathname: string }).pathname = '/agency_dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();

    // /login on app.ad-ios.com -> agency-global
    (mockWindow.location as { pathname: string }).pathname = '/login';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('agency-global');
    expect(html.getAttribute('data-ag-scope')).toBe('login');

    // Hard GoHighLevel hostname safety gate (escape hatch, including trailing-dot FQDNs)
    for (const blocked of [
      { hostname: 'app.gohighlevel.com', pathname: '/v2/location/LOC_1/dashboard' },
      { hostname: 'app.gohighlevel.com.', pathname: '/v2/location/LOC_1/dashboard' },
      { hostname: 'app.gohighlevel.com', pathname: '/login' },
      { hostname: 'app.gohighlevel.com.', pathname: '/login' },
      { hostname: 'sub.gohighlevel.com', pathname: '/v2/location/LOC_1/dashboard' },
      { hostname: 'sub.gohighlevel.com.', pathname: '/v2/location/LOC_1/dashboard' },
      { hostname: 'other-domain.example.com', pathname: '/v2/location/LOC_1/dashboard' },
    ]) {
      (mockWindow.location as { hostname: string; pathname: string }).hostname = blocked.hostname;
      (mockWindow.location as { hostname: string; pathname: string }).pathname = blocked.pathname;
      ctrl.evaluate();
      expect(html.getAttribute('data-ag-theme'), `${blocked.hostname}${blocked.pathname}`).toBeNull();
    }

    // Trailing-dot FQDN on allowedHost still activates the white-label theme
    (mockWindow.location as { hostname: string; pathname: string }).hostname = 'app.ad-ios.com.';
    (mockWindow.location as { hostname: string; pathname: string }).pathname = '/v2/location/LOC_1/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('thm-alpha');

    // Hosted loader snippet also strips trailing dots before checking *.gohighlevel.com
    const ghlJsSnippet = buildLoaderSnippet({
      origin: 'https://themes.ad-ios.com',
      slug: 'ad-ios',
      style: 'ghl-js',
    });
    const runSnippetWithHost = (hostname: string) => {
      const sHtml = createMockEl('html');
      const sHead = createMockEl('head');
      sHtml.appendChild(sHead);
      const sDoc = {
        documentElement: sHtml,
        head: sHead,
        getElementById: (id: string) => (sHtml.id === id ? sHtml : sHtml.querySelector('#' + id)),
        createElement: (tag: string) => createMockEl(tag),
        querySelector: (sel: string) => sHtml.querySelector(sel),
      };
      const sWin: Record<string, unknown> = {
        location: { hostname, pathname: '/v2/location/LOC_1/dashboard' },
      };
      const sStorage = createMemoryStorage({
        'adios_active_theme_loc:LOC_1': 'thm-alpha',
        'adios_theme_cache_ad-ios_thm-alpha': JSON.stringify({ hash: 'h1', css: 'body{}', fontUrls: [] }),
      });
      new Function('window', 'document', 'localStorage', ghlJsSnippet)(sWin, sDoc, sStorage);
      return {
        themeAttr: sHtml.getAttribute('data-ag-theme'),
        styleInjected: Boolean(sDoc.getElementById('adios-hosted-css-ad-ios')),
      };
    };

    expect(runSnippetWithHost('app.gohighlevel.com.')).toEqual({
      themeAttr: null,
      styleInjected: false,
    });
    expect(runSnippetWithHost('app.ad-ios.com.')).toEqual({
      themeAttr: 'thm-alpha',
      styleInjected: true,
    });
  });

  it('supports 0-theme reset in compileAgencyBundle and compileHostedScript and resets already-themed DOM + localStorage', () => {
    const agencyOff = createDefaultAgencyConfig();
    agencyOff.applyToLogin = false;
    agencyOff.applyToAgency = false;

    const resetBundle = compileAgencyBundle({
      slug: 'ad-ios',
      agencyDomain: 'app.ad-ios.com',
      locationThemes: [],
      agencyConfig: agencyOff,
    });

    expect(resetBundle.themeAssets).toEqual([]);
    expect(resetBundle.sidecarCss).toBe('');
    expect(resetBundle.cssBytes).toBe(0);
    expect(resetBundle.targetSummary).toContain('0 sub-accounts');
    expect(resetBundle.runtimeJs).toContain('register(');
    expect(() => new Function(resetBundle.loaderJs)).not.toThrow();
    expect(() => new Function(resetBundle.runtimeJs)).not.toThrow();

    const hostedEmpty = compileHostedScript([], { slug: 'ad-ios' });
    expect(hostedEmpty.themeAssets).toEqual([]);
    expect(hostedEmpty.sidecarCss).toBe('');
    expect(hostedEmpty.targetSummary).toContain('0 sub-accounts');

    // Pre-themed DOM + localStorage must cleanly reset to native GHL
    const html = createMockEl('html', {
      attrs: {
        'data-ag-theme': 'thm-alpha',
        'data-ag-scope': 'location',
        'data-ag-topbar': 'true',
      },
    });
    const head = createMockEl('head');
    const body = createMockEl('body');
    const staleStyle = createMockEl('style', { id: 'adios-hosted-css-ad-ios' });
    const staleBanner = createMockEl('div', { id: 'adios-welcome-banner' });
    head.appendChild(staleStyle);
    body.appendChild(staleBanner);
    html.appendChild(head);
    html.appendChild(body);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      currentScript: null,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const mockWindow: Record<string, unknown> = {
      location: { hostname: 'app.ad-ios.com', pathname: '/v2/location/LOC_1/dashboard', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };
    const storage = createMemoryStorage({
      'adios_active_theme_loc:LOC_1': 'thm-alpha',
      'adios_theme_cache_ad-ios_thm-alpha': '{"hash":"abc","css":"body{}"}',
    });
    const session = createMemoryStorage();
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }

    new Function(
      'window',
      'document',
      'history',
      'localStorage',
      'sessionStorage',
      'MutationObserver',
      'console',
      resetBundle.runtimeJs
    )(mockWindow, mockDoc, mockHistory, storage, session, MockMutationObserver, mockWindow.console);

    expect(html.getAttribute('data-ag-theme')).toBeNull();
    expect(html.getAttribute('data-ag-scope')).toBeNull();
    expect(html.getAttribute('data-ag-topbar')).toBeNull();
    expect(mockDoc.getElementById('adios-hosted-css-ad-ios')).toBeNull();
    expect(mockDoc.getElementById('adios-welcome-banner')).toBeNull();
    expect(storage.has('adios_active_theme_loc:LOC_1')).toBe(false);
    expect(storage.has('adios_theme_cache_ad-ios_thm-alpha')).toBe(false);
  });

  it('activates agency-global on /agency_dashboard only when applyToAgency is true, never leaks onto locations, and gates legacy themes on *.gohighlevel.com', () => {
    const agencyOn = createDefaultAgencyConfig();
    agencyOn.applyToAgency = true;
    agencyOn.applyToLogin = false;

    const bundle = compileAgencyBundle({
      slug: 'ad-ios',
      agencyDomain: 'app.ad-ios.com',
      locationThemes: [],
      agencyConfig: agencyOn,
    });

    expect(bundle.themeAssets.map((a) => a.key)).toEqual(['agency-global']);
    expect(bundle.targetSummary).toContain('0 sub-accounts');
    expect(bundle.targetSummary).toContain('Agency active');

    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    html.appendChild(head);
    html.appendChild(body);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      currentScript: null,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const mockWindow: Record<string, unknown> = {
      location: { hostname: 'app.ad-ios.com', pathname: '/agency_dashboard', search: '' },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };
    const storage = createMemoryStorage();
    const session = createMemoryStorage();
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }

    new Function(
      'window',
      'document',
      'history',
      'localStorage',
      'sessionStorage',
      'MutationObserver',
      'console',
      bundle.runtimeJs
    )(mockWindow, mockDoc, mockHistory, storage, session, MockMutationObserver, mockWindow.console);

    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as {
      register: (list: unknown[], opts?: { replace?: boolean }) => void;
      evaluate: () => void;
    };

    expect(html.getAttribute('data-ag-theme')).toBe('agency-global');
    expect(html.getAttribute('data-ag-scope')).toBe('agency');

    // Login stays native when applyToLogin is false
    (mockWindow.location as { pathname: string }).pathname = '/login';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();

    // Location stays native (agency-global never leaks to locations)
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_1/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();

    // gohighlevel.com blocks agency-global too
    (mockWindow.location as { hostname: string; pathname: string }).hostname = 'app.gohighlevel.com';
    (mockWindow.location as { pathname: string }).pathname = '/agency_dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();

    // Direct mode: 'locations' on ThemeConfig works via buildRuntimeThemePayload + compileTheme
    const locCfg = createDefaultThemeConfig();
    locCfg.id = 'direct-loc';
    locCfg.targeting.mode = 'locations';
    locCfg.targeting.locationIds = ['LOC_DIRECT_1', 'LOC_DIRECT_2'];
    const directOut = compileTheme(locCfg);
    new Function(
      'window',
      'document',
      'history',
      'localStorage',
      'sessionStorage',
      'MutationObserver',
      'console',
      directOut.js
    )(mockWindow, mockDoc, mockHistory, storage, session, MockMutationObserver, mockWindow.console);

    // Still blocked on app.gohighlevel.com
    (mockWindow.location as { hostname: string; pathname: string }).hostname = 'app.gohighlevel.com';
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_DIRECT_1/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();

    // Matches on white-label host for LOC_DIRECT_2, clears for LOC_OTHER
    (mockWindow.location as { hostname: string; pathname: string }).hostname = 'app.ad-ios.com';
    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_DIRECT_2/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBe('direct-loc');

    (mockWindow.location as { pathname: string }).pathname = '/v2/location/LOC_OTHER/dashboard';
    ctrl.evaluate();
    expect(html.getAttribute('data-ag-theme')).toBeNull();
  });

  it('classifies /login as login scope and activates agency-global even when AppUtils.Utilities.getCurrentLocation resolves a sub-account ID', async () => {
    const locTheme = createDefaultThemeConfig();
    locTheme.id = 'thm-alpha';
    locTheme.name = 'Alpha';

    const agencyOn = createDefaultAgencyConfig();
    agencyOn.applyToLogin = true;
    agencyOn.applyToAgency = false;
    agencyOn.login.enabled = true;

    const bundle = compileAgencyBundle({
      slug: 'ad-ios',
      agencyDomain: 'app.ad-ios.com',
      locationThemes: [{ theme: locTheme, locationIds: ['LOC_1'] }],
      agencyConfig: agencyOn,
    });

    const html = createMockEl('html');
    const head = createMockEl('head');
    const body = createMockEl('body');
    html.appendChild(head);
    html.appendChild(body);

    const mockDoc = {
      documentElement: html,
      head,
      body,
      currentScript: null,
      getElementById: (id: string) => (html.id === id ? html : html.querySelector('#' + id)),
      createElement: (tag: string) => createMockEl(tag),
      querySelector: (sel: string) => html.querySelector(sel),
      querySelectorAll: (sel: string) => html.querySelectorAll(sel),
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    let currentRoutePath = '/login';
    let getCurrentLocationCalls = 0;
    const mockWindow: Record<string, unknown> = {
      location: { hostname: 'app.ad-ios.com', pathname: '/login', search: '' },
      AppUtils: {
        RouteHelper: {
          getCurrentRoute: () => ({ path: currentRoutePath, fullPath: currentRoutePath }),
        },
        Utilities: {
          getCurrentLocation: () => {
            getCurrentLocationCalls += 1;
            return Promise.resolve({ id: 'LOC_1' });
          },
        },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(0,0,0)', color: 'rgb(255,255,255)' }),
      console: { group: () => {}, log: () => {}, table: () => {}, groupEnd: () => {}, warn: () => {} },
    };
    const storage = createMemoryStorage();
    const session = createMemoryStorage();
    const mockHistory = { pushState: () => {}, replaceState: () => {} };
    class MockMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }

    new Function(
      'window',
      'document',
      'history',
      'localStorage',
      'sessionStorage',
      'MutationObserver',
      'console',
      bundle.runtimeJs
    )(mockWindow, mockDoc, mockHistory, storage, session, MockMutationObserver, mockWindow.console);

    // Flush microtasks in case getCurrentLocation resolved asynchronously
    await Promise.resolve();
    await Promise.resolve();

    expect(getCurrentLocationCalls).toBe(0);
    expect(html.getAttribute('data-ag-theme')).toBe('agency-global');
    expect(html.getAttribute('data-ag-scope')).toBe('login');

    // Navigating to a sub-account route activates LOC_1's theme, then returning to /login restores agency-global
    const ctrl = mockWindow.__ADIOS_THEME_CONTROLLER__ as { evaluate: () => void };
    currentRoutePath = '/v2/location/LOC_1/dashboard';
    (mockWindow.location as { pathname: string }).pathname = currentRoutePath;
    ctrl.evaluate();
    await Promise.resolve();
    expect(html.getAttribute('data-ag-theme')).toBe('thm-alpha');
    expect(html.getAttribute('data-ag-scope')).toBe('location');

    currentRoutePath = '/login';
    (mockWindow.location as { pathname: string }).pathname = '/login';
    ctrl.evaluate();
    await Promise.resolve();
    expect(html.getAttribute('data-ag-theme')).toBe('agency-global');
    expect(html.getAttribute('data-ag-scope')).toBe('login');
  });
});
