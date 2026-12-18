import fs from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_PUBLIC_BASE_URL = 'https://themes.ad-ios.com';
const DEFAULT_AGENCY_DOMAIN = 'app.ad-ios.com';
const DEFAULT_AGENCY_SLUG = 'ad-ios';

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const STABLE_JS_RE = /^[a-z0-9][a-z0-9-]{0,63}\.js$/;
export const STABLE_FILE_RE = /^[a-z0-9][a-z0-9-]{0,63}\.(?:js|css)$/;
export const IMMUTABLE_RUNTIME_RE = /^[a-z0-9][a-z0-9-]{0,63}\.runtime\.[a-f0-9]{12}\.js$/;
export const IMMUTABLE_THEME_CSS_RE =
  /^[a-z0-9][a-z0-9-]{0,63}\.[a-z0-9][a-z0-9-]{0,63}\.[a-f0-9]{12}\.css$/;

let cachedCompiler = null;
const publishLocks = new Map();

export function isImmutableScriptFile(filename) {
  return IMMUTABLE_RUNTIME_RE.test(filename) || IMMUTABLE_THEME_CSS_RE.test(filename);
}

export function isPublicScriptFile(filename) {
  return STABLE_FILE_RE.test(filename) || isImmutableScriptFile(filename);
}

export function belongsToSlugHashed(filename, slug) {
  if (!filename.startsWith(`${slug}.`)) return false;
  return isImmutableScriptFile(filename);
}

export function normalizeBaseUrl(rawUrl) {
  return String(rawUrl || DEFAULT_PUBLIC_BASE_URL).replace(/\/+$/, '');
}

/**
 * Atomically write a buffer into `dir/filename` via a sibling temp file and rename.
 */
export async function writeAtomic(dir, filename, buf) {
  const targetPath = path.join(dir, filename);
  const tmpPath = path.join(
    dir,
    `.${filename}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`
  );
  await fs.writeFile(tmpPath, buf, { mode: 0o644 });
  await fs.rename(tmpPath, targetPath);
}

/**
 * Dynamically import and cache the server-compiled engine bundle (`dist-server/engine.mjs`).
 */
export async function loadDefaultCompiler() {
  if (cachedCompiler) return cachedCompiler;
  let mod;
  try {
    mod = await import('../dist-server/engine.mjs');
  } catch (err) {
    throw Object.assign(
      new Error(
        `Server compiler bundle (dist-server/engine.mjs) has not been built yet. Run \`npm run build:engine\`. (${err?.message || 'import failed'})`
      ),
      { status: 500, code: 'COMPILER_NOT_BUILT' }
    );
  }
  if (
    typeof mod?.compileAgencyBundle !== 'function' ||
    typeof mod?.buildLoaderSnippet !== 'function'
  ) {
    throw Object.assign(
      new Error(
        'Server compiler bundle (dist-server/engine.mjs) is missing required exports. Run `npm run build:engine`.'
      ),
      { status: 500, code: 'COMPILER_INVALID' }
    );
  }
  cachedCompiler = mod;
  return cachedCompiler;
}

async function loadDefaultCompilerSafe() {
  try {
    return await loadDefaultCompiler();
  } catch (err) {
    if (err && err.code === 'COMPILER_NOT_BUILT') {
      return null;
    }
    throw err;
  }
}

async function withPublishLock(lockKey, work) {
  const previous = publishLocks.get(lockKey) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  publishLocks.set(lockKey, chained);
  await previous;
  try {
    return await work();
  } finally {
    release();
    if (publishLocks.get(lockKey) === chained) {
      publishLocks.delete(lockKey);
    }
  }
}

function buildFallbackLoaders({ baseUrl, slug, targetSummary }) {
  const scriptUrl = `${baseUrl}/scripts/${slug}.js`;
  const cssUrl = `${baseUrl}/scripts/${slug}.css`;
  const targetLine = targetSummary ? `\n * Target: ${targetSummary}` : '';
  const ghlJs = [
    `/* AD-IOS Theme Builder — Hosted Script Loader`,
    ` * Hosted Entry: ${scriptUrl}${targetLine}`,
    ` */`,
    `(function () {`,
    `  var id = ${JSON.stringify(`adios-hosted-loader-${slug}`)};`,
    `  if (document.getElementById(id)) return;`,
    `  var s = document.createElement('script');`,
    `  s.id = id;`,
    `  s.src = ${JSON.stringify(scriptUrl)};`,
    `  s.defer = true;`,
    `  (document.head || document.documentElement).appendChild(s);`,
    `})();`,
  ].join('\n');
  const cssImport = `@import url("${cssUrl}");`;
  const splitJs = [
    `(function () {`,
    `  var id = ${JSON.stringify(`adios-hosted-loader-${slug}`)};`,
    `  if (document.getElementById(id)) return;`,
    `  var s = document.createElement('script');`,
    `  s.id = id;`,
    `  s.src = ${JSON.stringify(scriptUrl)};`,
    `  s.setAttribute('data-css-mode', 'external');`,
    `  s.defer = true;`,
    `  (document.head || document.documentElement).appendChild(s);`,
    `})();`,
  ].join('\n');

  return {
    ghlJs,
    splitSnippet: `${cssImport}\n\n${splitJs}`,
    scriptTag: `<script src="${scriptUrl}" fetchpriority="high" defer></script>`,
  };
}

