import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  SLUG_RE,
  STABLE_JS_RE,
  belongsToSlugHashed,
  buildDeploymentSummary,
  isImmutableScriptFile,
  isPublicScriptFile,
  loadDefaultCompiler,
  normalizeBaseUrl,
  publishAgencyBundle,
  writeHostedRelease,
} from './agencyCompiler.mjs';
import { fetchGhlLocations } from './ghlClient.mjs';
import { createMemoryStore, createPgStore } from './store.mjs';

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_CODE_BYTES = 750 * 1024;      // 750 KB per file

const EXPOSED_5XX_CODES = new Set([
  'COMPILER_NOT_BUILT',
  'COMPILER_INVALID',
  'DB_NOT_CONFIGURED',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);

function shortSha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function gzipBuffer(buf) {
  return new Promise((resolve, reject) => {
    zlib.gzip(buf, { level: 6 }, (err, out) => (err ? reject(err) : resolve(out)));
  });
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function sendBuffer(req, res, status, buf, headers, allowGzip) {
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const outHeaders = { ...headers };
  let payload = buf;

  if (allowGzip && buf.length >= 512 && /\bgzip\b/i.test(acceptEnc)) {
    payload = await gzipBuffer(buf);
    outHeaders['Content-Encoding'] = 'gzip';
    outHeaders['Vary'] = 'Accept-Encoding';
  }
  outHeaders['Content-Length'] = payload.length;
  res.writeHead(status, outHeaders);
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.end(payload);
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw ? JSON.parse(raw) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('JSON body must be an object'), { status: 400 }));
          return;
        }
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function buildSecretRedactor(secrets) {
  const tokens = [];
  for (const s of secrets) {
    if (typeof s === 'string' && s.trim().length > 0) {
      tokens.push(s.trim());
    }
  }
  return function redact(text) {
    let out = String(text || '');
    for (const token of tokens) {
      if (out.includes(token)) {
        out = out.split(token).join('[REDACTED]');
      }
    }
    return out;
  };
}

/**
 * Create the AD-IOS HTTP server hosting the builder SPA, authenticated `/api/*` routes,
 * and public `/scripts/*` hosted assets.
 */
