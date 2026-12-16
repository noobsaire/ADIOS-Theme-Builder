import { computeThemeTokens, type ThemeTokens } from './colorEngine';
import { compileBundleCss, compileThemeCss } from './compileCss';
import { compileBundleJs, compileThemeJs } from './compileJs';
import type { ThemeConfig } from './schema';

export interface CompileResult {
  css: string;
  js: string;
  tokens?: ThemeTokens;
  stats: {
    cssBytes: number;
    jsBytes: number;
    themeCount: number;
  };
}

function byteSize(str: string): number {
  return new TextEncoder().encode(str).length;
}

export function compileTheme(
  config: ThemeConfig,
  options?: { mode?: 'production' | 'preview'; compact?: boolean }
): CompileResult {
  const mode = options?.mode ?? 'production';
  const compact = options?.compact ?? false;
  const tokens = computeThemeTokens(config);
  const css = compileThemeCss(config, tokens, { mode, compact });
  const js = mode === 'production' ? compileThemeJs(config, { compact }) : '';

  return {
    css,
    js,
    tokens,
    stats: {
      cssBytes: byteSize(css),
      jsBytes: byteSize(js),
      themeCount: 1,
    },
  };
}

export function compileThemeBundle(
  themes: ThemeConfig[],
  options?: { compact?: boolean }
): CompileResult {
  const compact = options?.compact ?? false;
  const css = compileBundleCss(themes, { compact });
  const js = compileBundleJs(themes, { compact });

  return {
    css,
    js,
    stats: {
      cssBytes: byteSize(css),
      jsBytes: byteSize(js),
      themeCount: themes.length,
    },
  };
}

export * from './schema';
export * from './templates';
export * from './colorEngine';
export * from './ghlSelectors';
export * from './compileCss';
export * from './compileJs';
export * from './compileHostedJs';
