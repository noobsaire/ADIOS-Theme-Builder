import { computeThemeTokens } from './colorEngine';
import { compileBundleCss, compileThemeCss } from './compileCss';
import { compileBundleJs } from './compileJs';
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
}

export interface HostedScriptResult {
  hostedJs: string;
  hostedCss: string;
  slug: string;
  filename: string;
  cssFilename: string;
  cssBytes: number;
  jsBytes: number;
  hostedBytes: number;
  targetSummary: string;
  locationId: string;
}

export interface LoaderSnippetOptions {
  origin?: string;
  slug: string;
  targetSummary?: string;
  style?: 'ghl-js' | 'html-tag' | 'css-import' | 'fast-head';
  version?: string | number;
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

  const fontUrls = Array.from(
    new Set(resolvedThemes.map((t) => getFontUrl(t.fontId)).filter(Boolean))
  );

  const rawCss =
    resolvedThemes.length === 1
      ? compileThemeCss(
          resolvedThemes[0],
          computeThemeTokens(resolvedThemes[0]),
          { mode: 'production', compact }
        )
      : compileBundleCss(resolvedThemes, { compact });

  const cssBody = stripFontImports(rawCss);
  const runtimeJs = compileBundleJs(resolvedThemes, { compact });

  const fontUrlsJson = safeJsonLiteral(fontUrls);
  const cssJson = safeJsonLiteral(cssBody);
  const styleIdJson = safeJsonLiteral(`adios-hosted-css-${slug}`);
  const cacheKeyJson = safeJsonLiteral(`adios_theme_cache_${slug}`);

  const hostedJs = `/* ==========================================================================
 * AD-IOS Theme Builder — Self-Contained Hosted Theme Script
 * Slug: ${slug} | File: ${filename} | CSS: ${cssFilename}
 * Themes: ${resolvedThemes.length} | Target: ${targetSummary}
 * Contains: Google Fonts loader + Scoped CSS + 0ms Local Cache + Targeting Runtime
 * ========================================================================== */
(function () {
  try {
    var head = document.head || document.documentElement;
    if (!head) return;

    var preconnects = [
      { href: 'https://fonts.googleapis.com', crossOrigin: false },
      { href: 'https://fonts.gstatic.com', crossOrigin: true }
    ];
    for (var p = 0; p < preconnects.length; p++) {
      var pc = preconnects[p];
      if (!document.querySelector('link[rel="preconnect"][href="' + pc.href + '"]')) {
        var pcLink = document.createElement('link');
        pcLink.rel = 'preconnect';
        pcLink.href = pc.href;
        if (pc.crossOrigin) pcLink.crossOrigin = '';
        head.appendChild(pcLink);
      }
    }

    var fontUrls = ${fontUrlsJson};
    for (var i = 0; i < fontUrls.length; i++) {
      var href = fontUrls[i];
      if (!document.querySelector('link[data-adios-font="' + href + '"]')) {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-adios-font', href);
        head.appendChild(link);
      }
    }

    var cssText = ${cssJson};
    var styleId = ${styleIdJson};
    var styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      head.appendChild(styleEl);
    }
    if (styleEl.textContent !== cssText) {
      styleEl.textContent = cssText;
    }

    try {
      localStorage.setItem(${cacheKeyJson}, JSON.stringify({ css: cssText, fontUrls: fontUrls }));
    } catch (e) {}
  } catch (err) {
    if (window.console && console.warn) {
      console.warn('[AD-IOS Hosted CSS]', err);
    }
  }
})();

${runtimeJs}`;

  return {
    hostedJs,
    hostedCss: cssBody,
    slug,
    filename,
    cssFilename,
    cssBytes: byteSize(cssBody),
    jsBytes: byteSize(runtimeJs),
    hostedBytes: byteSize(hostedJs),
    targetSummary,
    locationId,
  };
}

export function buildLoaderSnippet(options: LoaderSnippetOptions): string {
  const baseUrl = (options.origin || 'https://themes.ad-ios.com').replace(/\/+$/, '');
  const slug = slugifyThemeId(options.slug, 'adios-theme');
  const scriptUrl = `${baseUrl}/scripts/${slug}.js`;
  const cssUrl = `${baseUrl}/scripts/${slug}.css`;
  const versionRaw = options.version !== undefined && options.version !== null ? String(options.version).trim() : '';
  const verQuery = versionRaw ? `?v=${encodeURIComponent(versionRaw)}` : '';

  if (options.style === 'html-tag') {
    return `<script src="${scriptUrl}${verQuery}" defer></script>`;
  }

  if (options.style === 'css-import') {
    return `/* AD-IOS Theme Builder — Fast Render-Blocking CSS (Zero FOUC)
 * Hosted CSS: ${cssUrl}${verQuery}
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom CSS (top of box)
 */
@import url("${cssUrl}${verQuery}");`;
  }

  if (options.style === 'fast-head') {
    return `<!-- AD-IOS Theme Builder — Fast Preconnect + Preload + Split CSS/JS -->
<link rel="preconnect" href="${baseUrl}" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" href="${cssUrl}${verQuery}" as="style">
<link rel="stylesheet" href="${cssUrl}${verQuery}">
<link rel="preload" href="${scriptUrl}${verQuery}" as="script">
<script src="${scriptUrl}${verQuery}" defer></script>`;
  }

  const targetLine = options.targetSummary
    ? `\n * Target: ${options.targetSummary}`
    : '';
  const styleIdJson = safeJsonLiteral(`adios-hosted-css-${slug}`);
  const cacheKeyJson = safeJsonLiteral(`adios_theme_cache_${slug}`);

  return `/* AD-IOS Theme Builder — Hosted Script Loader (0ms Local Cache + Preconnect)
 * Hosted File: ${scriptUrl}${targetLine}
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom JS
 */
(function () {
  var id = ${safeJsonLiteral(`adios-hosted-loader-${slug}`)};
  var flag = ${safeJsonLiteral(`__adiosLoader_${slug}`)};
  if (window[flag] || document.getElementById(id)) return;
  window[flag] = true;
  var head = document.head || document.documentElement;
  if (!head) return;

  try {
    var path = window.location.pathname || '/';
    var m = path.match(/\\/(?:v2\\/)?location\\/([^/?#]+)/i);
    var scopeKey = m && m[1] ? 'loc:' + m[1] : (/^\\/login/i.test(path) ? 'login' : 'agency');
    var cachedTheme = localStorage.getItem('adios_active_theme_' + scopeKey);
    var raw = localStorage.getItem(${cacheKeyJson});
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.css) {
        if (cachedTheme) {
          document.documentElement.setAttribute('data-ag-theme', cachedTheme);
        }
        var styleEl = document.getElementById(${styleIdJson});
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = ${styleIdJson};
          head.appendChild(styleEl);
        }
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
  } catch (e) {}

  if (!document.querySelector('link[rel="preconnect"][href=${safeJsonLiteral(baseUrl)}]')) {
    var pc = document.createElement('link');
    pc.rel = 'preconnect';
    pc.href = ${safeJsonLiteral(baseUrl)};
    pc.crossOrigin = '';
    head.appendChild(pc);
  }

  var s = document.createElement('script');
  s.id = id;
  s.src = ${safeJsonLiteral(`${scriptUrl}?v=`)} + Math.floor(Date.now() / 60000);
  s.defer = true;
  head.appendChild(s);
})();`;
}
