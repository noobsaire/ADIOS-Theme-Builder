import { computeThemeTokens, hexToRgba, type ThemeTokens } from './colorEngine';
import { scopeSelectors } from './ghlSelectors';
import { FONT_OPTIONS, slugifyThemeId, type ThemeConfig } from './schema';

export interface CompileCssOptions {
  mode: 'production' | 'preview';
  compact?: boolean;
}

function getFont(fontId: string) {
  return FONT_OPTIONS.find((f) => f.id === fontId) ?? FONT_OPTIONS[0];
}

function compactCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>+~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function buildGradientSpacePreamble(): string {
  return `:root {
  --ag-grad-space: ;
}
@supports (background: linear-gradient(in oklab, white, black)) {
  :root {
    --ag-grad-space: in oklab;
  }
}`;
}

function buildSingleThemeCssBlock(
  config: ThemeConfig,
  tokens: ThemeTokens,
  mode: 'production' | 'preview'
): string {
  const themeKey = slugifyThemeId(config.id || config.name, 'adios-theme');
  const root = `html[data-ag-theme="${themeKey}"]`;
  const font = getFont(config.fontId);

  const surfaceShadow =
    config.layout.surfaceStyle === 'flat'
      ? 'none'
      : config.layout.surfaceStyle === 'glass'
        ? '0 10px 30px -12px rgba(15, 23, 42, 0.14)'
        : '0 4px 16px -4px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.04)';

  const surfaceBackdrop = config.layout.surfaceStyle === 'glass' ? 'blur(14px)' : 'none';
  const surfaceBgValue =
    config.layout.surfaceStyle === 'glass' ? hexToRgba(tokens.surfaceBg, 0.82) : tokens.surfaceBg;

  const iconPx =
    config.menuStyle.iconSize === 'sm'
      ? '16px'
      : config.menuStyle.iconSize === 'lg'
        ? '22px'
        : '18px';

  const sections: string[] = [];

  // 1. Scoped Design Tokens
  sections.push(`/* ── Theme: ${config.name} (${themeKey}) ── */
${root} {
  --ag-primary: ${tokens.primary};
  --ag-primary-hover: ${tokens.primaryHover};
  --ag-primary-active: ${tokens.primaryActive};
  --ag-primary-soft: ${tokens.primarySoft};
  --ag-primary-soft-strong: ${tokens.primarySoftStrong};
  --ag-on-primary: ${tokens.onPrimary};
  --ag-accent: ${tokens.accent};
  --ag-accent-soft: ${tokens.accentSoft};
  --ag-on-accent: ${tokens.onAccent};
  --ag-sidebar-bg: ${tokens.sidebarBg};
  --ag-sidebar-text: ${tokens.sidebarText};
  --ag-sidebar-muted: ${tokens.sidebarMuted};
  --ag-sidebar-border: ${tokens.sidebarBorder};
  --ag-sidebar-hover: ${tokens.sidebarHoverBg};
  --ag-sidebar-active-bg: ${tokens.sidebarActiveBg};
  --ag-sidebar-active-text: ${tokens.sidebarActiveText};
  --ag-canvas-bg: ${tokens.canvasBg};
  --ag-surface-bg: ${surfaceBgValue};
  --ag-surface-border: ${tokens.surfaceBorder};
  --ag-surface-shadow: ${surfaceShadow};
  --ag-surface-backdrop: ${surfaceBackdrop};
  --ag-text-primary: ${tokens.textPrimary};
  --ag-text-secondary: ${tokens.textSecondary};
  --ag-btn-bg: ${tokens.buttonBg};
  --ag-btn-hover: ${tokens.buttonHoverBg};
  --ag-btn-text: ${tokens.buttonText};
  --ag-btn-gradient: ${tokens.buttonGradient};
  --ag-brand-gradient: ${tokens.brandGradient};
  --ag-banner-gradient: ${tokens.bannerGradient};
  --ag-aurora-gradient: ${tokens.auroraMeshGradient};
  --ag-login-gradient: ${tokens.loginGradient};
  --ag-on-banner: ${tokens.onBanner};
  --ag-radius-card: ${tokens.radiusCard};
  --ag-radius-control: ${tokens.radiusControl};
  --ag-icon-size: ${iconPx};
  --ag-font-family: ${font.cssFamily};
  --ag-stage-1: ${tokens.stageColors[0]};
  --ag-stage-2: ${tokens.stageColors[1]};
  --ag-stage-3: ${tokens.stageColors[2]};
  --ag-stage-4: ${tokens.stageColors[3]};
  --ag-stage-5: ${tokens.stageColors[4]};
}`);

  // 2. Typography & Canvas
  sections.push(`${root} body,
${scopeSelectors(root, 'dashboardMain', mode)} {
  font-family: var(--ag-font-family);
  background-color: var(--ag-canvas-bg) !important;
  color: var(--ag-text-primary);
}`);

  // 3. Sidebar & Navigation
  sections.push(`${scopeSelectors(root, 'sidebar', mode)} {
  background: var(--ag-sidebar-bg) !important;
  color: var(--ag-sidebar-text) !important;
  border-color: var(--ag-sidebar-border) !important;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
}

${scopeSelectors(root, 'navItem', mode)} {
  color: var(--ag-sidebar-text) !important;
  border-radius: var(--ag-radius-control) !important;
  transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease, transform 150ms ease;
}

${scopeSelectors(root, 'navItem', mode, ':hover')} {
  background: var(--ag-sidebar-hover) !important;
  color: var(--ag-sidebar-active-text) !important;
}`);

  // Active item indicator
  let activeIndicatorRules = `background: var(--ag-sidebar-active-bg) !important;\n  color: var(--ag-sidebar-active-text) !important;\n  font-weight: 600;`;
  if (config.menuStyle.activeIndicator === 'bar') {
    activeIndicatorRules = `background: var(--ag-sidebar-hover) !important;\n  color: var(--ag-sidebar-active-text) !important;\n  box-shadow: inset 3px 0 0 var(--ag-primary) !important;\n  font-weight: 600;`;
  } else if (config.menuStyle.activeIndicator === 'tint') {
    activeIndicatorRules = `background: var(--ag-primary-soft-strong) !important;\n  color: var(--ag-sidebar-active-text) !important;\n  font-weight: 600;`;
  } else if (config.menuStyle.activeIndicator === 'glow') {
    activeIndicatorRules = `background: var(--ag-brand-gradient) !important;\n  color: var(--ag-on-primary) !important;\n  box-shadow: 0 6px 18px -4px ${hexToRgba(tokens.primary, 0.5)} !important;\n  font-weight: 600;`;
  }

  sections.push(`${scopeSelectors(root, 'navItemActive', mode)} {
  ${activeIndicatorRules}
}`);

  // 4. Top Header & Cards
  sections.push(`${scopeSelectors(root, 'topHeader', mode)} {
  background: var(--ag-surface-bg) !important;
  border-bottom: 1px solid var(--ag-surface-border) !important;
  backdrop-filter: var(--ag-surface-backdrop);
}

${scopeSelectors(root, 'cardSurface', mode)} {
  background: var(--ag-surface-bg) !important;
  border: 1px solid var(--ag-surface-border) !important;
  border-radius: var(--ag-radius-card) !important;
  box-shadow: var(--ag-surface-shadow) !important;
  backdrop-filter: var(--ag-surface-backdrop);
  transition: box-shadow 180ms ease, border-color 180ms ease, transform 180ms ease;
}`);

  // 5. Primary Buttons
  let btnRules = `background: var(--ag-btn-bg) !important;\n  color: var(--ag-btn-text) !important;\n  border: 1px solid transparent !important;`;
  if (config.buttonsPrivacy.buttonStyle === 'gradient') {
    btnRules = `background: var(--ag-btn-gradient) !important;\n  color: var(--ag-btn-text) !important;\n  border: 1px solid transparent !important;\n  box-shadow: 0 6px 16px -6px ${hexToRgba(tokens.buttonBg, 0.55)} !important;`;
  } else if (config.buttonsPrivacy.buttonStyle === 'outline') {
    btnRules = `background: transparent !important;\n  color: var(--ag-btn-bg) !important;\n  border: 1.5px solid var(--ag-btn-bg) !important;`;
  } else if (config.buttonsPrivacy.buttonStyle === 'glass') {
    btnRules = `background: ${hexToRgba(tokens.buttonBg, 0.14)} !important;\n  color: var(--ag-btn-bg) !important;\n  border: 1px solid ${hexToRgba(tokens.buttonBg, 0.34)} !important;\n  backdrop-filter: blur(10px);`;
  }

  sections.push(`${scopeSelectors(root, 'primaryButton', mode)} {
  ${btnRules}
  border-radius: var(--ag-radius-control) !important;
  transition: filter 150ms ease, transform 150ms ease, box-shadow 150ms ease;
}
${scopeSelectors(root, 'primaryButton', mode, ':hover')} {
  filter: brightness(1.06);
}`);

  // 6. Conversations Outbound Bubble
  sections.push(`${scopeSelectors(root, 'conversationsOutbound', mode)} {
  background: var(--ag-brand-gradient) !important;
  color: var(--ag-on-primary) !important;
  border-radius: var(--ag-radius-card) !important;
}`);

  // 7. Opportunities Board
  if (config.opportunities.enabled) {
    const headerRadius =
      config.opportunities.stageHeaderStyle === 'square'
        ? '4px'
        : config.opportunities.stageHeaderStyle === 'pill'
          ? '999px'
          : '11px';

    const headerStyle =
      config.opportunities.stageHeaderStyle === 'top-line'
        ? `background: var(--ag-surface-bg) !important;\n  border-top: 3px solid var(--ag-primary) !important;\n  border-radius: 10px !important;`
        : `background: var(--ag-primary-soft) !important;\n  border: 1px solid ${hexToRgba(tokens.primary, 0.22)} !important;\n  border-radius: ${headerRadius} !important;`;

    const cardStyle =
      config.opportunities.dealCardStyle === 'accent-edge'
        ? `border-left: 3.5px solid var(--ag-primary) !important;`
        : config.opportunities.dealCardStyle === 'soft-tint'
          ? `background: ${hexToRgba(tokens.primary, 0.04)} !important;\n  border: 1px solid ${hexToRgba(tokens.primary, 0.16)} !important;`
          : `border: 1px solid var(--ag-surface-border) !important;`;

    sections.push(`${scopeSelectors(root, 'opportunityStageHeader', mode)} {
  ${headerStyle}
}
${scopeSelectors(root, 'opportunityCard', mode)} {
  border-radius: var(--ag-radius-card) !important;
  ${cardStyle}
}`);
  }

  // 8. Login Page
  if (config.login.enabled) {
    sections.push(`${scopeSelectors(root, 'loginRoot', mode)} {
  background: var(--ag-login-gradient) !important;
}
${scopeSelectors(root, 'loginCard', mode)} {
  border-radius: var(--ag-radius-card) !important;
  box-shadow: 0 24px 54px -18px rgba(15, 23, 42, 0.35) !important;
}
${
  config.login.hideFooter
    ? `${scopeSelectors(root, 'loginFooter', mode)} { display: none !important; }`
    : ''
}`);
  }

  // 9. Privacy Eye PII Blur
  if (config.buttonsPrivacy.privacyEyeEnabled) {
    sections.push(`${scopeSelectors(`${root}[data-ag-privacy="on"]`, 'piiTargets', mode)} {
  filter: blur(6px) !important;
  user-select: none !important;
  transition: filter 180ms ease;
}`);
  }

  // 10. Ambient Shimmer (Motion-safe)
  if (config.layout.ambientShimmer) {
    sections.push(`@keyframes adiosShimmer {
  0% { background-position: -180% 0; }
  100% { background-position: 180% 0; }
}
@media (prefers-reduced-motion: no-preference) {
  ${scopeSelectors(root, 'primaryButton', mode)},
  ${scopeSelectors(root, 'navItemActive', mode)} {
    position: relative;
    overflow: hidden;
  }
  ${scopeSelectors(root, 'primaryButton', mode, '::after')} {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(110deg, transparent 25%, rgba(255, 255, 255, 0.24) 50%, transparent 75%);
    background-size: 220% 100%;
    animation: adiosShimmer 5.5s ease-in-out infinite;
  }
}`);
  }

  // 11. Top-Bar Mode (Production)
  if (mode === 'production' && config.layout.navMode === 'topbar') {
    sections.push(`${root}[data-ag-topbar="true"] #sidebar-v2,
${root}[data-ag-topbar="true"] [data-testid="sidebar"] {
  position: fixed !important;
  top: 0;
  left: 0;
  right: 0;
  width: 100% !important;
  height: 58px !important;
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  padding: 0 16px !important;
  z-index: 60 !important;
  border-right: none !important;
  border-bottom: 1px solid var(--ag-sidebar-border) !important;
}`);
  }

  // 12. Custom CSS Override
  const trimmedOverride = config.customCss.code.trim();
  if (trimmedOverride) {
    if (config.customCss.scopeToTheme) {
      const indented = trimmedOverride
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n');
      sections.push(`/* Scoped Custom CSS Override (${themeKey}) */\n${root} {\n${indented}\n}`);
    } else {
      sections.push(`/* Global Custom CSS Override (${themeKey}) — unscoped by user choice */\n${trimmedOverride}`);
    }
  }

  return sections.filter(Boolean).join('\n\n');
}