function normalizeThemeAssetSummary(item) {
  return {
    themeKey: String(item.themeKey || item.key || ''),
    filename: String(item.filename || item.cssFilename || ''),
    cssHash: String(item.cssHash || ''),
    bytes: typeof item.bytes === 'number' ? item.bytes : Number(item.cssBytes || 0),
  };
}

async function writeHostedReleaseUnlocked({
  scriptsDir,
  publicBaseUrl,
  slug,
  loaderBuf,
  runtimeBuf,
  runtimeFilename,
  runtimeHash,
  validatedThemes,
  sidecarBuf,
  meta = {},
  extraMeta = {},
  updatedAt = new Date().toISOString(),
}) {
  const baseUrl = normalizeBaseUrl(publicBaseUrl);
  await fs.mkdir(scriptsDir, { recursive: true });

  const filename = `${slug}.js`;
  const metaFilename = `${slug}.meta.json`;
  const metaPath = path.join(scriptsDir, metaFilename);

  let prevMeta = null;
  let priorCurrentFiles = [];
  try {
    prevMeta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
    if (Array.isArray(prevMeta.currentFiles)) {
      priorCurrentFiles = prevMeta.currentFiles.filter((f) => typeof f === 'string');
    } else {
      if (typeof prevMeta.runtimeFilename === 'string' && prevMeta.runtimeFilename) {
        priorCurrentFiles.push(prevMeta.runtimeFilename);
      }
      if (Array.isArray(prevMeta.themes)) {
        for (const t of prevMeta.themes) {
          if (t && typeof t.cssFilename === 'string') priorCurrentFiles.push(t.cssFilename);
        }
      }
    }
  } catch {
    // First publish or unreadable prior metadata
  }

  // 1. Write all immutable hashed assets atomically first
  await writeAtomic(scriptsDir, runtimeFilename, runtimeBuf);
  for (const t of validatedThemes) {
    await writeAtomic(scriptsDir, t.cssFilename, t.cssBuf);
  }

  // 2. Atomically update stable entry pointer (and sidecar CSS, or unlink stale CSS on 0-theme reset)
  await writeAtomic(scriptsDir, filename, loaderBuf);

  let cssFilename = '';
  let cssUrl = '';
  let cssBytes = 0;
  const stableCssPath = path.join(scriptsDir, `${slug}.css`);
  if (sidecarBuf && sidecarBuf.length > 0) {
    cssFilename = `${slug}.css`;
    cssUrl = `${baseUrl}/scripts/${cssFilename}`;
    cssBytes = sidecarBuf.length;
    await writeAtomic(scriptsDir, cssFilename, sidecarBuf);
  } else {
    await fs.unlink(stableCssPath).catch(() => {});
  }

  // 3. Retain previous release's hashed files; prune older orphans for this slug
  const currentFiles = [runtimeFilename, ...validatedThemes.map((t) => t.cssFilename)];
  const currentSet = new Set(currentFiles);
  const previousFiles = priorCurrentFiles.filter((f) => !currentSet.has(f));
  const keepSet = new Set([...currentFiles, ...previousFiles]);

  const allEntries = await fs.readdir(scriptsDir);
  for (const entry of allEntries) {
    if (belongsToSlugHashed(entry, slug) && !keepSet.has(entry)) {
      await fs.unlink(path.join(scriptsDir, entry)).catch(() => {});
    }
  }

  const previousRuntimeFilename =
    prevMeta && typeof prevMeta.runtimeFilename === 'string' && prevMeta.runtimeFilename !== runtimeFilename
      ? prevMeta.runtimeFilename
      : prevMeta && typeof prevMeta.previousRuntimeFilename === 'string'
        ? prevMeta.previousRuntimeFilename
        : null;

  const previousThemeAssets =
    prevMeta && Array.isArray(prevMeta.themes)
      ? prevMeta.themes.filter((t) => t && typeof t.cssFilename === 'string' && !currentSet.has(t.cssFilename))
      : [];

  const themesMeta = validatedThemes.map((t) => ({
    key: t.key,
    name: t.name,
    cssFilename: t.cssFilename,
    cssUrl: t.cssUrl,
    cssHash: t.cssHash,
    cssBytes: t.cssBytes,
  }));

  const metaRecord = {
    slug,
    filename,
    loaderBytes: loaderBuf.length,
    runtimeFilename,
    runtimeUrl: `${baseUrl}/scripts/${runtimeFilename}`,
    runtimeHash,
    runtimeBytes: runtimeBuf.length,
    themes: themesMeta,
    cssFilename,
    cssUrl,
    cssBytes,
    currentFiles,
    previousFiles,
    previousRuntimeFilename,
    previousThemeAssets,
    themeName: typeof meta.themeName === 'string' ? meta.themeName.slice(0, 120) : slug,
    mode: meta.mode === 'bundle' ? 'bundle' : 'single',
    targetSummary:
      typeof meta.targetSummary === 'string'
        ? meta.targetSummary.slice(0, 200)
        : 'All Sub-Accounts',
    locationId: typeof meta.locationId === 'string' ? meta.locationId.slice(0, 120) : '',
    updatedAt,
    ...extraMeta,
  };

  await writeAtomic(scriptsDir, metaFilename, Buffer.from(JSON.stringify(metaRecord, null, 2), 'utf8'));

  return {
    slug,
    filename,
    url: `${baseUrl}/scripts/${filename}`,
    loaderBytes: loaderBuf.length,
    runtimeFilename,
    runtimeUrl: `${baseUrl}/scripts/${runtimeFilename}`,
    runtimeHash,
    runtimeBytes: runtimeBuf.length,
    themes: themesMeta,
    cssFilename,
    cssUrl,
    cssBytes,
    updatedAt,
    metaRecord,
  };
}

