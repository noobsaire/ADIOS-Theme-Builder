import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../src/engine';
import {
  compileHostedScript,
  createDefaultAgencyConfig,
  createDefaultThemeConfig,
} from '../../src/engine';
// @ts-expect-error ESM JS module without .d.ts
import { loadDefaultCompiler, publishAgencyBundle } from '../agencyCompiler.mjs';
// @ts-expect-error ESM JS module without .d.ts
import { createAppServer } from '../index.mjs';
// @ts-expect-error ESM JS module without .d.ts
import { createMemoryStore } from '../store.mjs';

describe('server/index.mjs P4 immutable hosted assets & retention', () => {
  let tmpDir: string;
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adios-p4-server-'));
    const { server, ensureScriptsDir } = createAppServer({
      scriptsDir: tmpDir,
      distDir: tmpDir,
      publicBaseUrl: 'https://themes.ad-ios.com',
    });
    await ensureScriptsDir();
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () => new Promise<void>((resolve, reject) => server.close((e?: Error) => (e ? reject(e) : resolve())));
  });

  afterEach(async () => {
    await closeServer();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  function buildPublishPayload(slug: string, primaryHex: string) {
    const t1 = createDefaultThemeConfig();
    t1.id = 'base-theme';
    t1.name = 'Base Theme';
    t1.targeting.mode = 'all';
    t1.palette.primary = primaryHex;

    const t2 = createDefaultThemeConfig();
    t2.id = 'loc-override';
    t2.name = 'Loc Override';
    t2.targeting.mode = 'single';
    t2.targeting.locationId = 'LOC_VIP_1';
    t2.palette.primary = primaryHex;

    const hosted = compileHostedScript([t1, t2], { slug, compact: true });
    return {
      hosted,
      body: {
        slug: hosted.slug,
        loaderJs: hosted.loaderJs,
        runtimeJs: hosted.runtimeJs,
        runtimeHash: hosted.runtimeHash,
        themeAssets: hosted.themeAssets.map((t) => ({
          key: t.key,
          name: t.name,
          css: t.css,
          cssHash: t.cssHash,
        })),
        sidecarCss: hosted.sidecarCss,
        meta: {
          themeName: 'Test Bundle',
          mode: 'bundle',
          targetSummary: hosted.targetSummary,
          locationId: hosted.locationId,
        },
      },
    };
  }

  it('publishes immutable hashed assets behind stable entry, serves correct Cache-Control & 304, and rejects hash mismatch', async () => {
    const { hosted, body } = buildPublishPayload('agency-prod', '#2563EB');

    // Hash mismatch must return 400
    const badRes = await fetch(`${baseUrl}/api/scripts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, runtimeHash: '000000000000' }),
    });
    expect(badRes.status).toBe(400);

    // Valid publish returns 200 with hashes and URLs
    const pubRes = await fetch(`${baseUrl}/api/scripts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(pubRes.status).toBe(200);
    const pubData = await pubRes.json();
    expect(pubData.ok).toBe(true);
    expect(pubData.runtimeFilename).toBe(hosted.runtimeFilename);
    expect(pubData.themes).toHaveLength(2);

    // Stable entry pointer gets short must-revalidate + ETag
    const entryRes = await fetch(`${baseUrl}/scripts/agency-prod.js`);
    expect(entryRes.status).toBe(200);
    expect(entryRes.headers.get('cache-control')).toBe('public, max-age=60, must-revalidate');
    expect(entryRes.headers.get('access-control-allow-origin')).toBe('*');
    const etag = entryRes.headers.get('etag');
    expect(etag).toBeTruthy();

    const notMod = await fetch(`${baseUrl}/scripts/agency-prod.js`, {
      headers: { 'If-None-Match': etag! },
    });
    expect(notMod.status).toBe(304);

    // Immutable runtime & per-theme CSS get 1-year immutable header
    const rtRes = await fetch(`${baseUrl}/scripts/${hosted.runtimeFilename}`);
    expect(rtRes.status).toBe(200);
    expect(rtRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const cssFile = hosted.themeAssets[0].cssFilename;
    const cssRes = await fetch(`${baseUrl}/scripts/${cssFile}`);
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(cssRes.headers.get('content-type')).toContain('text/css');

    // GET /api/scripts lists only the stable entry (not .runtime.<hash>.js)
    const listRes = await fetch(`${baseUrl}/api/scripts`);
    const listData = await listRes.json();
    expect(listData.scripts).toHaveLength(1);
    expect(listData.scripts[0].slug).toBe('agency-prod');
    expect(listData.scripts[0].runtimeHash).toBe(hosted.runtimeHash);
    expect(listData.scripts[0].themes).toHaveLength(2);
  });

  it('retains 1 previous release across republishes, prunes older orphans, and cleans up all files on DELETE', async () => {
    const r1 = buildPublishPayload('retention-test', '#111111');
    const r2 = buildPublishPayload('retention-test', '#222222');
    const r3 = buildPublishPayload('retention-test', '#333333');

    // Publish 1
    expect((await fetch(`${baseUrl}/api/scripts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r1.body),
    })).status).toBe(200);

    // Publish 2: r1 hashed files must STILL be served (1-release retention)
    expect((await fetch(`${baseUrl}/api/scripts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r2.body),
    })).status).toBe(200);
    expect((await fetch(`${baseUrl}/scripts/${r1.hosted.themeAssets[0].cssFilename}`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/scripts/${r2.hosted.themeAssets[0].cssFilename}`)).status).toBe(200);

    // Publish 3: r2 retained, r1 pruned (404)
    expect((await fetch(`${baseUrl}/api/scripts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(r3.body),
    })).status).toBe(200);
    expect((await fetch(`${baseUrl}/scripts/${r1.hosted.themeAssets[0].cssFilename}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/scripts/${r2.hosted.themeAssets[0].cssFilename}`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/scripts/${r3.hosted.themeAssets[0].cssFilename}`)).status).toBe(200);

    // DELETE removes stable, meta, and ALL hashed files for the slug
    const delRes = await fetch(`${baseUrl}/api/scripts/retention-test`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);
    const remaining = await fs.readdir(tmpDir);
    expect(remaining).toEqual([]);
  });

  it('allows legacy POST /api/scripts 0-theme reset (themeAssets: [], sidecarCss: "") and unlinks stale <slug>.css', async () => {
    const initial = buildPublishPayload('legacy-reset', '#2563EB');
    expect(
      (
        await fetch(`${baseUrl}/api/scripts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(initial.body),
        })
      ).status
    ).toBe(200);
    expect((await fetch(`${baseUrl}/scripts/legacy-reset.css`)).status).toBe(200);

    const resetHosted = compileHostedScript([], { slug: 'legacy-reset', compact: true });
    const resetRes = await fetch(`${baseUrl}/api/scripts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: resetHosted.slug,
        loaderJs: resetHosted.loaderJs,
        runtimeJs: resetHosted.runtimeJs,
        runtimeHash: resetHosted.runtimeHash,
        themeAssets: [],
        sidecarCss: '',
        meta: {
          themeName: 'Reset',
          mode: 'bundle',
          targetSummary: resetHosted.targetSummary,
          locationId: '',
        },
      }),
    });
    expect(resetRes.status).toBe(200);
    const resetData = await resetRes.json();
    expect(resetData.ok).toBe(true);
    expect(resetData.themes).toEqual([]);
    expect(resetData.cssBytes).toBe(0);
    expect((await fetch(`${baseUrl}/scripts/legacy-reset.css`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/scripts/${initial.hosted.runtimeFilename}`)).status).toBe(200);
  });
});

