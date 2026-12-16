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
  slug: string;
  filename: string;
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
  style?: 'ghl-js' | 'html-tag';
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

  const hostedJs = `/* ==========================================================================
 * AD-IOS Theme Builder — Self-Contained Hosted Theme Script
 * Slug: ${slug} | File: ${filename}
 * Themes: ${resolvedThemes.length} | Target: ${targetSummary}
 * Contains: Google Fonts loader + Scoped CSS + Sub-Account Targeting Runtime
 * ========================================================================== */
(function () {
  try {
    var head = document.head || document.documentElement;
    if (!head) return;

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

    var styleId = ${styleIdJson};
    var styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      head.appendChild(styleEl);
    }
    styleEl.textContent = ${cssJson};
  } catch (err) {
    if (window.console && console.warn) {
      console.warn('[AD-IOS Hosted CSS]', err);
    }
  }
})();

${runtimeJs}`;

  return {
    hostedJs,
    slug,
    filename,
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

  if (options.style === 'html-tag') {
    return `<script src="${scriptUrl}" defer></script>`;
  }

  const targetLine = options.targetSummary
    ? `\n * Target: ${options.targetSummary}`
    : '';

  return `/* AD-IOS Theme Builder — Hosted Script Loader
 * Hosted File: ${scriptUrl}${targetLine}
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom JS
 */
(function () {
  var id = ${safeJsonLiteral(`adios-hosted-loader-${slug}`)};
  var flag = ${safeJsonLiteral(`__adiosLoader_${slug}`)};
  if (window[flag] || document.getElementById(id)) return;
  window[flag] = true;
  var s = document.createElement('script');
  s.id = id;
  s.src = ${safeJsonLiteral(`${scriptUrl}?v=`)} + Math.floor(Date.now() / 60000);
  s.defer = true;
  (document.head || document.documentElement).appendChild(s);
})();`;
}
