import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  buildLoaderSnippet,
  compileHostedScript,
  createDefaultThemeConfig,
} from '../../src/engine';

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
