import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import * as engine from '../../src/engine';
import {
  buildLoaderSnippet,
  compileHostedScript,
  createDefaultAgencyConfig,
  createDefaultThemeConfig,
} from '../../src/engine';
// @ts-expect-error ESM JS module without .d.ts
import { createAppServer } from '../../server/index.mjs';
// @ts-expect-error ESM JS module without .d.ts
import { createMemoryStore } from '../../server/store.mjs';

async function loadDashboardFixtureHtml(): Promise<string> {
  const raw = await fs.readFile(
    path.resolve(process.cwd(), 'fixtures/classic/dashboard.html'),
    'utf8'
  );
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>GHL Hosted Delivery Test</title></head>
<body>
  <div id="app"><div class="pmd-app--panel-flat"><div class="pmd-app__side-dock-main-surface">${raw}</div></div></div>
</body>
</html>`;
}

async function loadBaselineCss(): Promise<string> {
  return fs.readFile(
    path.resolve(process.cwd(), 'src/components/preview/ghlBaseline.css'),
    'utf8'
  );
}

async function loadAgencyFixturePages(loaderJs: string): Promise<{
  dashboardHtml: string;
  loginHtml: string;
}> {
  const [dashboardRaw, loginRaw, baselineCss] = await Promise.all([
    fs.readFile(path.resolve(process.cwd(), 'fixtures/classic/dashboard.html'), 'utf8'),
    fs.readFile(path.resolve(process.cwd(), 'fixtures/classic/login.html'), 'utf8'),
    loadBaselineCss(),
  ]);
  const safeLoader = loaderJs.replace(/<\/script/gi, '<\\/script');

  return {
    dashboardHtml: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>GHL Agency Dashboard Fixture</title>
  <style>${baselineCss}</style>
  <script>${safeLoader}</script>
</head>
<body>
  <div id="app"><div class="pmd-app--panel-flat"><div class="pmd-app__side-dock-main-surface">${dashboardRaw}</div></div></div>
</body>
</html>`,
    loginHtml: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>GHL Agency Login Fixture</title>
  <style>${baselineCss}</style>
  <script>${safeLoader}</script>
</head>
<body>
  <div id="app"><div class="pmd-app--panel-flat"><div class="pmd-app__side-dock-main-surface">${loginRaw}</div></div></div>
</body>
</html>`,
  };
}

async function installAgencyHostRoutes(
  page: Page,
  serverBaseUrl: string,
  pages: { dashboardHtml: string; loginHtml: string }
): Promise<void> {
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' })
  );
  await page.route('https://fonts.gstatic.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' })
  );

  await page.route('https://themes.ad-ios.com/scripts/**', async (route) => {
    const req = route.request();
    const parsed = new URL(req.url());
    const targetUrl = `${serverBaseUrl}${parsed.pathname}${parsed.search}`;
    const res = await fetch(targetUrl, { method: req.method() });
    const headers: Record<string, string> = {};
    for (const name of [
      'content-type',
      'access-control-allow-origin',
      'cross-origin-resource-policy',
      'cache-control',
      'etag',
    ]) {
      const value = res.headers.get(name);
      if (value) headers[name] = value;
    }
    const body = Buffer.from(await res.arrayBuffer());
    await route.fulfill({
      status: res.status,
      headers,
      body,
    });
  });

  const fulfillAppHost = (route: Parameters<Parameters<Page['route']>[1]>[0]) => {
    const parsed = new URL(route.request().url());
    if (parsed.pathname === '/favicon.ico') {
      return route.fulfill({ status: 204, body: '' });
    }
    if (parsed.pathname === '/seed') {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>seed</body></html>',
      });
    }
    if (/^\/login/i.test(parsed.pathname)) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: pages.loginHtml,
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: pages.dashboardHtml,
    });
  };

  await page.route('https://app.ad-ios.com/**', fulfillAppHost);
  await page.route('https://app.gohighlevel.com/**', fulfillAppHost);
}

function buildTwoSubaccountHostedBundle() {
  const locA = createDefaultThemeConfig();
  locA.id = 'client-alpha';
  locA.name = 'Client Alpha';
  locA.targeting.mode = 'single';
  locA.targeting.locationId = 'LOC_ALPHA';
  locA.targeting.applyToAgency = false;
  locA.targeting.applyToLogin = false;
  locA.palette.sidebarBg = '#112233';

  const locB = createDefaultThemeConfig();
  locB.id = 'client-beta';
  locB.name = 'Client Beta';
  locB.targeting.mode = 'single';
  locB.targeting.locationId = 'LOC_BETA';
  locB.targeting.applyToAgency = false;
  locB.targeting.applyToLogin = false;
  locB.palette.sidebarBg = '#331122';

  return compileHostedScript([locA, locB], {
    slug: 'agency-p4',
    compact: true,
    origin: 'http://127.0.0.1:4173',
  });
}

test.describe('P4 Hosted Delivery — Per-Subaccount Isolation, Hash Cache & CSP Fallback', () => {
  test('mounts only active sub-account CSS, swaps on location change, unmounts on unthemed route, and uses hash-versioned localStorage', async ({
    page,
  }) => {
    const fixtureHtml = await loadDashboardFixtureHtml();
    const hosted = buildTwoSubaccountHostedBundle();
    const cssRequests: string[] = [];

    await page.route('https://fonts.googleapis.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' })
    );
    await page.route('http://127.0.0.1:4173/v2/location/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: fixtureHtml })
    );
    await page.route('http://127.0.0.1:4173/scripts/**', (route) => {
      const url = route.request().url();
      const file = url.slice(url.lastIndexOf('/') + 1);
      if (file === hosted.filename) {
        return route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: hosted.loaderJs,
        });
      }
      if (file === hosted.runtimeFilename) {
        return route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: hosted.runtimeJs,
        });
      }
      const themeAsset = hosted.themeAssets.find((t) => t.cssFilename === file);
      if (themeAsset) {
        cssRequests.push(file);
        return route.fulfill({
          status: 200,
          contentType: 'text/css',
          body: themeAsset.css,
        });
      }
      return route.fulfill({ status: 404, body: 'Not Found' });
    });

    const alphaAsset = hosted.themeAssets.find((t) => t.key === 'client-alpha')!;
    const betaAsset = hosted.themeAssets.find((t) => t.key === 'client-beta')!;
    const loaderSnippet = buildLoaderSnippet({
      origin: 'http://127.0.0.1:4173',
      slug: hosted.slug,
      style: 'ghl-js',
    });

    // 1. Navigate to LOC_ALPHA and execute 1-Paste Custom JS loader
    await page.goto('http://127.0.0.1:4173/v2/location/LOC_ALPHA/dashboard');
    await page.addScriptTag({ content: loaderSnippet });

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const el = document.getElementById('adios-hosted-css-agency-p4');
          return el ? el.getAttribute('data-css-hash') : null;
        })
      )
      .toBe(alphaAsset.cssHash);

    // Only LOC_ALPHA CSS was fetched (LOC_BETA is NOT in DOM or fetched)
    expect(cssRequests).toEqual([alphaAsset.cssFilename]);
    await expect
      .poll(() =>
        page.evaluate(
          () => getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor
        )
      )
      .toBe('rgb(17, 34, 51)'); // #112233

    // 2. SPA-navigate to LOC_BETA -> swaps mounted CSS to beta only
    await page.evaluate(() => {
      history.pushState({}, '', '/v2/location/LOC_BETA/dashboard');
    });
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const el = document.getElementById('adios-hosted-css-agency-p4');
          return el ? el.getAttribute('data-css-hash') : null;
        })
      )
      .toBe(betaAsset.cssHash);

    expect(cssRequests).toEqual([alphaAsset.cssFilename, betaAsset.cssFilename]);
    await expect
      .poll(() =>
        page.evaluate(
          () => getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor
        )
      )
      .toBe('rgb(51, 17, 34)'); // #331122

    // 3. SPA-navigate back to LOC_ALPHA -> served from hash-versioned localStorage (NO extra CSS fetch!)
    await page.evaluate(() => {
      history.pushState({}, '', '/v2/location/LOC_ALPHA/dashboard');
    });
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const el = document.getElementById('adios-hosted-css-agency-p4');
          return el ? el.getAttribute('data-css-hash') : null;
        })
      )
      .toBe(alphaAsset.cssHash);
    expect(cssRequests).toEqual([alphaAsset.cssFilename, betaAsset.cssFilename]);

    // 4. SPA-navigate to an unthemed sub-account -> mounted style is removed completely
    await page.evaluate(() => {
      history.pushState({}, '', '/v2/location/LOC_UNTHEMED/dashboard');
    });
    await expect
      .poll(async () =>
        page.evaluate(() => Boolean(document.getElementById('adios-hosted-css-agency-p4')))
      )
      .toBe(false);
  });

  test('falls back to <link rel="stylesheet"> if fetch() fails, and respects data-css-mode="external"', async ({
    page,
  }) => {
    const fixtureHtml = await loadDashboardFixtureHtml();
    const hosted = buildTwoSubaccountHostedBundle();
    const alphaAsset = hosted.themeAssets.find((t) => t.key === 'client-alpha')!;

    await page.route('https://fonts.googleapis.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' })
    );
    await page.route('http://127.0.0.1:4173/v2/location/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: fixtureHtml })
    );
    await page.route('http://127.0.0.1:4173/scripts/**', (route) => {
      const url = route.request().url();
      const file = url.slice(url.lastIndexOf('/') + 1);
      if (file === hosted.filename) {
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: hosted.loaderJs });
      }
      if (file === hosted.runtimeFilename) {
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: hosted.runtimeJs });
      }
      if (file === alphaAsset.cssFilename) {
        return route.fulfill({ status: 200, contentType: 'text/css', body: alphaAsset.css });
      }
      return route.fulfill({ status: 404, body: 'Not Found' });
    });

    // Simulate CSP connect-src blocking window.fetch
    await page.addInitScript(() => {
      window.fetch = () => Promise.reject(new TypeError('Blocked by CSP connect-src'));
    });

    await page.goto('http://127.0.0.1:4173/v2/location/LOC_ALPHA/dashboard');
    await page.addScriptTag({
      content: buildLoaderSnippet({
        origin: 'http://127.0.0.1:4173',
        slug: hosted.slug,
        style: 'ghl-js',
      }),
    });

    // Runtime falls back to <link id="adios-hosted-css-agency-p4" rel="stylesheet">
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const el = document.getElementById('adios-hosted-css-agency-p4');
          return el ? `${el.tagName}:${el.getAttribute('data-css-hash')}` : null;
        })
      )
      .toBe(`LINK:${alphaAsset.cssHash}`);

    // Navigating to unthemed route cleans up the fallback <link>
    await page.evaluate(() => {
      history.pushState({}, '', '/v2/location/LOC_UNTHEMED/dashboard');
    });
    await expect
      .poll(async () =>
        page.evaluate(() => Boolean(document.getElementById('adios-hosted-css-agency-p4')))
      )
      .toBe(false);

    // Now test 2-Line Split external mode: never mounts <style>/<link> or touches localStorage CSS
    await page.goto('http://127.0.0.1:4173/v2/location/LOC_ALPHA/dashboard');
    await page.evaluate(() => localStorage.clear());
    await page.addScriptTag({
      content: buildLoaderSnippet({
        origin: 'http://127.0.0.1:4173',
        slug: hosted.slug,
        style: 'split-js',
      }),
    });

    await expect
      .poll(async () =>
        page.evaluate(() => document.documentElement.getAttribute('data-ag-theme'))
      )
      .toBe('client-alpha');

    const externalCheck = await page.evaluate(() => ({
      hasHostedStyle: Boolean(document.getElementById('adios-hosted-css-agency-p4')),
      hasCssCache: Boolean(localStorage.getItem('adios_theme_cache_agency-p4_client-alpha')),
    }));
    expect(externalCheck).toEqual({ hasHostedStyle: false, hasCssCache: false });
  });
});

test.describe('Single-Agency Bundle E2E — Explicit Assignment, Overrides, 0-Theme Reset & gohighlevel.com Escape Hatch', () => {
  let tmpDir: string;
  let serverBaseUrl: string;
  let closeApp: () => Promise<void>;

  test.beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adios-e2e-agency-'));
    const store = createMemoryStore({ slug: 'ad-ios' });
    const app = createAppServer({
      scriptsDir: tmpDir,
      distDir: tmpDir,
      publicBaseUrl: 'https://themes.ad-ios.com',
      store,
      compiler: engine,
    });
    await app.init();
    await new Promise<void>((resolve) => {
      app.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = app.server.address() as AddressInfo;
    serverBaseUrl = `http://127.0.0.1:${addr.port}`;
    closeApp = () => app.close();
  });

  test.afterEach(async () => {
    await closeApp();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function createThemeViaApi(name: string, sidebarBg: string): Promise<{ id: string; name: string }> {
    const cfg = createDefaultThemeConfig();
    cfg.name = name;
    cfg.palette.sidebarBg = sidebarBg;
    const res = await fetch(`${serverBaseUrl}/api/themes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, config: cfg }),
    });
    expect(res.status).toBe(201);
    const json = (await res.json()) as { ok: boolean; theme: { id: string; name: string } };
    expect(json.ok).toBe(true);
    return json.theme;
  }

  async function updateAgencyConfigViaApi(
    opts: { applyToLogin: boolean; applyToAgency: boolean; deploy?: boolean }
  ) {
    const agencyConfig = createDefaultAgencyConfig();
    agencyConfig.applyToLogin = opts.applyToLogin;
    agencyConfig.applyToAgency = opts.applyToAgency;
    agencyConfig.login.enabled = opts.applyToLogin;
    const res = await fetch(`${serverBaseUrl}/api/agency/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agencyConfig, deploy: Boolean(opts.deploy), compact: true }),
    });
    expect(res.status).toBe(200);
    return res.json() as Promise<{
      ok: boolean;
      deployed: boolean;
      deployment?: {
        runtimeHash: string | null;
        targetSummary: string;
        themeCount: number;
        loaders: { ghlJs: string };
      };
    }>;
  }

  async function deployViaApi(params: {
    themeId: string;
    assignLocationIds?: string[];
    unassignLocationIds?: string[];
  }) {
    const res = await fetch(`${serverBaseUrl}/api/agency/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        themeId: params.themeId,
        assignLocationIds: params.assignLocationIds ?? [],
        unassignLocationIds: params.unassignLocationIds ?? [],
        compact: true,
      }),
    });
    expect(res.status).toBe(200);
    return res.json() as Promise<{
      ok: boolean;
      deployment: {
        scriptUrl: string;
        runtimeHash: string | null;
        targetSummary: string;
        themeCount: number;
        loaders: { ghlJs: string };
      };
    }>;
  }

  test('applies assigned theme only to LOC_1, stays native on unassigned locations & agency view, and themes /login via agency-global', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const themeA = await createThemeViaApi('Theme Alpha', '#1E1B4B');
    await updateAgencyConfigViaApi({ applyToLogin: true, applyToAgency: false, deploy: false });
    const deployed = await deployViaApi({
      themeId: themeA.id,
      assignLocationIds: ['LOC_1'],
    });
    expect(deployed.deployment.scriptUrl).toBe('https://themes.ad-ios.com/scripts/ad-ios.js');

    const pages = await loadAgencyFixturePages(deployed.deployment.loaders.ghlJs);
    await installAgencyHostRoutes(page, serverBaseUrl, pages);

    // 1. Assigned location LOC_1 receives Theme Alpha
    await page.goto('https://app.ad-ios.com/v2/location/LOC_1/dashboard');
    await expect
      .poll(() =>
        page.evaluate(() => ({
          themeAttr: document.documentElement.getAttribute('data-ag-theme'),
          styleTag: document.getElementById('adios-hosted-css-ad-ios')?.tagName ?? null,
          sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
        }))
      )
      .toEqual({
        themeAttr: themeA.id,
        styleTag: 'STYLE',
        sidebarBg: 'rgb(30, 27, 75)', // #1E1B4B
      });

    // 2. Unassigned location stays 100% native GHL
    await page.goto('https://app.ad-ios.com/v2/location/LOC_UNASSIGNED/dashboard');
    await expect
      .poll(() =>
        page.evaluate(() => ({
          hasController: Boolean(
            (window as unknown as { __ADIOS_THEME_CONTROLLER__?: unknown })
              .__ADIOS_THEME_CONTROLLER__
          ),
          locationAttr: document.documentElement.getAttribute('data-ghl-location-id'),
        }))
      )
      .toEqual({ hasController: true, locationAttr: 'LOC_UNASSIGNED' });

    const unassignedCheck = await page.evaluate(() => ({
      themeAttr: document.documentElement.getAttribute('data-ag-theme'),
      hasStyle: Boolean(document.getElementById('adios-hosted-css-ad-ios')),
      sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
    }));
    expect(unassignedCheck).toEqual({
      themeAttr: null,
      hasStyle: false,
      sidebarBg: 'rgb(24, 34, 48)', // Native #182230
    });

    // 3. Agency dashboard stays native GHL because applyToAgency is false
    await page.goto('https://app.ad-ios.com/agency_dashboard');
    await expect
      .poll(() =>
        page.evaluate(() => ({
          hasController: Boolean(
            (window as unknown as { __ADIOS_THEME_CONTROLLER__?: unknown })
              .__ADIOS_THEME_CONTROLLER__
          ),
          locationAttr: document.documentElement.getAttribute('data-ghl-location-id'),
        }))
      )
      .toEqual({ hasController: true, locationAttr: null });

    const agencyCheck = await page.evaluate(() => ({
      themeAttr: document.documentElement.getAttribute('data-ag-theme'),
      hasStyle: Boolean(document.getElementById('adios-hosted-css-ad-ios')),
      sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
    }));
    expect(agencyCheck).toEqual({
      themeAttr: null,
      hasStyle: false,
      sidebarBg: 'rgb(24, 34, 48)',
    });

    // 4. Login route gets agency-global theme
    await page.goto('https://app.ad-ios.com/login');
    await expect
      .poll(() =>
        page.evaluate(() => ({
          themeAttr: document.documentElement.getAttribute('data-ag-theme'),
          hasStyle: Boolean(document.getElementById('adios-hosted-css-ad-ios')),
          loginBgImage: getComputedStyle(document.querySelector('section.hl_login')!).backgroundImage,
        }))
      )
      .toEqual({
        themeAttr: 'agency-global',
        hasStyle: true,
        loginBgImage: expect.stringContaining('gradient'),
      });

    expect(pageErrors).toEqual([]);
  });

  test('override swap (Theme A -> Theme B on LOC_1) updates mounted theme and sidebar background on reload', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const themeA = await createThemeViaApi('Theme Alpha', '#1E1B4B');
    const themeB = await createThemeViaApi('Theme Beta', '#064E3B');

    const initialDeploy = await deployViaApi({
      themeId: themeA.id,
      assignLocationIds: ['LOC_1'],
    });
    const pages = await loadAgencyFixturePages(initialDeploy.deployment.loaders.ghlJs);
    await installAgencyHostRoutes(page, serverBaseUrl, pages);

    await page.goto('https://app.ad-ios.com/v2/location/LOC_1/dashboard');
    await expect
      .poll(() =>
        page.evaluate((expectedId) => ({
          themeAttr: document.documentElement.getAttribute('data-ag-theme'),
          sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
          activeCache: localStorage.getItem('adios_active_theme_loc:LOC_1'),
          cssCached: Boolean(localStorage.getItem(`adios_theme_cache_ad-ios_${expectedId}`)),
        }), themeA.id)
      )
      .toEqual({
        themeAttr: themeA.id,
        sidebarBg: 'rgb(30, 27, 75)', // #1E1B4B
        activeCache: themeA.id,
        cssCached: true,
      });

    // Override LOC_1 with Theme B (same permanent loader remains installed in the page)
    await deployViaApi({
      themeId: themeB.id,
      assignLocationIds: ['LOC_1'],
    });

    await page.reload();
    await expect
      .poll(() =>
        page.evaluate(
          ({ expectedA, expectedB }) => ({
            themeAttr: document.documentElement.getAttribute('data-ag-theme'),
            sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
            activeCache: localStorage.getItem('adios_active_theme_loc:LOC_1'),
            hasThemeBCache: Boolean(localStorage.getItem(`adios_theme_cache_ad-ios_${expectedB}`)),
            hasThemeACache: Boolean(localStorage.getItem(`adios_theme_cache_ad-ios_${expectedA}`)),
          }),
          { expectedA: themeA.id, expectedB: themeB.id }
        )
      )
      .toEqual({
        themeAttr: themeB.id,
        sidebarBg: 'rgb(6, 78, 59)', // #064E3B
        activeCache: themeB.id,
        hasThemeBCache: true,
        hasThemeACache: false,
      });

    expect(pageErrors).toEqual([]);
  });

  test('unassigning LOC_1 and disabling login compiles 0-theme reset, unmounts style, restores native sidebar, and prunes localStorage', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const themeB = await createThemeViaApi('Theme Beta', '#064E3B');
    await updateAgencyConfigViaApi({ applyToLogin: true, applyToAgency: false, deploy: false });
    const initialDeploy = await deployViaApi({
      themeId: themeB.id,
      assignLocationIds: ['LOC_1'],
    });

    const pages = await loadAgencyFixturePages(initialDeploy.deployment.loaders.ghlJs);
    await installAgencyHostRoutes(page, serverBaseUrl, pages);

    await page.goto('https://app.ad-ios.com/v2/location/LOC_1/dashboard');
    await expect
      .poll(() =>
        page.evaluate((expectedB) => ({
          themeAttr: document.documentElement.getAttribute('data-ag-theme'),
          sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
          activeKey: localStorage.getItem('adios_active_theme_loc:LOC_1'),
          hasThemeBCache: Boolean(localStorage.getItem(`adios_theme_cache_ad-ios_${expectedB}`)),
        }), themeB.id)
      )
      .toEqual({
        themeAttr: themeB.id,
        sidebarBg: 'rgb(6, 78, 59)',
        activeKey: themeB.id,
        hasThemeBCache: true,
      });

    // Seed an extra stale theme cache key alongside the live cache
    await page.evaluate(() => {
      localStorage.setItem(
        'adios_theme_cache_ad-ios_stale-removed',
        JSON.stringify({ hash: 'deadbeef', css: '/* stale */' })
      );
    });

    // Unassign LOC_1 and disable applyToLogin -> 0-theme reset live behind /scripts/ad-ios.js
    await deployViaApi({
      themeId: themeB.id,
      assignLocationIds: [],
      unassignLocationIds: ['LOC_1'],
    });
    const resetRes = await updateAgencyConfigViaApi({
      applyToLogin: false,
      applyToAgency: false,
      deploy: true,
    });
    expect(resetRes.deployed).toBe(true);
    expect(resetRes.deployment?.themeCount).toBe(0);
    expect(resetRes.deployment?.targetSummary).toBe('0 sub-accounts (Default GHL reset)');

    await page.reload();
    await expect
      .poll(() =>
        page.evaluate((expectedB) => ({
          hasController: Boolean(
            (window as unknown as { __ADIOS_THEME_CONTROLLER__?: unknown })
              .__ADIOS_THEME_CONTROLLER__
          ),
          themeAttr: document.documentElement.getAttribute('data-ag-theme'),
          hasStyleEl: Boolean(document.getElementById('adios-hosted-css-ad-ios')),
          sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
          activeKey: localStorage.getItem('adios_active_theme_loc:LOC_1'),
          themeBCache: localStorage.getItem(`adios_theme_cache_ad-ios_${expectedB}`),
          staleCache: localStorage.getItem('adios_theme_cache_ad-ios_stale-removed'),
        }), themeB.id)
      )
      .toEqual({
        hasController: true,
        themeAttr: null,
        hasStyleEl: false,
        sidebarBg: 'rgb(24, 34, 48)', // Native #182230 restored
        activeKey: null,
        themeBCache: null,
        staleCache: null,
      });

    expect(pageErrors).toEqual([]);
  });

  test('hard app.gohighlevel.com escape hatch stays 100% native on dashboard and login even with pre-cached localStorage keys', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const themeA = await createThemeViaApi('Theme Alpha', '#1E1B4B');
    await updateAgencyConfigViaApi({ applyToLogin: true, applyToAgency: false, deploy: false });
    const deployed = await deployViaApi({
      themeId: themeA.id,
      assignLocationIds: ['LOC_1'],
    });

    const pages = await loadAgencyFixturePages(deployed.deployment.loaders.ghlJs);
    await installAgencyHostRoutes(page, serverBaseUrl, pages);

    // Seed pre-cached localStorage keys directly on the app.gohighlevel.com origin
    await page.goto('https://app.gohighlevel.com/seed');
    await page.evaluate((themeId) => {
      localStorage.setItem('adios_active_theme_loc:LOC_1', themeId);
      localStorage.setItem(
        `adios_theme_cache_ad-ios_${themeId}`,
        JSON.stringify({
          hash: 'seeded123',
          css: '#sidebar-v2 { background-color: #1E1B4B !important; }',
          fontUrls: [],
        })
      );
      localStorage.setItem('adios_active_theme_login', 'agency-global');
      localStorage.setItem(
        'adios_theme_cache_ad-ios_agency-global',
        JSON.stringify({
          hash: 'seeded456',
          css: 'section.hl_login { background: linear-gradient(135deg, #1E1B4B, #06B6D4) !important; }',
          fontUrls: [],
        })
      );
    }, themeA.id);

    // 1. Sub-account route on app.gohighlevel.com stays 100% native GHL
    await page.goto('https://app.gohighlevel.com/v2/location/LOC_1/dashboard');
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(
          (window as unknown as { __ADIOS_THEME_CONTROLLER__?: unknown })
            .__ADIOS_THEME_CONTROLLER__
        ))
      )
      .toBe(true);

    const ghlLocCheck = await page.evaluate(() => ({
      hostname: window.location.hostname,
      themeAttr: document.documentElement.getAttribute('data-ag-theme'),
      hasStyleEl: Boolean(document.getElementById('adios-hosted-css-ad-ios')),
      sidebarBg: getComputedStyle(document.getElementById('sidebar-v2')!).backgroundColor,
    }));
    expect(ghlLocCheck).toEqual({
      hostname: 'app.gohighlevel.com',
      themeAttr: null,
      hasStyleEl: false,
      sidebarBg: 'rgb(24, 34, 48)', // Native #182230
    });

    // 2. Login route on app.gohighlevel.com stays 100% native GHL
    await page.goto('https://app.gohighlevel.com/login');
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(
          (window as unknown as { __ADIOS_THEME_CONTROLLER__?: unknown })
            .__ADIOS_THEME_CONTROLLER__
        ))
      )
      .toBe(true);

    const ghlLoginCheck = await page.evaluate(() => {
      const loginSection = document.querySelector('section.hl_login')!;
      const computed = getComputedStyle(loginSection);
      return {
        hostname: window.location.hostname,
        themeAttr: document.documentElement.getAttribute('data-ag-theme'),
        hasStyleEl: Boolean(document.getElementById('adios-hosted-css-ad-ios')),
        loginBgImage: computed.backgroundImage,
        loginBgColor: computed.backgroundColor,
      };
    });
    expect(ghlLoginCheck).toEqual({
      hostname: 'app.gohighlevel.com',
      themeAttr: null,
      hasStyleEl: false,
      loginBgImage: 'none',
      loginBgColor: 'rgb(249, 250, 251)', // Native #f9fafb
    });

    expect(pageErrors).toEqual([]);
  });
});
