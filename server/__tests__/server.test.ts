import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compileHostedScript, createDefaultThemeConfig } from '../../src/engine';
// @ts-expect-error ESM JS module without .d.ts
import { createAppServer } from '../index.mjs';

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
});
