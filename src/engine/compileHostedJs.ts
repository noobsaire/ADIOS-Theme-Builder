import { AGENCY_BRAND } from '../config/agencyBrand';
import { computeThemeTokens } from './colorEngine';
import { compileBundleCss, compileThemeCss } from './compileCss';
import {
  buildRuntimeThemePayload,
  compileBundleJsFromPayloads,
  type HostedThemeCssRef,
} from './compileJs';
import { shortContentHash } from './hash';
import {
  agencyConfigToThemeConfig,
  extractLocationId,
  FONT_OPTIONS,
  normalizeAgencyDomain,
  normalizeLocationIds,
  slugifyThemeId,
  type AgencyStyleConfig,
  type ThemeConfig,
} from './schema';

export interface CompileHostedOptions {
  slug?: string;
  compact?: boolean;
  targetOverrideLocationId?: string;
  origin?: string;
}

export interface AgencyBundleInput {
  slug: string;
  agencyDomain: string;
  locationThemes: Array<{ theme: ThemeConfig; locationIds: string[] }>;
  agencyConfig?: AgencyStyleConfig;
}

export interface AgencyBundleOptions {
  compact?: boolean;
  origin?: string;
}

export interface HostedThemeAsset {
  key: string;
  name: string;
  css: string;
  cssFilename: string;
  cssHash: string;
  cssBytes: number;
  fontUrls: string[];
}

export interface HostedScriptResult {
  loaderJs: string;
  loaderBytes: number;
  runtimeJs: string;
  runtimeFilename: string;
  runtimeHash: string;
  runtimeBytes: number;
  themeAssets: HostedThemeAsset[];
  sidecarCss: string;
  sidecarCssHash: string;
  slug: string;
  filename: string;
  cssFilename: string;
  cssBytes: number;
  jsBytes: number;
  targetSummary: string;
  locationId: string;
}

export interface LoaderSnippetOptions {
  origin?: string;
  slug: string;
  targetSummary?: string;
  style?: 'ghl-js' | 'split-js' | 'html-tag' | 'css-import';
}

function byteSize(str: string): number {
  return new TextEncoder().encode(str).length;
}

