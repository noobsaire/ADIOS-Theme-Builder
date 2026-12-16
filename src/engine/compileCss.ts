import { computeThemeTokens, hexToRgba, type ThemeTokens } from './colorEngine';
import { GHL_MENU_ID_MAP, scopeSelectors } from './ghlSelectors';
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
  --app-shell-page: var(--ag-canvas-bg);
  --app-shell-surface: var(--ag-surface-bg);
  --app-shell-ring: var(--ag-surface-border);
  --app-shell-brand: var(--ag-primary);
}`);

  // 2. Typography & Canvas
  sections.push(`${root} body,
${scopeSelectors(root, 'dashboardMain', mode)} {
  font-family: var(--ag-font-family);
  background-color: var(--ag-canvas-bg) !important;
  color: var(--ag-text-primary);
}`);

  // 3. Sidebar & Navigation
  const activeTextVar =
    config.menuStyle.activeIndicator === 'glow'
      ? 'var(--ag-on-primary)'
      : 'var(--ag-sidebar-active-text)';

  sections.push(`${scopeSelectors(root, 'sidebar', mode)} {
  background: var(--ag-sidebar-bg) !important;
  color: var(--ag-sidebar-text) !important;
  border-color: var(--ag-sidebar-border) !important;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
}

${scopeSelectors(root, 'navItem', mode)} {
  color: var(--ag-sidebar-text) !important;
  opacity: 1 !important;
  border-radius: var(--ag-radius-control) !important;
  transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease, transform 150ms ease;
}

${scopeSelectors(root, 'navItemText', mode)} {
  color: var(--ag-sidebar-text) !important;
  opacity: 1 !important;
}

${scopeSelectors(root, 'navItem', mode, ':hover')} {
  background: var(--ag-sidebar-hover) !important;
  color: var(--ag-sidebar-active-text) !important;
}

${scopeSelectors(root, 'navItem', mode, ':hover .nav-title')},
${scopeSelectors(root, 'navItem', mode, ':hover span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])')} {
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
}

