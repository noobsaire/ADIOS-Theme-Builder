import { computeThemeTokens } from './colorEngine';
import { compileBundleCss, compileThemeCss } from './compileCss';
import { compileBundleJs, type HostedThemeCssRef } from './compileJs';
import { shortContentHash } from './hash';
import {
  extractLocationId,
  FONT_OPTIONS,
  slugifyThemeId,
  type ThemeConfig,
} from './schema';

export interface CompileHostedOptions {
  slug?: string;
  compact?: boolean;
  targetOverrideLocationId?: string;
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
  if (themes.length === 1) {
    const t = themes[0];
    if (t.targeting.mode === 'single') {
      const id = extractLocationId(t.targeting.locationId);
      return {
        summary: id ? `Location ID: ${id}` : 'Location ID: (unset)',
        locationId: id,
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

export function compileHostedScript(
  themes: ThemeConfig[],
  options?: CompileHostedOptions
): HostedScriptResult {
  const compact = options?.compact ?? false;
  const overrideRaw = options?.targetOverrideLocationId?.trim() ?? '';
  const fallbackOrigin = (options?.origin || 'https://themes.ad-ios.com').replace(/\/+$/, '');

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
  const filename = `${slug}.js`;
  const cssFilename = `${slug}.css`;

  const { summary: targetSummary, locationId } = summarizeTargets(resolvedThemes);

  const seenKeys = new Set<string>();
  const themeAssets: HostedThemeAsset[] = [];
  const hostedCssManifest: Record<string, HostedThemeCssRef> = {};

  for (const theme of resolvedThemes) {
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

  const runtimeJs = compileBundleJs(resolvedThemes, {
    compact,
    sourceId: slug,
    hostedCssManifest,
  });
  const runtimeHash = shortContentHash(runtimeJs);
  const runtimeFilename = `${slug}.runtime.${runtimeHash}.js`;

  const sidecarCss =
    themeAssets.length === 1
      ? themeAssets[0].css
      : stripFontImports(compileBundleCss(resolvedThemes, { compact }));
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
