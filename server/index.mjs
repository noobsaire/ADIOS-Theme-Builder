import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.resolve(process.env.DIST_DIR || '/app/dist');
const SCRIPTS_DIR = path.resolve(process.env.SCRIPTS_DIR || '/data/scripts');
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://themes.ad-ios.com').replace(/\/+$/, '');

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const JS_FILE_RE = /^[a-z0-9][a-z0-9-]{0,63}\.js$/;
const SCRIPT_FILE_RE = /^[a-z0-9][a-z0-9-]{0,63}\.(?:js|css)$/;
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const MAX_CODE_BYTES = 750 * 1024;  // 750 KB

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
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function ensureScriptsDir() {
  await fs.mkdir(SCRIPTS_DIR, { recursive: true });
}

async function handleListScripts(_req, res) {
  await ensureScriptsDir();
  const entries = await fs.readdir(SCRIPTS_DIR);
  const jsFiles = entries.filter((f) => JS_FILE_RE.test(f));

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
      const version =
        typeof meta.version === 'number' && Number.isFinite(meta.version)
          ? meta.version
          : Math.trunc(stat.mtimeMs);
      return {
        slug,
        filename,
        url: `${PUBLIC_BASE_URL}/scripts/${filename}`,
        bytes: stat.size,
        cssFilename: cssBytes > 0 ? cssFilename : '',
        cssUrl: cssBytes > 0 ? `${PUBLIC_BASE_URL}/scripts/${cssFilename}` : '',
        cssBytes,
        version,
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
  const code = typeof body.code === 'string' ? body.code : '';
  const css = typeof body.css === 'string' ? body.css : '';
  const meta = body.meta && typeof body.meta === 'object' ? body.meta : {};

  if (!SLUG_RE.test(slug)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Invalid script slug. Use lowercase letters, numbers, and hyphens (1-64 chars).',
    });
  }

  const codeBuf = Buffer.from(code, 'utf8');
  if (codeBuf.length === 0 || codeBuf.length > MAX_CODE_BYTES) {
    return sendJson(res, 400, {
      ok: false,
      error: `Script payload must be between 1 byte and ${Math.round(MAX_CODE_BYTES / 1024)} KB.`,
    });
  }

  const cssBuf = css ? Buffer.from(css, 'utf8') : Buffer.alloc(0);
  if (cssBuf.length > MAX_CODE_BYTES) {
    return sendJson(res, 400, {
      ok: false,
      error: `CSS payload must not exceed ${Math.round(MAX_CODE_BYTES / 1024)} KB.`,
    });
  }

  const filename = `${slug}.js`;
  const targetPath = path.join(SCRIPTS_DIR, filename);
  const tmpPath = path.join(SCRIPTS_DIR, `.${filename}.${Date.now()}.tmp`);
  const metaPath = path.join(SCRIPTS_DIR, `${slug}.meta.json`);
  const version = Date.now();
  const updatedAt = new Date(version).toISOString();

  await fs.writeFile(tmpPath, codeBuf, { mode: 0o644 });
  await fs.rename(tmpPath, targetPath);

  let cssFilename = '';
  let cssUrl = '';
  let cssBytes = 0;
  if (cssBuf.length > 0) {
    cssFilename = `${slug}.css`;
    cssUrl = `${PUBLIC_BASE_URL}/scripts/${cssFilename}`;
    cssBytes = cssBuf.length;
    const cssTargetPath = path.join(SCRIPTS_DIR, cssFilename);
    const cssTmpPath = path.join(SCRIPTS_DIR, `.${cssFilename}.${version}.tmp`);
    await fs.writeFile(cssTmpPath, cssBuf, { mode: 0o644 });
    await fs.rename(cssTmpPath, cssTargetPath);
  }

  const metaRecord = {
    slug,
    filename,
    cssFilename,
    cssUrl,
    cssBytes,
    version,
    themeName: typeof meta.themeName === 'string' ? meta.themeName.slice(0, 120) : slug,
    mode: meta.mode === 'bundle' ? 'bundle' : 'single',
    targetSummary:
      typeof meta.targetSummary === 'string' ? meta.targetSummary.slice(0, 200) : 'All Sub-Accounts',
    locationId: typeof meta.locationId === 'string' ? meta.locationId.slice(0, 120) : '',
    bytes: codeBuf.length,
    updatedAt,
  };
  await fs.writeFile(metaPath, JSON.stringify(metaRecord, null, 2), { mode: 0o644 });

  return sendJson(res, 200, {
    ok: true,
    slug,
    filename,
    url: `${PUBLIC_BASE_URL}/scripts/${filename}`,
    bytes: codeBuf.length,
    cssFilename,
    cssUrl,
    cssBytes,
    version,
    updatedAt,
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
  return sendJson(res, 200, { ok: true, deleted: slug });
}

async function handleServePublicScript(req, res, fileParam, urlObj) {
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

  if (!SCRIPT_FILE_RE.test(fileParam)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found\n');
    return;
  }

  const fullPath = path.join(SCRIPTS_DIR, fileParam);
  const isCss = fileParam.endsWith('.css');
  const hasVersion = Boolean(urlObj && urlObj.searchParams.get('v'));
  try {
    const stat = await fs.stat(fullPath);
    const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
    const commonHeaders = {
      'Content-Type': isCss ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      ETag: etag,
      'Cache-Control': hasVersion
        ? 'public, max-age=300, stale-while-revalidate=86400'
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
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('ok\n');
      return;
    }

    if (pathname.startsWith('/scripts/')) {
      const fileParam = pathname.slice('/scripts/'.length);
      await handleServePublicScript(req, res, fileParam, url);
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

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { ok: false, error: 'Not Found' });
      return;
    }

    await handleStaticSpa(req, res, pathname);
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    const message = status >= 500 ? 'Internal Server Error' : err.message;
    if (status >= 500) {
      console.error('[adios-server]', err);
    }
    if (!res.headersSent) {
      sendJson(res, status, { ok: false, error: message });
    }
  }
});

ensureScriptsDir()
  .catch((err) => {
    console.warn('[adios-server] Could not pre-create scripts dir:', err.message);
  })
  .finally(() => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(
        `[adios-server] Listening on :${PORT} | dist=${DIST_DIR} | scripts=${SCRIPTS_DIR}`
      );
    });
  });