describe('Single-script agency API & Postgres/memory server compilation', () => {
  let tmpDir: string;
  let baseUrl: string;
  let store: ReturnType<typeof createMemoryStore>;
  let closeApp: () => Promise<void>;
  let mockGhlFetch: ReturnType<typeof vi.fn>;
  let ghlStatusOverride: number | null;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adios-agency-server-'));
    ghlStatusOverride = null;
    mockGhlFetch = vi.fn(async (url: string) => {
      if (ghlStatusOverride === 401) {
        return new Response(JSON.stringify({ message: 'Rejected test-pit token' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const parsed = new URL(url);
      expect(parsed.searchParams.get('companyId')).toBe('COMP_1');
      return new Response(
        JSON.stringify({
          locations: [
            { id: 'LOC_1', name: 'Alpha Dental', email: 'alpha@example.com' },
            { id: 'LOC_2', name: 'Beta MedSpa', email: 'beta@example.com' },
            { id: 'LOC_3', name: 'Gamma Roofing', email: 'gamma@example.com' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    store = createMemoryStore({ slug: 'ad-ios', ghlCompanyId: 'COMP_1' });
    const app = createAppServer({
      scriptsDir: tmpDir,
      distDir: tmpDir,
      publicBaseUrl: 'https://themes.ad-ios.com',
      store,
      compiler: engine,
      ghlToken: 'test-pit',
      ghlCompanyId: 'COMP_1',
      fetchImpl: mockGhlFetch,
    });

    // Intentionally listen WITHOUT calling app.init() first to verify lazy init on /api/*
    await new Promise<void>((resolve) => {
      app.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = app.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeApp = () => app.close();
  });

  afterEach(async () => {
    await closeApp();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('bootstraps agency, handles theme CRUD + 409 conflicts + draft rename, syncs GHL, deploys/overrides/resets, cascades delete, and compiles agency-global', async () => {
    // 1. Healthz reports storageMode
    const healthRes = await fetch(`${baseUrl}/healthz`);
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.storageMode).toBe('memory');

    // 2. GET /api/bootstrap before first deploy
    const bootRes = await fetch(`${baseUrl}/api/bootstrap`);
    expect(bootRes.status).toBe(200);
    const bootData = await bootRes.json();
    expect(bootData).toMatchObject({
      ok: true,
      ghlConfigured: true,
      storageMode: 'memory',
      publicBaseUrl: 'https://themes.ad-ios.com',
      themes: [],
      locations: [],
      assignments: [],
    });
    expect(bootData.agency.slug).toBe('ad-ios');
    expect(bootData.deployment).toMatchObject({
      slug: 'ad-ios',
      scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
      runtimeHash: null,
      runtimeFilename: null,
      deployedAt: null,
      themeCount: 0,
      assignedLocationCount: 0,
      themeAssets: [],
    });
    expect(bootData.deployment.loaders.ghlJs).toContain('https://themes.ad-ios.com/scripts/ad-ios.js');
    expect(bootData.deployment.loaders.splitSnippet).toContain('https://themes.ad-ios.com/scripts/ad-ios.css');
    expect(bootData.deployment.loaders.scriptTag).toContain('https://themes.ad-ios.com/scripts/ad-ios.js');
    expect(JSON.stringify(bootData)).not.toContain('test-pit');

    // 3. POST /api/themes creates Theme A & Theme B; case-insensitive duplicate returns 409 DUPLICATE_NAME
    const cfgA = createDefaultThemeConfig();
    cfgA.palette.primary = '#2563EB';
    const cfgB = createDefaultThemeConfig();
    cfgB.palette.primary = '#059669';

    const createARes = await fetch(`${baseUrl}/api/themes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Nebula Alpha', config: cfgA }),
    });
    expect(createARes.status).toBe(201);
    const { theme: themeA } = await createARes.json();
    expect(themeA.id).toMatch(/^thm-[a-z0-9-]+$/);

    const createBRes = await fetch(`${baseUrl}/api/themes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Emerald Beta', config: cfgB }),
    });
    expect(createBRes.status).toBe(201);
    const { theme: themeB } = await createBRes.json();

    const dupRes = await fetch(`${baseUrl}/api/themes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'nebula alpha', config: cfgA }),
    });
    expect(dupRes.status).toBe(409);
    const dupJson = await dupRes.json();
    expect(dupJson.ok).toBe(false);
    expect(dupJson.code).toBe('DUPLICATE_NAME');

    // 4. PUT /api/themes/:id renames Theme A without changing id and does NOT overwrite /scripts/ad-ios.js
    const renameRes = await fetch(`${baseUrl}/api/themes/${encodeURIComponent(themeA.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Maximus Prime', config: { ...themeA.config, name: 'Maximus Prime' } }),
    });
    expect(renameRes.status).toBe(200);
    const { theme: renamedA } = await renameRes.json();
    expect(renamedA.id).toBe(themeA.id);
    expect(renamedA.name).toBe('Maximus Prime');
    expect((await fetch(`${baseUrl}/scripts/ad-ios.js`)).status).toBe(404);

    // Colliding rename returns 409
    const renameDupRes = await fetch(`${baseUrl}/api/themes/${encodeURIComponent(themeA.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'EMERALD BETA' }),
    });
    expect(renameDupRes.status).toBe(409);

    // 5. POST /api/locations/sync pulls mocked GHL locations; GET /api/locations returns assignedThemeId: null
    const syncRes = await fetch(`${baseUrl}/api/locations/sync`, { method: 'POST' });
    expect(syncRes.status).toBe(200);
    const syncJson = await syncRes.json();
    expect(syncJson.ok).toBe(true);
    expect(syncJson.syncedCount).toBe(3);

    const locsRes = await fetch(`${baseUrl}/api/locations`);
    expect(locsRes.status).toBe(200);
    const locsJson = await locsRes.json();
    expect(locsJson.locations).toHaveLength(3);
    expect(locsJson.locations.every((l: { assignedThemeId: string | null }) => l.assignedThemeId === null)).toBe(true);

    // 6. POST /api/agency/deploy assigns Theme A to LOC_1 & LOC_2
    const deploy1Res = await fetch(`${baseUrl}/api/agency/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        themeId: themeA.id,
        assignLocationIds: ['LOC_1', 'LOC_2'],
      }),
    });
    expect(deploy1Res.status).toBe(200);
    const deploy1 = await deploy1Res.json();
    expect(deploy1.ok).toBe(true);
    expect(deploy1.deployment.slug).toBe('ad-ios');
    expect(deploy1.deployment.themeCount).toBe(1);
    expect(deploy1.deployment.assignedLocationCount).toBe(2);
    expect(deploy1.deployment.themeAssets).toHaveLength(1);
    expect(deploy1.deployment.themeAssets[0].themeKey).toBe(themeA.id);

    const entry1Res = await fetch(`${baseUrl}/scripts/ad-ios.js`);
    expect(entry1Res.status).toBe(200);
    expect(entry1Res.headers.get('access-control-allow-origin')).toBe('*');
    expect(entry1Res.headers.get('cache-control')).toBe('public, max-age=60, must-revalidate');
    const entry1Js = await entry1Res.text();
    expect(entry1Js).toContain(deploy1.deployment.runtimeFilename);
    expect(() => new Function(entry1Js)).not.toThrow();

    const rt1Res = await fetch(`${baseUrl}/scripts/${deploy1.deployment.runtimeFilename}`);
    expect(rt1Res.status).toBe(200);
    expect(rt1Res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    const rt1Js = await rt1Res.text();
    expect(rt1Js).toContain('LOC_1');
    expect(rt1Js).toContain('LOC_2');

    const css1Filename = deploy1.deployment.themeAssets[0].filename;
    const css1Res = await fetch(`${baseUrl}/scripts/${css1Filename}`);
    expect(css1Res.status).toBe(200);
    expect(css1Res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await fetch(`${baseUrl}/scripts/ad-ios.css`)).status).toBe(200);

    // Draft PUT /api/themes/:id after deploy must NOT alter live /scripts/ad-ios.js until deploy
    const draftEditRes = await fetch(`${baseUrl}/api/themes/${encodeURIComponent(themeA.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Maximus Renamed Draft',
        config: { ...renamedA.config, palette: { ...renamedA.config.palette, primary: '#DC2626' } },
      }),
    });
    expect(draftEditRes.status).toBe(200);
    const entryAfterDraft = await (await fetch(`${baseUrl}/scripts/ad-ios.js`)).text();
    expect(entryAfterDraft).toBe(entry1Js);

    // 7. Additive single-location override: deploy Theme B to LOC_2 (LOC_1 stays on Theme A)
    const deploy2Res = await fetch(`${baseUrl}/api/agency/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        themeId: themeB.id,
        assignLocationIds: ['LOC_2'],
      }),
    });
    expect(deploy2Res.status).toBe(200);
    const deploy2 = await deploy2Res.json();
    expect(deploy2.deployment.slug).toBe('ad-ios');
    expect(deploy2.deployment.themeCount).toBe(2);
    expect(deploy2.deployment.assignedLocationCount).toBe(2);
    const loc1Assign = deploy2.assignments.find((a: { locationId: string }) => a.locationId === 'LOC_1');
    const loc2Assign = deploy2.assignments.find((a: { locationId: string }) => a.locationId === 'LOC_2');
    expect(loc1Assign.themeId).toBe(themeA.id);
    expect(loc2Assign.themeId).toBe(themeB.id);
    expect(deploy2.deployment.themeAssets.map((a: { themeKey: string }) => a.themeKey).sort()).toEqual(
      [themeA.id, themeB.id].sort()
    );

    // GET /api/bootstrap & GET /api/agency reflect persisted deployment
    const agencyRes = await fetch(`${baseUrl}/api/agency`);
    expect(agencyRes.status).toBe(200);
    const agencyData = await agencyRes.json();
    expect(agencyData.deployment.runtimeHash).toBe(deploy2.deployment.runtimeHash);
    expect(agencyData.deployment.themeCount).toBe(2);
    expect(agencyData.deployment.assignedLocationCount).toBe(2);

    // 8. Reset all to native GHL: unassign LOC_1 and LOC_2
    const prevRuntimeFile = deploy2.deployment.runtimeFilename;
    const prevCssFile = deploy2.deployment.themeAssets[0].filename;
    const resetRes = await fetch(`${baseUrl}/api/agency/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unassignLocationIds: ['LOC_1', 'LOC_2'],
      }),
    });
    expect(resetRes.status).toBe(200);
    const resetData = await resetRes.json();
    expect(resetData.deployment.themeCount).toBe(0);
    expect(resetData.deployment.assignedLocationCount).toBe(0);
    expect(resetData.deployment.themeAssets).toEqual([]);
    expect(resetData.assignments).toEqual([]);
    expect(resetData.deployment.targetSummary).toContain('0 sub-accounts');
    expect((await fetch(`${baseUrl}/scripts/ad-ios.css`)).status).toBe(404);

    // Valid 0-theme reset runtime behind /scripts/ad-ios.js
    const resetEntryJs = await (await fetch(`${baseUrl}/scripts/ad-ios.js`)).text();
    expect(resetEntryJs).toContain(resetData.deployment.runtimeFilename);
    const resetRuntimeJs = await (
      await fetch(`${baseUrl}/scripts/${resetData.deployment.runtimeFilename}`)
    ).text();
    expect(resetRuntimeJs).toContain('register(');
    expect(() => new Function(resetRuntimeJs)).not.toThrow();

    // Prior release's hashed files are still retained (1-release retention)
    expect((await fetch(`${baseUrl}/scripts/${prevRuntimeFile}`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/scripts/${prevCssFile}`)).status).toBe(200);

    // 9. Re-assign Theme A to LOC_1, then DELETE Theme A -> cascades and auto-recompiles /scripts/ad-ios.js
    expect(
      (
        await fetch(`${baseUrl}/api/agency/deploy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ themeId: themeA.id, assignLocationIds: ['LOC_1'] }),
        })
      ).status
    ).toBe(200);

    const delRes = await fetch(`${baseUrl}/api/themes/${encodeURIComponent(themeA.id)}`, {
      method: 'DELETE',
    });
    expect(delRes.status).toBe(200);
    const delData = await delRes.json();
    expect(delData).toMatchObject({
      ok: true,
      deleted: true,
      affectedLocationIds: ['LOC_1'],
      redeployed: true,
      assignments: [],
    });
    expect(delData.deployment.themeCount).toBe(0);
    expect((await fetch(`${baseUrl}/scripts/ad-ios.css`)).status).toBe(404);

    // 10. PUT /api/agency/config with deploy: true compiles agency-global CSS into /scripts/ad-ios.js
    const agencyCfg = createDefaultAgencyConfig();
    agencyCfg.applyToLogin = true;
    agencyCfg.login.enabled = true;
    agencyCfg.brand.domain = 'app.ad-ios.com';

    const draftAgencyRes = await fetch(`${baseUrl}/api/agency/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agencyConfig: agencyCfg, deploy: false }),
    });
    expect(draftAgencyRes.status).toBe(200);
    const draftAgencyData = await draftAgencyRes.json();
    expect(draftAgencyData.deployed).toBe(false);

    const deployAgencyRes = await fetch(`${baseUrl}/api/agency/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agencyConfig: agencyCfg, deploy: true }),
    });
    expect(deployAgencyRes.status).toBe(200);
    const deployAgencyData = await deployAgencyRes.json();
    expect(deployAgencyData.ok).toBe(true);
    expect(deployAgencyData.deployed).toBe(true);
    expect(
      deployAgencyData.deployment.themeAssets.some(
        (a: { themeKey: string }) => a.themeKey === 'agency-global'
      )
    ).toBe(true);
    const agencyAsset = deployAgencyData.deployment.themeAssets.find(
      (a: { themeKey: string }) => a.themeKey === 'agency-global'
    );
    const agencyCssRes = await fetch(`${baseUrl}/scripts/${agencyAsset.filename}`);
    expect(agencyCssRes.status).toBe(200);
    expect(await agencyCssRes.text()).toContain('html[data-ag-theme="agency-global"]');
  });

  it('supports POST /api/themes/import-bulk, POST /api/locations manual add, and secret-safe 401 GHL sync errors', async () => {
    const cfg = createDefaultThemeConfig();
    const bulkRes = await fetch(`${baseUrl}/api/themes/import-bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        themes: [
          { name: 'Imported One', config: cfg },
          { name: 'Imported One', config: cfg },
          { name: 'Bad Item', config: null },
        ],
      }),
    });
    expect(bulkRes.status).toBe(200);
    const bulkData = await bulkRes.json();
    expect(bulkData.ok).toBe(true);
    expect(bulkData.imported).toHaveLength(2);
    expect(bulkData.skipped).toBe(1);
    expect(bulkData.themes).toHaveLength(2);
    expect(bulkData.imported.map((t: { name: string }) => t.name)).toEqual([
      'Imported One',
      'Imported One (Imported)',
    ]);

    const manualRes = await fetch(`${baseUrl}/api/locations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locationId: 'LOC_MANUAL_99', name: 'Manual Clinic', email: 'm@example.com' }),
    });
    expect(manualRes.status).toBe(201);
    const manualData = await manualRes.json();
    expect(manualData.ok).toBe(true);
    expect(manualData.location).toMatchObject({
      locationId: 'LOC_MANUAL_99',
      name: 'Manual Clinic',
      source: 'manual',
    });
    expect(manualData.locations).toHaveLength(1);

    // GHL 401 must return 401 and NEVER echo test-pit
    ghlStatusOverride = 401;
    const errRes = await fetch(`${baseUrl}/api/locations/sync`, { method: 'POST' });
    expect(errRes.status).toBe(401);
    const errData = await errRes.json();
    expect(errData.ok).toBe(false);
    expect(errData.code).toBe('GHL_AUTH_ERROR');
    expect(errData.error).toContain('locations.readonly');
    expect(JSON.stringify(errData)).not.toContain('test-pit');

    // GET /api/themes lists saved themes; deleting unassigned theme returns redeployed: false; missing returns 404
    const listThemesRes = await fetch(`${baseUrl}/api/themes`);
    expect(listThemesRes.status).toBe(200);
    const listThemesData = await listThemesRes.json();
    expect(listThemesData.themes).toHaveLength(2);

    const unassignedId = listThemesData.themes[0].id;
    const delUnassigned = await fetch(`${baseUrl}/api/themes/${encodeURIComponent(unassignedId)}`, {
      method: 'DELETE',
    });
    expect(delUnassigned.status).toBe(200);
    expect(await delUnassigned.json()).toEqual({
      ok: true,
      deleted: true,
      affectedLocationIds: [],
      redeployed: false,
    });

    const delMissing = await fetch(`${baseUrl}/api/themes/${encodeURIComponent(unassignedId)}`, {
      method: 'DELETE',
    });
    expect(delMissing.status).toBe(404);

    // Deploying to non-existent themeId returns 404
    const deployBadTheme = await fetch(`${baseUrl}/api/agency/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeId: 'thm-missing', assignLocationIds: ['LOC_MANUAL_99'] }),
    });
    expect(deployBadTheme.status).toBe(404);

    // Invalid deploy array payload returns 400
    const badDeployPayload = await fetch(`${baseUrl}/api/agency/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignLocationIds: 'LOC_1' }),
    });
    expect(badDeployPayload.status).toBe(400);
  });

  it('loadDefaultCompiler loads dist-server/engine.mjs (cached), handles missing GHL creds (400), and redacts DB secrets', async () => {
    const defaultEngine = await loadDefaultCompiler();
    expect(typeof defaultEngine.compileAgencyBundle).toBe('function');
    expect(typeof defaultEngine.buildLoaderSnippet).toBe('function');
    // Second call returns cached instance
    expect(await loadDefaultCompiler()).toBe(defaultEngine);

    const isolatedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adios-default-compiler-'));
    const secretStore = createMemoryStore({ slug: 'ad-ios' });
    // Inject a throwing method containing a fake DB password to verify redaction
    const originalListThemes = secretStore.listThemes.bind(secretStore);
    let throwSecret = false;
    secretStore.listThemes = async () => {
      if (throwSecret) {
        throw Object.assign(
          new Error('boom on postgres://u:SuperSecretDbPass99@db:5432/adios'),
          { status: 400, code: 'TEST_ERR' }
        );
      }
      return originalListThemes();
    };

    const appNoGhl = createAppServer({
      scriptsDir: isolatedDir,
      distDir: isolatedDir,
      publicBaseUrl: 'https://themes.ad-ios.com',
      databaseUrl: 'postgres://u:SuperSecretDbPass99@db:5432/adios',
      store: secretStore,
      ghlToken: '',
      ghlCompanyId: '',
    });

    await appNoGhl.init();
    await new Promise<void>((resolve) => {
      appNoGhl.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = appNoGhl.server.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}`;

    try {
      const bootRes = await fetch(`${url}/api/bootstrap`);
      const bootJson = await bootRes.json();
      expect(bootJson.ghlConfigured).toBe(false);

      const syncNoToken = await fetch(`${url}/api/locations/sync`, { method: 'POST' });
      expect(syncNoToken.status).toBe(400);
      expect((await syncNoToken.json()).code).toBe('GHL_NOT_CONFIGURED');

      // Deploy using default dist-server/engine.mjs without passing explicit compiler
      const created = await (
        await fetch(`${url}/api/themes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Engine Built Theme', config: createDefaultThemeConfig() }),
        })
      ).json();
      const deployRes = await fetch(`${url}/api/agency/deploy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ themeId: created.theme.id, assignLocationIds: ['LOC_A'] }),
      });
      expect(deployRes.status).toBe(200);
      const deployJson = await deployRes.json();
      expect(deployJson.deployment.themeCount).toBe(1);
      expect(deployJson.deployment.assignedLocationCount).toBe(1);

      // Verify DATABASE_URL & password redaction on error response
      throwSecret = true;
      const errRes = await fetch(`${url}/api/themes`);
      expect(errRes.status).toBe(400);
      const errText = await errRes.text();
      expect(errText).not.toContain('SuperSecretDbPass99');
      expect(errText).toContain('[REDACTED]');
    } finally {
      await appNoGhl.close();
      await fs.rm(isolatedDir, { recursive: true, force: true });
    }
  });

  it('serializes overlapping publishAgencyBundle() calls across read -> compile -> write -> recordDeployment', async () => {
    const lockDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adios-publish-lock-'));
    try {
      const memStore = createMemoryStore({ slug: 'ad-ios', ghlCompanyId: 'COMP_1' });
      await memStore.init();

      const cfgA = createDefaultThemeConfig();
      cfgA.palette.primary = '#2563EB';
      const themeA = await memStore.createTheme({ name: 'Theme Alpha', config: cfgA });

      const cfgB = createDefaultThemeConfig();
      cfgB.palette.primary = '#DC2626';
      const themeB = await memStore.createTheme({ name: 'Theme Beta', config: cfgB });

      await memStore.applyAssignments({ themeId: themeA.id, assignLocationIds: ['LOC_1'] });

      let listThemesCalls = 0;
      const origListThemes = memStore.listThemes.bind(memStore);
      memStore.listThemes = async () => {
        listThemesCalls += 1;
        return origListThemes();
      };

      let recordCalls = 0;
      let notifyFirstRecord!: () => void;
      const firstRecordEntered = new Promise<void>((resolve) => {
        notifyFirstRecord = resolve;
      });
      let releaseFirstRecord!: () => void;
      const firstRecordGate = new Promise<void>((resolve) => {
        releaseFirstRecord = resolve;
      });
      const origRecordDeployment = memStore.recordDeployment.bind(memStore);
      memStore.recordDeployment = async (args) => {
        recordCalls += 1;
        if (recordCalls === 1) {
          notifyFirstRecord();
          await firstRecordGate;
        }
        return origRecordDeployment(args);
      };

      // Start Call 1 (Theme A); pauses inside recordDeployment()
      const p1 = publishAgencyBundle({
        store: memStore,
        scriptsDir: lockDir,
        publicBaseUrl: 'https://themes.ad-ios.com',
        compiler: engine,
        compact: true,
      });

      await firstRecordEntered;

      // Mutate DB to Theme B and fire overlapping Call 2 while Call 1 is still inside recordDeployment()
      await memStore.applyAssignments({ themeId: themeB.id, assignLocationIds: ['LOC_1'] });
      const p2 = publishAgencyBundle({
        store: memStore,
        scriptsDir: lockDir,
        publicBaseUrl: 'https://themes.ad-ios.com',
        compiler: engine,
        compact: true,
      });

      // Give event loop a chance; Call 2 must still be blocked before its DB reads
      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(listThemesCalls).toBe(1);
      expect(recordCalls).toBe(1);

      releaseFirstRecord();
      const [res1, res2] = await Promise.all([p1, p2]);

      expect(listThemesCalls).toBe(2);
      expect(recordCalls).toBe(2);
      expect(res1.result.runtimeHash).not.toBe(res2.result.runtimeHash);

      const finalAgency = await memStore.getAgency();
      expect(finalAgency.lastRuntimeHash).toBe(res2.result.runtimeHash);

      const metaOnDisk = JSON.parse(await fs.readFile(path.join(lockDir, 'ad-ios.meta.json'), 'utf8'));
      expect(metaOnDisk.runtimeHash).toBe(res2.result.runtimeHash);
      expect(metaOnDisk.themes.map((t: { key: string }) => t.key)).toEqual([themeB.id]);

      const entryJs = await fs.readFile(path.join(lockDir, 'ad-ios.js'), 'utf8');
      expect(entryJs).toContain(res2.result.runtimeFilename);
      const runtimeJs = await fs.readFile(path.join(lockDir, res2.result.runtimeFilename), 'utf8');
      expect(runtimeJs).toContain(themeB.id);
      expect(runtimeJs).not.toContain(themeA.id);
    } finally {
      await fs.rm(lockDir, { recursive: true, force: true });
    }
  });

  it('validates AGENCY_SCRIPT_SLUG and redacts secrets via app.redactSecrets', async () => {
    const slugDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adios-slug-validation-'));
    try {
      expect(() =>
        createAppServer({
          scriptsDir: slugDir,
          distDir: slugDir,
          agencyScriptSlug: '../bad slug!',
        })
      ).toThrow(/Invalid AGENCY_SCRIPT_SLUG/);

      const fallbackApp = createAppServer({
        scriptsDir: slugDir,
        distDir: slugDir,
        agencyScriptSlug: '   ',
      });
      await fallbackApp.init();
      expect((await fallbackApp.store.getAgency()).slug).toBe('ad-ios');
      await fallbackApp.close();

      const customApp = createAppServer({
        scriptsDir: slugDir,
        distDir: slugDir,
        agencyScriptSlug: 'My-Agency',
        ghlToken: 'pit-secret-999',
      });
      await customApp.init();
      expect((await customApp.store.getAgency()).slug).toBe('my-agency');
      await customApp.close();

      const secretApp = createAppServer({
        scriptsDir: slugDir,
        distDir: slugDir,
        store: createMemoryStore({ slug: 'ad-ios' }),
        databaseUrl: 'postgres://user:TopSecretPass42@db.internal:5432/adios',
        ghlToken: 'pit-secret-999',
      });
      await secretApp.init();
      const redacted = secretApp.redactSecrets(
        'connect postgres://user:TopSecretPass42@db.internal:5432/adios failed with TopSecretPass42 and pit-secret-999'
      );
      expect(redacted).not.toContain('TopSecretPass42');
      expect(redacted).not.toContain('pit-secret-999');
      expect(redacted).toContain('[REDACTED]');
      await secretApp.close();
    } finally {
      await fs.rm(slugDir, { recursive: true, force: true });
    }
  });
});