/**
 * Atomically write a hosted release (hashed runtime + per-theme CSS + stable entry + optional sidecar CSS)
 * while retaining 1 prior release's hashed files and pruning older orphans for `slug`.
 */
export async function writeHostedRelease(params) {
  return withPublishLock(`${path.resolve(params.scriptsDir)}::${params.slug}`, () =>
    writeHostedReleaseUnlocked(params)
  );
}

/**
 * Build the standardized DeploymentSummary DTO for `/api/bootstrap`, `/api/agency`, and `/api/agency/deploy`.
 */
export async function buildDeploymentSummary({
  agency,
  publicBaseUrl,
  scriptsDir,
  compiler,
  hostedResult,
  assignedLocationCount,
}) {
  const baseUrl = normalizeBaseUrl(publicBaseUrl);
  const slug = agency?.slug || DEFAULT_AGENCY_SLUG;
  const scriptUrl = `${baseUrl}/scripts/${slug}.js`;

  let meta = null;
  if (!hostedResult && scriptsDir) {
    try {
      const raw = await fs.readFile(path.join(scriptsDir, `${slug}.meta.json`), 'utf8');
      meta = JSON.parse(raw);
    } catch {
      // No deployed metadata on disk yet
    }
  }

  const runtimeHash = hostedResult
    ? hostedResult.runtimeHash || null
    : meta?.runtimeHash || agency?.lastRuntimeHash || null;
  const runtimeFilename = hostedResult
    ? hostedResult.runtimeFilename || null
    : meta?.runtimeFilename || null;
  const targetSummary = hostedResult
    ? hostedResult.targetSummary ?? agency?.lastTargetSummary ?? ''
    : meta?.targetSummary ?? agency?.lastTargetSummary ?? '';
  const deployedAt = hostedResult
    ? agency?.lastDeployedAt ?? null
    : agency?.lastDeployedAt ?? meta?.updatedAt ?? null;

  const rawAssets = hostedResult
    ? Array.isArray(hostedResult.themeAssets)
      ? hostedResult.themeAssets
      : []
    : Array.isArray(meta?.themes)
      ? meta.themes
      : [];
  const themeAssets = rawAssets.map(normalizeThemeAssetSummary);
  const themeCount = themeAssets.length;
  const resolvedLocationCount =
    typeof assignedLocationCount === 'number'
      ? assignedLocationCount
      : typeof meta?.assignedLocationCount === 'number'
        ? meta.assignedLocationCount
        : 0;

  const resolvedCompiler = compiler || (await loadDefaultCompilerSafe());
  let loaders;
  if (resolvedCompiler && typeof resolvedCompiler.buildLoaderSnippet === 'function') {
    const ghlJs = resolvedCompiler.buildLoaderSnippet({
      origin: baseUrl,
      slug,
      targetSummary,
      style: 'ghl-js',
    });
    const cssImport = resolvedCompiler.buildLoaderSnippet({
      origin: baseUrl,
      slug,
      targetSummary,
      style: 'css-import',
    });
    const splitJs = resolvedCompiler.buildLoaderSnippet({
      origin: baseUrl,
      slug,
      targetSummary,
      style: 'split-js',
    });
    const scriptTag = resolvedCompiler.buildLoaderSnippet({
      origin: baseUrl,
      slug,
      targetSummary,
      style: 'html-tag',
    });
    loaders = {
      ghlJs,
      splitSnippet: `${cssImport}\n\n${splitJs}`,
      scriptTag,
    };
  } else {
    loaders = buildFallbackLoaders({ baseUrl, slug, targetSummary });
  }

  return {
    slug,
    scriptUrl,
    runtimeHash,
    runtimeFilename,
    targetSummary,
    deployedAt,
    themeCount,
    assignedLocationCount: resolvedLocationCount,
    themeAssets,
    loaders,
  };
}