function safeJsonLiteral(value: unknown): string {
  return JSON.stringify(value)
    .replace(/<\/script/gi, '<\\/script')
    .replace(/<\/style/gi, '<\\/style')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function getFontUrl(fontId: string): string {
  return (FONT_OPTIONS.find((f) => f.id === fontId) ?? FONT_OPTIONS[0]).googleUrl;
}

function stripFontImports(css: string): string {
  return css.replace(/@import\s+url\((['"]?)[^)]+\1\)\s*;?\s*/gi, '').trim();
}

function summarizeTargets(themes: ThemeConfig[]): { summary: string; locationId: string } {
  if (themes.length === 0) {
    return { summary: '0 sub-accounts (Default GHL reset)', locationId: '' };
  }

  if (themes.length === 1) {
    const t = themes[0];
    if (t.targeting.mode === 'single') {
      const id = extractLocationId(t.targeting.locationId);
      return {
        summary: id ? `Location ID: ${id}` : 'Location ID: (unset)',
        locationId: id,
      };
    }
    if (t.targeting.mode === 'locations') {
      const ids = normalizeLocationIds(t.targeting.locationIds);
      return {
        summary: `${ids.length} sub-account${ids.length === 1 ? '' : 's'} (1 theme)`,
        locationId: ids.join(', '),
      };
    }
    return { summary: 'All Sub-Accounts', locationId: '' };
  }

  const baseCount = themes.filter((t) => t.targeting.mode === 'all').length;
  const singleIds = themes
    .filter((t) => t.targeting.mode === 'single')
    .map((t) => extractLocationId(t.targeting.locationId))
    .filter(Boolean);
  const singleCount = themes.filter((t) => t.targeting.mode === 'single').length;

  return {
    summary: `Multi-Theme Bundle (${baseCount} base, ${singleCount} location override${singleCount === 1 ? '' : 's'})`,
    locationId: singleIds.join(', '),
  };
}

function assembleHostedResult(params: {
  slug: string;
  themes: ThemeConfig[];
  targetSummary: string;
  locationId: string;
  compact: boolean;
  origin?: string;
}): HostedScriptResult {
  const { slug, themes, targetSummary, locationId, compact } = params;
  const fallbackOrigin = (params.origin || AGENCY_BRAND.hostedBaseUrl).replace(/\/+$/, '');
  const filename = `${slug}.js`;
  const cssFilename = `${slug}.css`;

  const seenKeys = new Set<string>();
  const themeAssets: HostedThemeAsset[] = [];
  const hostedCssManifest: Record<string, HostedThemeCssRef> = {};

  for (const theme of themes) {
    const key = slugifyThemeId(theme.id || theme.name, 'adios-theme');
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const rawThemeCss = compileThemeCss(theme, computeThemeTokens(theme), { compact });
    const css = stripFontImports(rawThemeCss);
    const cssHash = shortContentHash(css);
    const themeCssFilename = `${slug}.${key}.${cssHash}.css`;
    const fontUrl = getFontUrl(theme.fontId);
    const fontUrls = fontUrl ? [fontUrl] : [];

    themeAssets.push({
      key,
      name: theme.name,
      css,
      cssFilename: themeCssFilename,
      cssHash,
      cssBytes: byteSize(css),
      fontUrls,
    });

    hostedCssManifest[key] = {
      cssFilename: themeCssFilename,
      cssHash,
      fontUrls,
    };
  }

  const payloads = buildRuntimeThemePayload(themes, hostedCssManifest);
  const runtimeJs = compileBundleJsFromPayloads(payloads, {
    compact,
    sourceId: slug,
  });
  const runtimeHash = shortContentHash(runtimeJs);
  const runtimeFilename = `${slug}.runtime.${runtimeHash}.js`;

  const sidecarCss =
    themeAssets.length === 0
      ? ''
      : themeAssets.length === 1
        ? themeAssets[0].css
        : stripFontImports(compileBundleCss(themes, { compact }));
  const sidecarCssHash = shortContentHash(sidecarCss);

  const fallbackBaseDirJson = safeJsonLiteral(`${fallbackOrigin}/scripts/`);
  const runtimeScriptIdJson = safeJsonLiteral(`adios-hosted-runtime-${slug}-${runtimeHash}`);
  const runtimeFilenameJson = safeJsonLiteral(runtimeFilename);
  const slugJson = safeJsonLiteral(slug);

  const loaderJs = `/* ==========================================================================
 * AD-IOS Theme Builder — Hosted Theme Bootstrapper
 * Slug: ${slug} | Runtime: ${runtimeFilename} | Themes: ${themeAssets.length}
 * Target: ${targetSummary}
 * ========================================================================== */
(function () {
  try {
    var head = document.head || document.documentElement;
    if (!head) return;
    var cur = document.currentScript || null;
    var cssMode = cur && cur.getAttribute('data-css-mode') === 'external' ? 'external' : 'managed';
    var baseDir = (cur && cur.src) ? cur.src.replace(/[^/?#]+(?:[?#].*)?$/, '') : ${fallbackBaseDirJson};
    var rtId = ${runtimeScriptIdJson};
    if (document.getElementById(rtId)) return;
    var s = document.createElement('script');
    s.id = rtId;
    s.src = baseDir + ${runtimeFilenameJson};
    s.setAttribute('data-adios-slug', ${slugJson});
    s.setAttribute('data-adios-css-mode', cssMode);
    s.setAttribute('data-adios-base-dir', baseDir);
    s.defer = true;
    head.appendChild(s);
  } catch (err) {
    if (window.console && console.warn) {
      console.warn('[AD-IOS Hosted Loader]', err);
    }
  }
})();`;

  const runtimeBytes = byteSize(runtimeJs);

  return {
    loaderJs,
    loaderBytes: byteSize(loaderJs),
    runtimeJs,
    runtimeFilename,
    runtimeHash,
    runtimeBytes,
    themeAssets,
    sidecarCss,
    sidecarCssHash,
    slug,
    filename,
    cssFilename,
    cssBytes: byteSize(sidecarCss),
    jsBytes: runtimeBytes,
    targetSummary,
    locationId,
  };
}

export function compileHostedScript(
  themes: ThemeConfig[],
  options?: CompileHostedOptions
): HostedScriptResult {
  const compact = options?.compact ?? false;
  const overrideRaw = options?.targetOverrideLocationId?.trim() ?? '';

  const resolvedThemes: ThemeConfig[] =
    themes.length === 1 && overrideRaw
      ? [
          {
            ...themes[0],
            targeting: {
              ...themes[0].targeting,
              mode: 'single',
              locationId: extractLocationId(overrideRaw),
            },
          },
        ]
      : themes;

  const defaultSlugBase =
    resolvedThemes.length === 1
      ? resolvedThemes[0].id || resolvedThemes[0].name
      : 'ad-ios-bundle';
  const slug = slugifyThemeId(options?.slug || defaultSlugBase, 'adios-theme');
  const { summary: targetSummary, locationId } = summarizeTargets(resolvedThemes);

  return assembleHostedResult({
    slug,
    themes: resolvedThemes,
    targetSummary,
    locationId,
    compact,
    origin: options?.origin,
  });
}

export function compileAgencyBundle(
  input: AgencyBundleInput,
  options?: AgencyBundleOptions
): HostedScriptResult {
  const compact = options?.compact ?? false;
  const slug = slugifyThemeId(
    input.slug || AGENCY_BRAND.defaultAgencySlug,
    AGENCY_BRAND.defaultAgencySlug
  );
  const allowedHost = normalizeAgencyDomain(input.agencyDomain, AGENCY_BRAND.defaultDomain);

  const seenLocationIds = new Map<string, string>();
  const seenThemeKeys = new Set<string>();
  const compiledThemes: ThemeConfig[] = [];
  let activeSubThemeCount = 0;

  for (const entry of input.locationThemes) {
    const cleanedIds = normalizeLocationIds(entry.locationIds);
    if (cleanedIds.length === 0) continue;

    const themeKey = slugifyThemeId(entry.theme.id || entry.theme.name, 'adios-theme');
    if (seenThemeKeys.has(themeKey)) {
      throw new Error(`Duplicate theme key "${themeKey}" in agency bundle.`);
    }

    for (const locId of cleanedIds) {
      const existingOwner = seenLocationIds.get(locId);
      if (existingOwner) {
        throw new Error(
          `Duplicate locationId "${locId}" assigned to multiple themes ("${existingOwner}" and "${entry.theme.name || themeKey}").`
        );
      }
      seenLocationIds.set(locId, entry.theme.name || themeKey);
    }

    seenThemeKeys.add(themeKey);
    activeSubThemeCount++;
    compiledThemes.push({
      ...entry.theme,
      targeting: {
        mode: 'locations',
        locationId: '',
        locationIds: cleanedIds,
        allowedHost,
        subAccountLabel: entry.theme.targeting.subAccountLabel,
        applyToAgency: false,
        applyToLogin: false,
        restrictToDomain: true,
      },
    });
  }

  const agencyConfig = input.agencyConfig;
  const applyLogin = Boolean(
    agencyConfig && agencyConfig.applyToLogin && agencyConfig.login.enabled
  );
  const applyAgency = Boolean(agencyConfig && agencyConfig.applyToAgency);

  if (agencyConfig && (applyLogin || applyAgency)) {
    if (seenThemeKeys.has('agency-global')) {
      throw new Error(
        'Theme key "agency-global" is reserved for Agency & Login styling.'
      );
    }
    const synthetic = agencyConfigToThemeConfig(agencyConfig);
    synthetic.targeting = {
      mode: 'agency',
      locationId: '',
      allowedHost,
      subAccountLabel: '',
      applyToAgency: applyAgency,
      applyToLogin: applyLogin,
      restrictToDomain: true,
    };
    compiledThemes.push(synthetic);
  }

  const totalLocations = seenLocationIds.size;
  const subPart =
    totalLocations === 0
      ? '0 sub-accounts'
      : `${totalLocations} sub-account${totalLocations === 1 ? '' : 's'} (${activeSubThemeCount} theme${activeSubThemeCount === 1 ? '' : 's'})`;
  const extras: string[] = [];
  if (applyLogin) extras.push('Login active');
  if (applyAgency) extras.push('Agency active');
  const targetSummary =
    totalLocations === 0 && extras.length === 0
      ? '0 sub-accounts (Default GHL reset)'
      : [subPart, ...extras].join(' · ');

  return assembleHostedResult({
    slug,
    themes: compiledThemes,
    targetSummary,
    locationId: Array.from(seenLocationIds.keys()).join(', '),
    compact,
    origin: options?.origin,
  });
}

export function buildLoaderSnippet(options: LoaderSnippetOptions): string {
  const baseUrl = (options.origin || 'https://themes.ad-ios.com').replace(/\/+$/, '');
  const slug = slugifyThemeId(options.slug, 'adios-theme');
  const scriptUrl = `${baseUrl}/scripts/${slug}.js`;
  const cssUrl = `${baseUrl}/scripts/${slug}.css`;

  if (options.style === 'html-tag') {
    return `<script src="${scriptUrl}" fetchpriority="high" defer></script>`;
  }

  if (options.style === 'css-import') {
    return `/* AD-IOS Theme Builder — External Render-Blocking CSS (Step 1 of 2)
 * Hosted CSS: ${cssUrl}
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom CSS (top of box)
 */
@import url("${cssUrl}");`;
  }

  const targetLine = options.targetSummary
    ? `\n * Target: ${options.targetSummary}`
    : '';
  const idJson = safeJsonLiteral(`adios-hosted-loader-${slug}`);
  const flagJson = safeJsonLiteral(`__adiosLoader_${slug}`);
  const baseUrlJson = safeJsonLiteral(baseUrl);
  const scriptUrlJson = safeJsonLiteral(scriptUrl);

  if (options.style === 'split-js') {
    return `/* AD-IOS Theme Builder — JS-Only Runtime Loader (Step 2 of 2, External CSS Mode)
 * Hosted Entry: ${scriptUrl}${targetLine}
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom JS
 */
(function () {
  var id = ${idJson};
  var flag = ${flagJson};
  if (window[flag] || document.getElementById(id)) return;
  window[flag] = true;
  var head = document.head || document.documentElement;
  if (!head) return;

  if (!document.querySelector('link[rel="preconnect"][href="' + ${baseUrlJson} + '"]')) {
    var pc = document.createElement('link');
    pc.rel = 'preconnect';
    pc.href = ${baseUrlJson};
    pc.crossOrigin = '';
    head.appendChild(pc);
  }

  var s = document.createElement('script');
  s.id = id;
  s.src = ${scriptUrlJson};
  s.setAttribute('data-css-mode', 'external');
  s.defer = true;
  head.appendChild(s);
})();`;
  }

  const styleIdJson = safeJsonLiteral(`adios-hosted-css-${slug}`);
  const cachePrefixJson = safeJsonLiteral(`adios_theme_cache_${slug}_`);

  return `/* AD-IOS Theme Builder — Hosted Script Loader (Per-Subaccount Isolation + Hash-Versioned Cache)
 * Hosted Entry: ${scriptUrl}${targetLine}
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom JS
 */
(function () {
  var id = ${idJson};
  var flag = ${flagJson};
  if (window[flag] || document.getElementById(id)) return;
  window[flag] = true;
  var head = document.head || document.documentElement;
  if (!head) return;

  try {
    var host = (window.location.hostname || '').replace(/\\.+$/, '').toLowerCase();
    if (host !== 'app.gohighlevel.com' && !/(?:^|\\.)gohighlevel\\.com$/.test(host)) {
      var path = window.location.pathname || '/';
      var m = path.match(/\\/(?:v2\\/)?location\\/([^/?#]+)/i);
      var scopeKey = m && m[1] ? 'loc:' + m[1] : (/^\\/login/i.test(path) ? 'login' : 'agency');
      var cachedTheme = localStorage.getItem('adios_active_theme_' + scopeKey);
      if (cachedTheme) {
        var raw = localStorage.getItem(${cachePrefixJson} + cachedTheme);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.hash && typeof parsed.css === 'string') {
            document.documentElement.setAttribute('data-ag-theme', cachedTheme);
            var styleEl = document.getElementById(${styleIdJson});
            if (!styleEl) {
              styleEl = document.createElement('style');
              styleEl.id = ${styleIdJson};
              head.appendChild(styleEl);
            }
            styleEl.setAttribute('data-css-hash', parsed.hash);
            styleEl.textContent = parsed.css;
            if (Array.isArray(parsed.fontUrls)) {
              for (var i = 0; i < parsed.fontUrls.length; i++) {
                var href = parsed.fontUrls[i];
                if (href && !document.querySelector('link[data-adios-font="' + href + '"]')) {
                  var fl = document.createElement('link');
                  fl.rel = 'stylesheet';
                  fl.href = href;
                  fl.setAttribute('data-adios-font', href);
                  head.appendChild(fl);
                }
              }
            }
          }
        }
      }
    }
  } catch (e) {}

  if (!document.querySelector('link[rel="preconnect"][href="' + ${baseUrlJson} + '"]')) {
    var pc = document.createElement('link');
    pc.rel = 'preconnect';
    pc.href = ${baseUrlJson};
    pc.crossOrigin = '';
    head.appendChild(pc);
  }

  var s = document.createElement('script');
  s.id = id;
  s.src = ${scriptUrlJson};
  s.defer = true;
  head.appendChild(s);
})();`;
}