export function createAppServer(config = {}) {
  const PORT = Number(config.port ?? process.env.PORT ?? 3000);
  const DIST_DIR = path.resolve(config.distDir || process.env.DIST_DIR || '/app/dist');
  const SCRIPTS_DIR = path.resolve(config.scriptsDir || process.env.SCRIPTS_DIR || '/data/scripts');
  const PUBLIC_BASE_URL = normalizeBaseUrl(
    config.publicBaseUrl || process.env.PUBLIC_BASE_URL || 'https://themes.ad-ios.com'
  );
  const DATABASE_URL =
    typeof config.databaseUrl === 'string'
      ? config.databaseUrl.trim()
      : (process.env.DATABASE_URL || '').trim();
  const rawAgencyScriptSlug =
    typeof config.agencyScriptSlug === 'string'
      ? config.agencyScriptSlug
      : process.env.AGENCY_SCRIPT_SLUG || '';
  const AGENCY_SCRIPT_SLUG = rawAgencyScriptSlug.trim().toLowerCase() || 'ad-ios';
  if (!SLUG_RE.test(AGENCY_SCRIPT_SLUG)) {
    throw new Error(
      `Invalid AGENCY_SCRIPT_SLUG "${AGENCY_SCRIPT_SLUG}": use lowercase letters, numbers, and hyphens (1-64 chars, starting with a letter or digit).`
    );
  }
  const GHL_TOKEN =
    typeof config.ghlToken === 'string'
      ? config.ghlToken.trim()
      : (process.env.GHL_PRIVATE_TOKEN || '').trim();
  const GHL_COMPANY_ID =
    typeof config.ghlCompanyId === 'string'
      ? config.ghlCompanyId.trim()
      : (process.env.GHL_COMPANY_ID || '').trim();
  const fetchImpl = config.fetchImpl || globalThis.fetch;
  const compilerOverride = config.compiler || null;

  let dbPassword = '';
  if (DATABASE_URL) {
    try {
      dbPassword = decodeURIComponent(new URL(DATABASE_URL).password || '');
    } catch {
      // Ignore malformed URL during redaction setup
    }
  }
  const redactSecrets = buildSecretRedactor([GHL_TOKEN, DATABASE_URL, dbPassword]);

  const store =
    config.store ||
    (DATABASE_URL
      ? createPgStore(DATABASE_URL, { slug: AGENCY_SCRIPT_SLUG, ghlCompanyId: GHL_COMPANY_ID })
      : createMemoryStore({ slug: AGENCY_SCRIPT_SLUG, ghlCompanyId: GHL_COMPANY_ID }));

  let initPromise = null;

  async function ensureScriptsDir() {
    await fs.mkdir(SCRIPTS_DIR, { recursive: true });
  }

  async function init() {
    if (!initPromise) {
      initPromise = (async () => {
        await ensureScriptsDir();
        await store.init();
      })().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  }

  async function getCompiler() {
    return compilerOverride || (await loadDefaultCompiler());
  }

  async function handleBootstrap(_req, res) {
    const [agency, themes, locations, assignments] = await Promise.all([
      store.getAgency(),
      store.listThemes(),
      store.listLocations(),
      store.listAssignments(),
    ]);
    const deployment = await buildDeploymentSummary({
      agency,
      publicBaseUrl: PUBLIC_BASE_URL,
      scriptsDir: SCRIPTS_DIR,
      compiler: compilerOverride,
    });
    const ghlConfigured = Boolean(GHL_TOKEN && (GHL_COMPANY_ID || agency.ghlCompanyId));

    return sendJson(res, 200, {
      ok: true,
      agency,
      themes,
      locations,
      assignments,
      deployment,
      ghlConfigured,
      storageMode: store.mode,
      publicBaseUrl: PUBLIC_BASE_URL,
    });
  }

  async function handleListThemes(_req, res) {
    const themes = await store.listThemes();
    return sendJson(res, 200, { ok: true, themes });
  }

  async function handleCreateTheme(req, res) {
    const body = await readJsonBody(req);
    const theme = await store.createTheme({ name: body.name, config: body.config });
    return sendJson(res, 201, { ok: true, theme });
  }

  async function handleUpdateTheme(req, res, id) {
    const body = await readJsonBody(req);
    const theme = await store.updateTheme(id, { name: body.name, config: body.config });
    return sendJson(res, 200, { ok: true, theme });
  }

  async function handleDeleteTheme(_req, res, id) {
    const { deleted, affectedLocationIds } = await store.deleteTheme(id);
    if (!deleted) {
      return sendJson(res, 404, { ok: false, error: 'Theme not found.', code: 'NOT_FOUND' });
    }

    if (affectedLocationIds.length > 0) {
      const compiler = await getCompiler();
      const published = await publishAgencyBundle({
        store,
        scriptsDir: SCRIPTS_DIR,
        publicBaseUrl: PUBLIC_BASE_URL,
        compiler,
        compact: true,
      });
      const assignments = await store.listAssignments();
      return sendJson(res, 200, {
        ok: true,
        deleted: true,
        affectedLocationIds,
        redeployed: true,
        deployment: published.deployment,
        assignments,
      });
    }

    return sendJson(res, 200, {
      ok: true,
      deleted: true,
      affectedLocationIds,
      redeployed: false,
    });
  }

  async function handleImportThemesBulk(req, res) {
    const body = await readJsonBody(req);
    const { imported, skipped } = await store.importThemesBulk(body.themes);
    const themes = await store.listThemes();
    return sendJson(res, 200, { ok: true, imported, skipped, themes });
  }

  async function handleListLocations(_req, res) {
    const locations = await store.listLocations();
    return sendJson(res, 200, { ok: true, locations });
  }

  async function handleSyncLocations(_req, res) {
    const agency = await store.getAgency();
    const companyId = GHL_COMPANY_ID || agency.ghlCompanyId;

    let fetched;
    try {
      fetched = await fetchGhlLocations({
        token: GHL_TOKEN,
        companyId,
        fetchImpl,
      });
    } catch (err) {
      const status = err && typeof err.status === 'number' ? err.status : 502;
      const code = err && typeof err.code === 'string' ? err.code : 'GHL_SYNC_ERROR';
      const message = redactSecrets(err?.message || 'Failed to sync locations from GoHighLevel.');
      return sendJson(res, status, { ok: false, error: message, code });
    }

    const locations = await store.upsertSyncedLocations(fetched);
    return sendJson(res, 200, {
      ok: true,
      syncedCount: fetched.length,
      locations,
    });
  }

  async function handleAddManualLocation(req, res) {
    const body = await readJsonBody(req);
    const location = await store.addManualLocation({
      locationId: body.locationId,
      name: body.name,
      email: body.email,
    });
    const locations = await store.listLocations();
    return sendJson(res, 201, { ok: true, location, locations });
  }

  async function handleGetAgency(_req, res) {
    const agency = await store.getAgency();
    const deployment = await buildDeploymentSummary({
      agency,
      publicBaseUrl: PUBLIC_BASE_URL,
      scriptsDir: SCRIPTS_DIR,
      compiler: compilerOverride,
    });
    return sendJson(res, 200, { ok: true, agency, deployment });
  }

  async function handleUpdateAgencyConfig(req, res) {
    const body = await readJsonBody(req);
    const agency = await store.updateAgencyConfig(body.agencyConfig);

    if (body.deploy === true) {
      const compiler = await getCompiler();
      const published = await publishAgencyBundle({
        store,
        scriptsDir: SCRIPTS_DIR,
        publicBaseUrl: PUBLIC_BASE_URL,
        compiler,
        compact: body.compact !== false,
      });
      return sendJson(res, 200, {
        ok: true,
        agency: published.agency,
        deployed: true,
        deployment: published.deployment,
      });
    }

    return sendJson(res, 200, {
      ok: true,
      agency,
      deployed: false,
    });
  }

  async function handleDeployAgency(req, res) {
    const body = await readJsonBody(req);
    if (body.assignLocationIds !== undefined && !Array.isArray(body.assignLocationIds)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'assignLocationIds must be an array.',
        code: 'INVALID_LOCATIONS',
      });
    }
    if (body.unassignLocationIds !== undefined && !Array.isArray(body.unassignLocationIds)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'unassignLocationIds must be an array.',
        code: 'INVALID_LOCATIONS',
      });
    }

    const assignLocationIds = Array.isArray(body.assignLocationIds) ? body.assignLocationIds : [];
    const unassignLocationIds = Array.isArray(body.unassignLocationIds)
      ? body.unassignLocationIds
      : [];

    if (assignLocationIds.length > 0 || unassignLocationIds.length > 0) {
      await store.applyAssignments({
        themeId: body.themeId,
        assignLocationIds,
        unassignLocationIds,
      });
    }

    const compiler = await getCompiler();
    const published = await publishAgencyBundle({
      store,
      scriptsDir: SCRIPTS_DIR,
      publicBaseUrl: PUBLIC_BASE_URL,
      compiler,
      compact: body.compact !== false,
    });

    const [themes, locations, assignments] = await Promise.all([
      store.listThemes(),
      store.listLocations(),
      store.listAssignments(),
    ]);

    return sendJson(res, 200, {
      ok: true,
      agency: published.agency,
      themes,
      locations,
      assignments,
      deployment: published.deployment,
    });
  }

  async function handleListScripts(_req, res) {
    await ensureScriptsDir();
    const entries = await fs.readdir(SCRIPTS_DIR);
    const jsFiles = entries.filter((f) => STABLE_JS_RE.test(f));

    const scripts = await Promise.all(
      jsFiles.map(async (filename) => {
        const slug = filename.slice(0, -3);
        const filePath = path.join(SCRIPTS_DIR, filename);
        const cssFilename = `${slug}.css`;
        const cssPath = path.join(SCRIPTS_DIR, cssFilename);
        const metaPath = path.join(SCRIPTS_DIR, `${slug}.meta.json`);
        const stat = await fs.stat(filePath);
        let cssBytes = 0;
        try {
          const cssStat = await fs.stat(cssPath);
          if (cssStat.isFile()) cssBytes = cssStat.size;
        } catch {
          // Optional CSS sidecar
        }
        let meta = {};
        try {
          meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
        } catch {
          // Optional metadata sidecar
        }

        const runtimeFilename = typeof meta.runtimeFilename === 'string' ? meta.runtimeFilename : '';
        const runtimeHash = typeof meta.runtimeHash === 'string' ? meta.runtimeHash : '';
        const runtimeBytes = typeof meta.runtimeBytes === 'number' ? meta.runtimeBytes : 0;
        const themes = Array.isArray(meta.themes) ? meta.themes : [];

        return {
          slug,
          filename,
          url: `${PUBLIC_BASE_URL}/scripts/${filename}`,
          bytes: stat.size,
          loaderBytes: typeof meta.loaderBytes === 'number' ? meta.loaderBytes : stat.size,
          runtimeFilename,
          runtimeUrl: runtimeFilename ? `${PUBLIC_BASE_URL}/scripts/${runtimeFilename}` : '',
          runtimeHash,
          runtimeBytes,
          themes,
          cssFilename: cssBytes > 0 ? cssFilename : '',
          cssUrl: cssBytes > 0 ? `${PUBLIC_BASE_URL}/scripts/${cssFilename}` : '',
          cssBytes,
          updatedAt: meta.updatedAt || stat.mtime.toISOString(),
          themeName: typeof meta.themeName === 'string' ? meta.themeName : slug,
          mode: meta.mode === 'bundle' ? 'bundle' : 'single',
          targetSummary: typeof meta.targetSummary === 'string' ? meta.targetSummary : 'All Sub-Accounts',
          locationId: typeof meta.locationId === 'string' ? meta.locationId : '',
        };
      })
    );

    scripts.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    sendJson(res, 200, { ok: true, publicBaseUrl: PUBLIC_BASE_URL, scripts });
  }

  async function handleSaveScript(req, res) {
    await ensureScriptsDir();
    const body = await readJsonBody(req);
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const loaderJs = typeof body.loaderJs === 'string' ? body.loaderJs : '';
    const runtimeJs = typeof body.runtimeJs === 'string' ? body.runtimeJs : '';
    const runtimeHashClient =
      typeof body.runtimeHash === 'string' ? body.runtimeHash.trim().toLowerCase() : '';
    const themeAssetsRaw = Array.isArray(body.themeAssets) ? body.themeAssets : [];
    const sidecarCss = typeof body.sidecarCss === 'string' ? body.sidecarCss : '';
    const meta = body.meta && typeof body.meta === 'object' ? body.meta : {};

    if (!SLUG_RE.test(slug)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Invalid script slug. Use lowercase letters, numbers, and hyphens (1-64 chars).',
      });
    }

    const loaderBuf = Buffer.from(loaderJs, 'utf8');
    if (loaderBuf.length === 0 || loaderBuf.length > MAX_CODE_BYTES) {
      return sendJson(res, 400, {
        ok: false,
        error: `Loader payload must be between 1 byte and ${Math.round(MAX_CODE_BYTES / 1024)} KB.`,
      });
    }

    const runtimeBuf = Buffer.from(runtimeJs, 'utf8');
    if (runtimeBuf.length === 0 || runtimeBuf.length > MAX_CODE_BYTES) {
      return sendJson(res, 400, {
        ok: false,
        error: `Runtime payload must be between 1 byte and ${Math.round(MAX_CODE_BYTES / 1024)} KB.`,
      });
    }

    const runtimeHash = shortSha256(runtimeBuf);
    if (runtimeHashClient && runtimeHashClient !== runtimeHash) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Runtime content hash mismatch.',
      });
    }

    const validatedThemes = [];
    const seenKeys = new Set();
    for (const item of themeAssetsRaw) {
      const key = item && typeof item.key === 'string' ? item.key.trim().toLowerCase() : '';
      const css = item && typeof item.css === 'string' ? item.css : '';
      const clientHash =
        item && typeof item.cssHash === 'string' ? item.cssHash.trim().toLowerCase() : '';
      if (!SLUG_RE.test(key) || seenKeys.has(key)) {
        return sendJson(res, 400, {
          ok: false,
          error: `Invalid or duplicate theme key: "${key}".`,
        });
      }
      seenKeys.add(key);

      const cssBuf = Buffer.from(css, 'utf8');
      if (cssBuf.length === 0 || cssBuf.length > MAX_CODE_BYTES) {
        return sendJson(res, 400, {
          ok: false,
          error: `Theme CSS for "${key}" must be between 1 byte and ${Math.round(MAX_CODE_BYTES / 1024)} KB.`,
        });
      }

      const cssHash = shortSha256(cssBuf);
      if (clientHash && clientHash !== cssHash) {
        return sendJson(res, 400, {
          ok: false,
          error: `Theme CSS content hash mismatch for "${key}".`,
        });
      }

      const cssFilename = `${slug}.${key}.${cssHash}.css`;
      validatedThemes.push({
        key,
        name: typeof item.name === 'string' ? item.name.slice(0, 120) : key,
        cssBuf,
        cssFilename,
        cssHash,
        cssBytes: cssBuf.length,
        cssUrl: `${PUBLIC_BASE_URL}/scripts/${cssFilename}`,
      });
    }

    const sidecarBuf = sidecarCss ? Buffer.from(sidecarCss, 'utf8') : Buffer.alloc(0);
    if (sidecarBuf.length > MAX_CODE_BYTES) {
      return sendJson(res, 400, {
        ok: false,
        error: `Sidecar CSS payload must not exceed ${Math.round(MAX_CODE_BYTES / 1024)} KB.`,
      });
    }

    const runtimeFilename = `${slug}.runtime.${runtimeHash}.js`;
    const release = await writeHostedRelease({
      scriptsDir: SCRIPTS_DIR,
      publicBaseUrl: PUBLIC_BASE_URL,
      slug,
      loaderBuf,
      runtimeBuf,
      runtimeFilename,
      runtimeHash,
      validatedThemes,
      sidecarBuf,
      meta,
    });

    return sendJson(res, 200, {
      ok: true,
      slug: release.slug,
      filename: release.filename,
      url: release.url,
      loaderBytes: release.loaderBytes,
      runtimeFilename: release.runtimeFilename,
      runtimeUrl: release.runtimeUrl,
      runtimeHash: release.runtimeHash,
      runtimeBytes: release.runtimeBytes,
      themes: release.themes,
      cssFilename: release.cssFilename,
      cssUrl: release.cssUrl,
      cssBytes: release.cssBytes,
      updatedAt: release.updatedAt,
    });
  }

  async function handleDeleteScript(_req, res, slug) {
    if (!SLUG_RE.test(slug)) {
      return sendJson(res, 400, { ok: false, error: 'Invalid script slug.' });
    }
    const jsPath = path.join(SCRIPTS_DIR, `${slug}.js`);
    const cssPath = path.join(SCRIPTS_DIR, `${slug}.css`);
    const metaPath = path.join(SCRIPTS_DIR, `${slug}.meta.json`);

    try {
      await fs.unlink(jsPath);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return sendJson(res, 404, { ok: false, error: 'Script not found.' });
      }
      throw err;
    }
    await fs.unlink(cssPath).catch(() => {});
    await fs.unlink(metaPath).catch(() => {});

    try {
      const entries = await fs.readdir(SCRIPTS_DIR);
      for (const entry of entries) {
        if (belongsToSlugHashed(entry, slug)) {
          await fs.unlink(path.join(SCRIPTS_DIR, entry)).catch(() => {});
        }
      }
    } catch {
      // Ignore cleanup errors
    }

    return sendJson(res, 200, { ok: true, deleted: slug });
  }

  async function handleServePublicScript(req, res, fileParam) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Max-Age': '86400',
      });
      res.end();
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed\n');
      return;
    }

    if (!isPublicScriptFile(fileParam)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found\n');
      return;
    }

    const fullPath = path.join(SCRIPTS_DIR, fileParam);
    const isCss = fileParam.endsWith('.css');
    const isImmutable = isImmutableScriptFile(fileParam);
    try {
      const stat = await fs.stat(fullPath);
      const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
      const commonHeaders = {
        'Content-Type': isCss ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        ETag: etag,
        'Cache-Control': isImmutable
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=60, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      };

      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, commonHeaders);
        res.end();
        return;
      }

      const buf = await fs.readFile(fullPath);
      await sendBuffer(req, res, 200, buf, commonHeaders, true);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Script Not Found\n');
        return;
      }
      throw err;
    }
  }

  async function handleStaticSpa(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed\n');
      return;
    }

    let decoded = '/';
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request\n');
      return;
    }

    const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
    let candidate = path.resolve(DIST_DIR, rel);
    if (!candidate.startsWith(DIST_DIR + path.sep) && candidate !== DIST_DIR) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden\n');
      return;
    }

    let isIndexFallback = false;
    try {
      const stat = await fs.stat(candidate);
      if (!stat.isFile()) {
        candidate = path.join(DIST_DIR, 'index.html');
        isIndexFallback = true;
      }
    } catch {
      candidate = path.join(DIST_DIR, 'index.html');
      isIndexFallback = true;
    }

    const ext = path.extname(candidate).toLowerCase();
    const isAsset = !isIndexFallback && decoded.startsWith('/assets/');
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Cache-Control': isAsset
        ? 'public, max-age=31536000, immutable'
        : ext === '.html'
          ? 'no-cache'
          : 'public, max-age=3600',
    };

    const buf = await fs.readFile(candidate);
    await sendBuffer(req, res, 200, buf, headers, COMPRESSIBLE_EXTS.has(ext));
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const { pathname } = url;

      if (pathname === '/healthz') {
        sendJson(res, 200, { ok: true, status: 'ok', storageMode: store.mode });
        return;
      }

      if (pathname.startsWith('/scripts/')) {
        const fileParam = pathname.slice('/scripts/'.length);
        await handleServePublicScript(req, res, fileParam);
        return;
      }

      if (pathname.startsWith('/api/')) {
        await init();

        if (pathname === '/api/bootstrap' && req.method === 'GET') {
          await handleBootstrap(req, res);
          return;
        }

        if (pathname === '/api/themes' && req.method === 'GET') {
          await handleListThemes(req, res);
          return;
        }

        if (pathname === '/api/themes' && req.method === 'POST') {
          await handleCreateTheme(req, res);
          return;
        }

        if (pathname === '/api/themes/import-bulk' && req.method === 'POST') {
          await handleImportThemesBulk(req, res);
          return;
        }

        if (
          pathname.startsWith('/api/themes/') &&
          (req.method === 'PUT' || req.method === 'DELETE')
        ) {
          const rawId = pathname.slice('/api/themes/'.length);
          if (rawId && !rawId.includes('/') && rawId !== 'import-bulk') {
            let id;
            try {
              id = decodeURIComponent(rawId);
            } catch {
              sendJson(res, 400, { ok: false, error: 'Invalid theme ID.' });
              return;
            }
            if (req.method === 'PUT') {
              await handleUpdateTheme(req, res, id);
            } else {
              await handleDeleteTheme(req, res, id);
            }
            return;
          }
        }

        if (pathname === '/api/locations' && req.method === 'GET') {
          await handleListLocations(req, res);
          return;
        }

        if (pathname === '/api/locations/sync' && req.method === 'POST') {
          await handleSyncLocations(req, res);
          return;
        }

        if (pathname === '/api/locations' && req.method === 'POST') {
          await handleAddManualLocation(req, res);
          return;
        }

        if (pathname === '/api/agency' && req.method === 'GET') {
          await handleGetAgency(req, res);
          return;
        }

        if (pathname === '/api/agency/config' && req.method === 'PUT') {
          await handleUpdateAgencyConfig(req, res);
          return;
        }

        if (pathname === '/api/agency/deploy' && req.method === 'POST') {
          await handleDeployAgency(req, res);
          return;
        }

        if (pathname === '/api/scripts' && req.method === 'GET') {
          await handleListScripts(req, res);
          return;
        }

        if (pathname === '/api/scripts' && req.method === 'POST') {
          await handleSaveScript(req, res);
          return;
        }

        if (pathname.startsWith('/api/scripts/') && req.method === 'DELETE') {
          const slug = pathname.slice('/api/scripts/'.length).trim().toLowerCase();
          await handleDeleteScript(req, res, slug);
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Not Found' });
        return;
      }

      await handleStaticSpa(req, res, pathname);
    } catch (err) {
      const status = err && typeof err.status === 'number' ? err.status : 500;
      const code = err && typeof err.code === 'string' ? err.code : undefined;
      const exposeMessage = status < 500 || (code && EXPOSED_5XX_CODES.has(code));
      const message = exposeMessage
        ? redactSecrets(err?.message || 'Request failed')
        : 'Internal Server Error';
      if (status >= 500) {
        console.error('[adios-server]', redactSecrets(err?.stack || err?.message || String(err)));
      }
      if (!res.headersSent) {
        sendJson(res, status, {
          ok: false,
          error: message,
          ...(code ? { code } : {}),
        });
      }
    }
  });

  async function close() {
    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await store.close();
  }

  return {
    server,
    port: PORT,
    init,
    close,
    ensureScriptsDir,
    redactSecrets,
    store,
    DIST_DIR,
    SCRIPTS_DIR,
    PUBLIC_BASE_URL,
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const app = createAppServer();
  app
    .init()
    .catch((err) => {
      console.warn(
        '[adios-server] Startup init deferred:',
        app.redactSecrets(err?.message || String(err))
      );
    })
    .finally(() => {
      app.server.listen(app.port, '0.0.0.0', () => {
        console.log(
          `[adios-server] Listening on :${app.port} | storage=${app.store.mode} | dist=${app.DIST_DIR} | scripts=${app.SCRIPTS_DIR}`
        );
      });
    });

  const shutdown = () => {
    app.close().finally(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