/**
 * Compile and atomically publish the single agency script bundle from store state.
 */
export async function publishAgencyBundle({
  store,
  scriptsDir,
  publicBaseUrl,
  compiler,
  compact = true,
}) {
  const baseUrl = normalizeBaseUrl(publicBaseUrl);
  const resolvedCompiler = compiler || (await loadDefaultCompiler());
  const initialAgency = await store.getAgency();
  const lockSlug = initialAgency?.slug || DEFAULT_AGENCY_SLUG;

  return withPublishLock(`${path.resolve(scriptsDir)}::${lockSlug}`, async () => {
    const [agency, themes, assignments] = await Promise.all([
      store.getAgency(),
      store.listThemes(),
      store.listAssignments(),
    ]);

    const locationsByThemeId = new Map();
    for (const assignment of assignments) {
      const list = locationsByThemeId.get(assignment.themeId) || [];
      list.push(assignment.locationId);
      locationsByThemeId.set(assignment.themeId, list);
    }

    const locationThemes = [];
    let assignedLocationCount = 0;
    for (const theme of themes) {
      const locationIds = locationsByThemeId.get(theme.id) || [];
      if (locationIds.length === 0) continue;
      assignedLocationCount += locationIds.length;
      locationThemes.push({
        theme: {
          ...theme.config,
          id: theme.id,
          name: theme.name,
        },
        locationIds,
      });
    }

    const agencyDomain = agency.agencyConfig?.brand?.domain || DEFAULT_AGENCY_DOMAIN;
    const result = resolvedCompiler.compileAgencyBundle(
      {
        slug: agency.slug,
        agencyDomain,
        locationThemes,
        agencyConfig: agency.agencyConfig,
      },
      { compact, origin: baseUrl }
    );

    const entryCode = typeof result.loaderJs === 'string' ? result.loaderJs : result.entryJs || '';
    const loaderBuf = Buffer.from(entryCode, 'utf8');
    const runtimeBuf = Buffer.from(result.runtimeJs, 'utf8');
    const sidecarBuf = result.sidecarCss ? Buffer.from(result.sidecarCss, 'utf8') : Buffer.alloc(0);

    const validatedThemes = (result.themeAssets || []).map((asset) => {
      const cssBuf = Buffer.from(asset.css, 'utf8');
      const cssFilename = asset.cssFilename || `${result.slug}.${asset.key}.${asset.cssHash}.css`;
      return {
        key: asset.key,
        name: asset.name || asset.key,
        cssBuf,
        cssFilename,
        cssHash: asset.cssHash,
        cssBytes: cssBuf.length,
        cssUrl: `${baseUrl}/scripts/${cssFilename}`,
      };
    });

    const deployedAt = new Date().toISOString();
    await writeHostedReleaseUnlocked({
      scriptsDir,
      publicBaseUrl: baseUrl,
      slug: result.slug,
      loaderBuf,
      runtimeBuf,
      runtimeFilename: result.runtimeFilename,
      runtimeHash: result.runtimeHash,
      validatedThemes,
      sidecarBuf,
      meta: {
        themeName: agency.name || result.slug,
        mode: 'bundle',
        targetSummary: result.targetSummary,
        locationId: result.locationId || '',
      },
      extraMeta: {
        themeCount: validatedThemes.length,
        assignedLocationCount,
      },
      updatedAt: deployedAt,
    });

    const updatedAgency = await store.recordDeployment({
      runtimeHash: result.runtimeHash,
      targetSummary: result.targetSummary,
      deployedAt,
    });

    const deployment = await buildDeploymentSummary({
      agency: updatedAgency,
      publicBaseUrl: baseUrl,
      scriptsDir,
      compiler: resolvedCompiler,
      hostedResult: result,
      assignedLocationCount,
    });

    return { agency: updatedAgency, result, deployment };
  });
}