export function compileThemeCss(
  config: ThemeConfig,
  tokens: ThemeTokens,
  options: CompileCssOptions
): string {
  const font = getFont(config.fontId);
  const header =
    options.mode === 'production'
      ? `/* ==========================================================================\n * AD-IOS Theme Builder — Custom CSS\n * Theme: ${config.name} | Scope: ${
          config.targeting.mode === 'single'
            ? `Single Sub-Account (${config.targeting.locationId || 'UNSET'})`
            : 'All Sub-Accounts'
        }\n * Install: GHL Agency -> Settings -> Company -> White Label -> Custom CSS\n * ========================================================================== */`
      : '';

  const fontImport = options.mode === 'production' ? `@import url('${font.googleUrl}');` : '';
  const body = buildSingleThemeCssBlock(config, tokens, options.mode);

  const combined = [header, fontImport, buildGradientSpacePreamble(), body]
    .filter(Boolean)
    .join('\n\n');

  return options.compact ? compactCss(combined) : combined;
}

export function compileBundleCss(
  themes: ThemeConfig[],
  options?: { compact?: boolean }
): string {
  const uniqueThemes = themes.length > 0 ? themes : [];
  const header = `/* ==========================================================================
 * AD-IOS Theme Builder — Multi-Theme Coexistence CSS Bundle (${uniqueThemes.length} themes)
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom CSS
 * ========================================================================== */`;

  const uniqueFontUrls = Array.from(
    new Set(uniqueThemes.map((t) => getFont(t.fontId).googleUrl))
  );
  const fontImports = uniqueFontUrls.map((url) => `@import url('${url}');`).join('\n');

  const blocks = uniqueThemes.map((theme) => {
    const tokens = computeThemeTokens(theme);
    return buildSingleThemeCssBlock(theme, tokens, 'production');
  });

  const combined = [header, fontImports, buildGradientSpacePreamble(), ...blocks]
    .filter(Boolean)
    .join('\n\n');

  return options?.compact ? compactCss(combined) : combined;
}