${scopeSelectors(root, 'navItemActive', mode, ' .nav-title')},
${scopeSelectors(root, 'navItemActive', mode, ' span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])')} {
  color: ${activeTextVar} !important;
  opacity: 1 !important;
}`);

  // 3b. Production Sidebar Icons & Switcher/Search Controls
  if (mode === 'production') {
    const imgBaseFilter = tokens.sidebarIsDark
      ? 'brightness(0) invert(1) opacity(0.84)'
      : 'brightness(0) saturate(100%) opacity(0.76)';
    const imgHoverFilter = tokens.sidebarIsDark
      ? 'brightness(0) invert(1) opacity(1)'
      : 'brightness(0) saturate(100%) opacity(1)';
    const imgActiveFilter =
      config.menuStyle.activeIndicator === 'glow' && tokens.onPrimary === '#FFFFFF'
        ? 'brightness(0) invert(1) opacity(1)'
        : imgHoverFilter;

    const isTileStyle =
      config.menuStyle.iconStyle === 'tiles' || config.menuStyle.iconStyle === 'tiles3d';
    const isTiles3d = config.menuStyle.iconStyle === 'tiles3d';

    const perItemTileRules = isTileStyle
      ? config.menuItems
          .flatMap((item) => {
            const ids = GHL_MENU_ID_MAP[item.id] ?? [];
            if (ids.length === 0) return [];
            const selectors = ids
              .flatMap((id) => [
                `${root} #sidebar-v2 a#${id}:has(> img)::before`,
                `${root} #sidebar-v2 a#${id} svg`,
              ])
              .join(',\n');
            const bgRule = isTiles3d
              ? `background: linear-gradient(145deg, ${item.color}, #0F172A) !important;\n  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.42), 0 3px 8px ${hexToRgba(item.color, 0.35)} !important;`
              : `background: ${item.color} !important;`;
            return `${selectors} {\n  ${bgRule}\n}`;
          })
          .join('\n\n')
      : '';

    const defaultTileBgRule = isTiles3d
      ? `background: linear-gradient(145deg, var(--ag-primary), #0F172A) !important;\n  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.42), 0 3px 8px ${hexToRgba(tokens.primary, 0.35)} !important;`
      : 'background: var(--ag-primary) !important;';

    const iconStyleOverrideRules = isTileStyle
      ? `${root} #sidebar-v2 nav a:has(> img) {
  gap: 0 !important;
}

${root} #sidebar-v2 nav a:has(> img)::before {
  content: "" !important;
  display: block !important;
  width: calc(var(--ag-icon-size) + 8px) !important;
  height: calc(var(--ag-icon-size) + 8px) !important;
  flex: 0 0 calc(var(--ag-icon-size) + 8px) !important;
  border-radius: 7px !important;
  ${defaultTileBgRule}
  transition: transform 150ms ease, box-shadow 150ms ease !important;
}

${root} #sidebar-v2 nav a:has(> img) > img {
  width: calc(var(--ag-icon-size) + 8px) !important;
  height: calc(var(--ag-icon-size) + 8px) !important;
  padding: 4px !important;
  box-sizing: border-box !important;
  margin-left: calc((var(--ag-icon-size) + 8px) * -1) !important;
  background: transparent !important;
  box-shadow: none !important;
  position: relative !important;
  z-index: 1 !important;
  filter: brightness(0) invert(1) !important;
}

${root} #sidebar-v2 nav a svg,
${root} [data-testid="sidebar"] nav a svg {
  width: calc(var(--ag-icon-size) + 8px) !important;
  height: calc(var(--ag-icon-size) + 8px) !important;
  padding: 4px !important;
  border-radius: 7px !important;
  box-sizing: border-box !important;
  ${defaultTileBgRule}
}

${root} #sidebar-v2 nav a:has(> img) > img,
${root} #sidebar-v2 nav a:has(> img):hover > img,
${root} #sidebar-v2 nav a .sidebar-image-icon,
${root} #sidebar-v2 nav a:hover .sidebar-image-icon,
${scopeSelectors(root, 'navItemActive', mode, ' img')},
${scopeSelectors(root, 'navItemActive', mode, ' .sidebar-image-icon')} {
  filter: brightness(0) invert(1) !important;
  background: transparent !important;
  box-shadow: none !important;
}

${root} #sidebar-v2 nav a svg,
${root} #sidebar-v2 nav a:hover svg,
${scopeSelectors(root, 'navItemActive', mode, ' svg')} {
  color: #FFFFFF !important;
  opacity: 1 !important;
}

${perItemTileRules}

${root} .v2-collapse #sidebar-v2 nav a img,
${root} .v2-collapse #sidebar-v2 nav a svg {
  margin-right: 0 !important;
}`
      : config.menuStyle.iconStyle === 'brand'
        ? `${root} #sidebar-v2 nav a svg,
${root} #sidebar-v2 nav a i {
  color: var(--ag-primary) !important;
  opacity: 1;
}`
        : config.menuStyle.iconStyle === 'spectrum'
          ? config.menuItems
              .flatMap((item) => {
                const ids = GHL_MENU_ID_MAP[item.id] ?? [];
                if (ids.length === 0) return [];
                const selectors = ids
                  .flatMap((id) => [
                    `${root} #sidebar-v2 a#${id} svg`,
                    `${root} #sidebar-v2 a#${id} i`,
                  ])
                  .join(',\n');
                return `${selectors} {\n  color: ${item.color} !important;\n  opacity: 1;\n}`;
              })
              .join('\n\n')
          : '';

    const controlBg = tokens.sidebarIsDark
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(15, 23, 42, 0.05)';
    const controlHoverBg = tokens.sidebarIsDark
      ? 'rgba(255, 255, 255, 0.14)'
      : 'rgba(15, 23, 42, 0.09)';

    sections.push(`${root} #sidebar-v2 nav a svg,
${root} #sidebar-v2 nav a img,
${root} [data-testid="sidebar"] nav a svg {
  width: var(--ag-icon-size);
  height: var(--ag-icon-size);
  flex-shrink: 0;
}

${root} #sidebar-v2 nav a svg,
${root} #sidebar-v2 nav a i,
${root} [data-testid="sidebar"] nav a svg {
  color: var(--ag-sidebar-text) !important;
  opacity: 0.88;
}

${root} #sidebar-v2 nav a svg[fill]:not([fill="none"]),
${root} #sidebar-v2 nav a svg path[fill]:not([fill="none"]),
${root} [data-testid="sidebar"] nav a svg path[fill]:not([fill="none"]) {
  fill: currentColor !important;
}

${root} #sidebar-v2 nav a svg path[stroke]:not([stroke="none"]),
${root} [data-testid="sidebar"] nav a svg path[stroke]:not([stroke="none"]) {
  stroke: currentColor !important;
}

${root} #sidebar-v2 nav a:hover svg,
${root} #sidebar-v2 nav a:hover i,
${root} [data-testid="sidebar"] nav a:hover svg {
  color: var(--ag-sidebar-active-text) !important;
  opacity: 1;
}

${scopeSelectors(root, 'navItemActive', mode, ' svg')},
${scopeSelectors(root, 'navItemActive', mode, ' i')} {
  color: ${activeTextVar} !important;
  opacity: 1;
}

${root} #sidebar-v2 nav a img,
${root} #sidebar-v2 nav a .sidebar-image-icon,
${root} [data-testid="sidebar"] nav a img {
  filter: ${imgBaseFilter} !important;
  transition: filter 150ms ease;
}

${root} #sidebar-v2 nav a:hover img,
${root} #sidebar-v2 nav a:hover .sidebar-image-icon,
${root} [data-testid="sidebar"] nav a:hover img {
  filter: ${imgHoverFilter} !important;
}

${scopeSelectors(root, 'navItemActive', mode, ' img')},
${scopeSelectors(root, 'navItemActive', mode, ' .sidebar-image-icon')} {
  filter: ${imgActiveFilter} !important;
}

${iconStyleOverrideRules}

${scopeSelectors(root, 'sidebarControls', mode)} {
  background: ${controlBg} !important;
  color: var(--ag-sidebar-text) !important;
  border: 1px solid var(--ag-sidebar-border) !important;
  border-radius: var(--ag-radius-control) !important;
  transition: background-color 150ms ease, border-color 150ms ease;
}

${scopeSelectors(root, 'sidebarControls', mode, ':hover')} {
  background: ${controlHoverBg} !important;
}

${root} #sidebar-v2 #location-switcher-sidbar-v2,
${root} #sidebar-v2 #location-switcher-sidbar-v2 div,
${root} #sidebar-v2 #location-switcher-sidbar-v2 p,
${root} #sidebar-v2 #location-switcher-sidbar-v2 span,
${root} #sidebar-v2 .hl_switcher-loc-name,
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg,
${root} #sidebar-v2 #globalSearchOpener span,
${root} #sidebar-v2 #globalSearchOpener svg,
${root} #sidebar-v2 #quickActions svg {
  color: var(--ag-sidebar-text) !important;
}

${root} #sidebar-v2 #location-switcher-sidbar-v2 svg path[stroke],
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg circle[stroke],
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg line[stroke],
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg polyline[stroke],
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg rect[stroke] {
  stroke: var(--ag-sidebar-text) !important;
}

${root} #sidebar-v2 #location-switcher-sidbar-v2 svg rect[fill="#fff"],
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg rect[fill="#ffffff"],
${root} #sidebar-v2 #location-switcher-sidbar-v2 svg rect[fill="white"] {
  fill: var(--ag-primary-soft-strong) !important;
  fill-opacity: 1 !important;
}

${root} #sidebar-v2 .divider,
${root} #sidebar-v2 [id^="sb_divider"] {
  background-color: transparent !important;
  border-color: var(--ag-sidebar-border) !important;
}

${root} #sidebar-v2 hr,
${root} #sidebar-v2 [id^="sb_divider"] hr,
${root} #sidebar-v2 [id^="sb_divider"] > div {
  border-color: var(--ag-sidebar-border) !important;
  background-color: var(--ag-sidebar-border) !important;
  max-height: 1px !important;
}

${root} #sidebar-v2 .hl_nav-header,
${root} #sidebar-v2 .hl_nav-header-without-footer {
  scrollbar-width: thin;
  scrollbar-color: var(--ag-sidebar-border) transparent;
}

${root} #sidebar-v2 .hl_nav-header::-webkit-scrollbar,
${root} #sidebar-v2 .hl_nav-header-without-footer::-webkit-scrollbar {
  width: 4px;
}

${root} #sidebar-v2 .hl_nav-header::-webkit-scrollbar-thumb,
${root} #sidebar-v2 .hl_nav-header-without-footer::-webkit-scrollbar-thumb {
  background: var(--ag-sidebar-border);
  border-radius: 99px;
}

${root} #sidebar-v2 .v2-collapse,
${root} #sidebar-v2 .v2-collapse svg {
  color: var(--ag-sidebar-muted) !important;
}`);
  }

  // 4. Top Header & Cards
  sections.push(`${scopeSelectors(root, 'topHeader', mode)} {
  background: var(--ag-surface-bg) !important;
  color: var(--ag-text-primary);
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
}${
    mode === 'production'
      ? `\n\n${root} .grid-stack-item-content:has(> .hr-card) {\n  background: transparent !important;\n  border: none !important;\n  box-shadow: none !important;\n}`
      : ''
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

  const btnTextColorVar =
    config.buttonsPrivacy.buttonStyle === 'outline' || config.buttonsPrivacy.buttonStyle === 'glass'
      ? 'var(--ag-btn-bg)'
      : 'var(--ag-btn-text)';

  sections.push(`${scopeSelectors(root, 'primaryButton', mode)} {
  ${btnRules}
  border-radius: var(--ag-radius-control) !important;
  transition: filter 150ms ease, transform 150ms ease, box-shadow 150ms ease;
}
${scopeSelectors(root, 'primaryButton', mode, ':hover')} {
  filter: brightness(1.06);
}${
    mode === 'production'
      ? `\n${root} .hr-button--primary-type .hr-button__border,\n${root} .hr-button--primary-type .hr-button__state-border,\n${root} .hr-button--primary .hr-button__border,\n${root} .hr-button--primary .hr-button__state-border {\n  border-color: transparent !important;\n}\n${root} .hr-button--primary-type .hr-button__content,\n${root} .hr-button--primary .hr-button__content {\n  color: ${btnTextColorVar} !important;\n}`
      : ''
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

    const progressiveStageRules =
      mode === 'production' && config.opportunities.progressiveStageColors
        ? [1, 2, 3, 4, 5]
            .map(
              (idx) =>
                `${root} .crm-opportunities-board > .stage-column-transition:nth-child(5n+${idx}) .crm-opportunities-stage-header,\n${root} .opportunities-scroll > div:nth-child(5n+${idx}) .stage-header {\n  border-top: 3px solid var(--ag-stage-${idx}) !important;\n}`
            )
            .join('\n')
        : '';

    sections.push(`${scopeSelectors(root, 'opportunityStageHeader', mode)} {
  ${headerStyle}
}
${scopeSelectors(root, 'opportunityCard', mode)} {
  border-radius: var(--ag-radius-card) !important;
  ${cardStyle}
}${progressiveStageRules ? `\n${progressiveStageRules}` : ''}`);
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
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  width: 100% !important;
  max-width: 100% !important;
  height: 58px !important;
  min-height: 58px !important;
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  gap: 10px !important;
  padding: 0 14px !important;
  z-index: 60 !important;
  overflow: visible !important;
  border-right: none !important;
  border-bottom: 1px solid var(--ag-sidebar-border) !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-header,
${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-header-without-footer {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 100% !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  padding: 0 !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-header > nav,
${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-header-without-footer > nav,
${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-settings > nav,
${root}[data-ag-topbar="true"] [data-testid="sidebar"] nav {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 4px !important;
  width: auto !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 nav a,
${root}[data-ag-topbar="true"] [data-testid="sidebar"] nav a {
  width: auto !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
  padding: 6px 10px !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .agency-logo-container,
${root}[data-ag-topbar="true"] #sidebar-v2 #location-switcher-sidbar-v2,
${root}[data-ag-topbar="true"] #sidebar-v2 #globalSearchOpener {
  flex-shrink: 0 !important;
  max-width: 180px !important;
  margin: 0 !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 [id^="sb_divider"] {
  display: none !important;
}

${root}[data-ag-topbar="true"] .sidebar-v2-location > .hl_wrapper,
${root}[data-ag-topbar="true"] .sidebar-v2-agency > .hl_wrapper,
${root}[data-ag-topbar="true"] .hl_wrapper {
  margin-left: 0 !important;
  width: 100% !important;
  padding-top: 58px !important;
}

${root}[data-ag-topbar="true"] .hl_header {
  left: 0 !important;
  top: 58px !important;
  width: 100% !important;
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
