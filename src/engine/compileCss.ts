import { computeThemeTokens, hexToRgba, normalizeHex, type ThemeTokens } from './colorEngine';
import { GHL_MENU_ID_MAP, scopeSelectors } from './ghlSelectors';
import { FONT_OPTIONS, slugifyThemeId, type ThemeConfig } from './schema';

export interface CompileCssOptions {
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

function buildSingleThemeCssSections(
  config: ThemeConfig,
  tokens: ThemeTokens
): string[] {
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
  const cardBackground = normalizeHex(config.elementStyles.cardBackground, tokens.surfaceBg);
  const cardBorder = normalizeHex(config.elementStyles.cardBorder, tokens.surfaceBorder);
  const formBackground = normalizeHex(config.elementStyles.formBackground, tokens.controlBg);
  const formBorder = normalizeHex(config.elementStyles.formBorder, tokens.controlBorder);
  const outboundBubbleBackground = normalizeHex(
    config.elementStyles.outboundBubbleBackground,
    tokens.primary
  );
  const outboundBubbleText = normalizeHex(
    config.elementStyles.outboundBubbleText,
    tokens.onPrimary
  );
  const tableHeaderBackground = normalizeHex(config.elementStyles.tableHeaderBackground, '#F9FAFB');
  const tableRowHoverBackground = normalizeHex(config.elementStyles.tableRowHoverBackground, '#F9FAFB');
  const tableBorder = normalizeHex(config.elementStyles.tableBorder, '#E5E7EB');
  const surfaceBgValue =
    config.layout.surfaceStyle === 'glass' ? hexToRgba(cardBackground, 0.82) : cardBackground;

  const iconPx =
    config.menuStyle.iconSize === 'sm'
      ? '16px'
      : config.menuStyle.iconSize === 'lg'
        ? '22px'
        : '18px';

  const motionTiming =
    config.layout.motionPreset === 'none'
      ? { fast: '0ms', base: '0ms', ease: 'linear' }
      : config.layout.motionPreset === 'subtle'
        ? { fast: '120ms', base: '180ms', ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' }
        : config.layout.motionPreset === 'energetic'
          ? { fast: '180ms', base: '280ms', ease: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          : { fast: '160ms', base: '240ms', ease: 'cubic-bezier(0.22, 1, 0.36, 1)' };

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
  --ag-control-bg: ${tokens.controlBg};
  --ag-control-hover: ${tokens.controlHoverBg};
  --ag-control-border: ${tokens.controlBorder};
  --ag-focus-ring: ${tokens.focusRing};
  --ag-motion-fast: ${motionTiming.fast};
  --ag-motion-base: ${motionTiming.base};
  --ag-motion-ease: ${motionTiming.ease};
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
${scopeSelectors(root, 'dashboardMain')} {
  font-family: var(--ag-font-family);
  background-color: var(--ag-canvas-bg) !important;
  color: var(--ag-text-primary);
}`);

  // 3. Sidebar & Navigation
  const activeTextVar =
    config.menuStyle.activeIndicator === 'glow'
      ? 'var(--ag-on-primary)'
      : 'var(--ag-sidebar-active-text)';

  sections.push(`${scopeSelectors(root, 'sidebar')} {
  background: var(--ag-sidebar-bg) !important;
  color: var(--ag-sidebar-text) !important;
  border-color: var(--ag-sidebar-border) !important;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
}

${scopeSelectors(root, 'navItem')} {
  color: var(--ag-sidebar-text) !important;
  opacity: 1 !important;
  border-radius: var(--ag-radius-control) !important;
  transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease, transform 150ms ease;
}

${scopeSelectors(root, 'navItemText')} {
  color: var(--ag-sidebar-text) !important;
  opacity: 1 !important;
}

${scopeSelectors(root, 'navItem', ':hover')} {
  background: var(--ag-sidebar-hover) !important;
  color: var(--ag-sidebar-active-text) !important;
}

${scopeSelectors(root, 'navItem', ':hover .nav-title')},
${scopeSelectors(root, 'navItem', ':hover span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])')} {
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

  sections.push(`${scopeSelectors(root, 'navItemActive')} {
  ${activeIndicatorRules}
}

${scopeSelectors(root, 'navItemActive', ' .nav-title')},
${scopeSelectors(root, 'navItemActive', ' span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])')} {
  color: ${activeTextVar} !important;
  opacity: 1 !important;
}`);

  // 3b. Sidebar Icons & Switcher/Search Controls
  {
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
              .map((id) => `${root} #sidebar-v2 a#${id}:has(> img)::before`)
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

${root} #sidebar-v2 nav a span:has(> i) {
  /* Overrides Tailwind h-5/w-5 on custom-link icon wrapper so <i> gets matching tile */
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: calc(var(--ag-icon-size) + 8px) !important;
  height: calc(var(--ag-icon-size) + 8px) !important;
  flex: 0 0 calc(var(--ag-icon-size) + 8px) !important;
  border-radius: 7px !important;
  box-sizing: border-box !important;
  ${defaultTileBgRule}
  transition: transform 150ms ease, box-shadow 150ms ease !important;
}

${root} #sidebar-v2 nav a:has(> img) > img,
${root} #sidebar-v2 nav a:has(> img):hover > img,
${scopeSelectors(root, 'navItemActive', ' img')} {
  filter: brightness(0) invert(1) !important;
  background: transparent !important;
  box-shadow: none !important;
}

${root} #sidebar-v2 nav a i,
${root} #sidebar-v2 nav a:hover i,
${scopeSelectors(root, 'navItemActive', ' i')} {
  color: #FFFFFF !important;
  opacity: 1 !important;
}

${perItemTileRules}

${root} .v2-collapse #sidebar-v2 nav a img {
  margin-right: 0 !important;
}`
      : config.menuStyle.iconStyle === 'brand'
        ? `${root} #sidebar-v2 nav a i {
  color: var(--ag-primary) !important;
  opacity: 1;
}`
        : config.menuStyle.iconStyle === 'spectrum'
          ? config.menuItems
              .flatMap((item) => {
                const ids = GHL_MENU_ID_MAP[item.id] ?? [];
                if (ids.length === 0) return [];
                const selectors = ids
                  .map((id) => `${root} #sidebar-v2 a#${id} i`)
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

    sections.push(`${root} #sidebar-v2 nav a img {
  width: var(--ag-icon-size);
  height: var(--ag-icon-size);
  flex-shrink: 0;
}

${root} #sidebar-v2 nav a i {
  color: var(--ag-sidebar-text) !important;
  opacity: 0.88;
}

${root} #sidebar-v2 nav a:hover i {
  color: var(--ag-sidebar-active-text) !important;
  opacity: 1;
}

${scopeSelectors(root, 'navItemActive', ' i')} {
  color: ${activeTextVar} !important;
  opacity: 1;
}

${root} #sidebar-v2 nav a img {
  filter: ${imgBaseFilter} !important;
  transition: filter 150ms ease;
}

${root} #sidebar-v2 nav a:hover img {
  filter: ${imgHoverFilter} !important;
}

${scopeSelectors(root, 'navItemActive', ' img')} {
  filter: ${imgActiveFilter} !important;
}

${iconStyleOverrideRules}

${scopeSelectors(root, 'sidebarControls')} {
  background: ${controlBg} !important;
  color: var(--ag-sidebar-text) !important;
  border: 1px solid var(--ag-sidebar-border) !important;
  border-radius: var(--ag-radius-control) !important;
  transition: background-color 150ms ease, border-color 150ms ease;
}

${scopeSelectors(root, 'sidebarControls', ':hover')} {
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

${root} #sidebar-v2 .hl_nav-header {
  scrollbar-width: thin;
  scrollbar-color: var(--ag-sidebar-border) transparent;
}

${root} #sidebar-v2 .hl_nav-header::-webkit-scrollbar {
  width: 4px;
}

${root} #sidebar-v2 .hl_nav-header::-webkit-scrollbar-thumb {
  background: var(--ag-sidebar-border);
  border-radius: 99px;
}

${root} #sidebar-v2 .v2-collapse,
${root} #sidebar-v2 .v2-collapse svg {
  color: var(--ag-sidebar-muted) !important;
}`);
  }

  // 4. Top Header & Cards
  sections.push(`${scopeSelectors(root, 'topHeader')} {
  background: var(--ag-surface-bg) !important;
  color: var(--ag-text-primary);
  border-bottom: 1px solid var(--ag-surface-border) !important;
  backdrop-filter: var(--ag-surface-backdrop);
}

${scopeSelectors(root, 'cardSurface')} {
  background: ${surfaceBgValue} !important;
  border: 1px solid ${cardBorder} !important;
  border-radius: var(--ag-radius-card) !important;
  box-shadow: var(--ag-surface-shadow) !important;
  backdrop-filter: var(--ag-surface-backdrop);
  transition: box-shadow 180ms ease, border-color 180ms ease, transform 180ms ease;
}

${root} .grid-stack-item-content:has(> .hr-card) {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
}`);

  sections.push(`${scopeSelectors(root, 'contactsTable')} {
  border-color: ${tableBorder} !important;
}
${scopeSelectors(root, 'contactsTableHeader')} {
  background-color: ${tableHeaderBackground} !important;
  border-color: ${tableBorder} !important;
}
${scopeSelectors(root, 'contactsTableRow')} {
  border-color: ${tableBorder} !important;
}
${scopeSelectors(root, 'contactsTableRow', ':hover')} {
  background-color: ${tableRowHoverBackground} !important;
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

  sections.push(`${scopeSelectors(root, 'primaryButton')} {
  ${btnRules}
  border-radius: var(--ag-radius-control) !important;
  transition: filter 150ms ease, transform 150ms ease, box-shadow 150ms ease;
}
${scopeSelectors(root, 'primaryButton', ':hover')} {
  filter: brightness(1.06);
}
${root} .hr-button--primary-type .hr-button__border,
${root} .hr-button--primary-type .hr-button__state-border,
${root} .hr-button--primary .hr-button__border,
${root} .hr-button--primary .hr-button__state-border {
  border-color: transparent !important;
}
${root} .hr-button--primary-type .hr-button__content,
${root} .hr-button--primary .hr-button__content {
  color: ${btnTextColorVar} !important;
}`);

  // 6. Conversations Outbound Bubble
  sections.push(`${scopeSelectors(root, 'conversationsOutbound')} {
  background: ${outboundBubbleBackground} !important;
  color: ${outboundBubbleText} !important;
  border-radius: var(--ag-radius-card) !important;
}`);

  // 6b. Shared HighRise / NaiveUI Controls & Dark-Canvas Auto-Adapt
  sections.push(`${scopeSelectors(root, 'highriseProvider')} {
  --n-border-focus: 1px solid var(--ag-primary);
  --n-border-hover: 1px solid var(--ag-primary);
  --n-box-shadow-focus: 0 0 0 3px var(--ag-focus-ring);
  --n-ripple-color: var(--ag-primary);
  --n-border-radius: var(--ag-radius-control);
}

${scopeSelectors(root, 'secondaryButton')} {
  background: var(--ag-control-bg) !important;
  color: var(--ag-text-primary) !important;
  border-color: var(--ag-control-border) !important;
  border-radius: var(--ag-radius-control) !important;
  transition: background-color var(--ag-motion-fast) var(--ag-motion-ease), border-color var(--ag-motion-fast) var(--ag-motion-ease), transform var(--ag-motion-fast) var(--ag-motion-ease), box-shadow var(--ag-motion-fast) var(--ag-motion-ease);
}
${scopeSelectors(root, 'secondaryButton', ':hover')} {
  background: var(--ag-control-hover) !important;
  border-color: var(--ag-primary) !important;
}
${root} .hr-button--default-type .hr-button__content,
${root} .hr-button--secondary .hr-button__content {
  color: var(--ag-text-primary) !important;
}
${root} .hr-button--default-type .hr-button__border,
${root} .hr-button--secondary .hr-button__border {
  border-color: var(--ag-control-border) !important;
}

${scopeSelectors(root, 'inputField')},
${scopeSelectors(root, 'selectControl')} {
  background-color: ${formBackground} !important;
  border-color: ${formBorder} !important;
  color: var(--ag-text-primary) !important;
  border-radius: var(--ag-radius-control) !important;
  transition: border-color var(--ag-motion-fast) var(--ag-motion-ease), box-shadow var(--ag-motion-fast) var(--ag-motion-ease), background-color var(--ag-motion-fast) var(--ag-motion-ease);
}
${root} .hr-input__border,
${root} .hr-base-selection__border {
  border-color: ${formBorder} !important;
}
${scopeSelectors(root, 'inputField', ':focus-within')},
${scopeSelectors(root, 'selectControl', ':hover')},
${scopeSelectors(root, 'selectControl', ':focus-within')} {
  border-color: var(--ag-primary) !important;
  box-shadow: 0 0 0 3px var(--ag-focus-ring) !important;
}
${root} .hr-base-selection-label,
${root} .hr-base-selection-input,
${root} .hr-input__input-el {
  color: var(--ag-text-primary) !important;
  background: transparent !important;
}

${scopeSelectors(root, 'checkboxControl')} .hr-checkbox-box {
  border-color: var(--ag-control-border) !important;
}
${scopeSelectors(root, 'checkboxControl')}.hr-checkbox--checked .hr-checkbox-box {
  background-color: var(--ag-primary) !important;
  border-color: var(--ag-primary) !important;
}

${scopeSelectors(root, 'cardHeader')},
${root} .hr-card .hr-text {
  color: var(--ag-text-primary);
}

${scopeSelectors(root, 'badgeTag')} {
  border-radius: 999px;
}
${root} .hr-badge--dot {
  background-color: var(--ag-primary) !important;
}

${scopeSelectors(root, 'dropdownSurface')} {
  border-radius: var(--ag-radius-control);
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
        ? `background: var(--ag-surface-bg) !important;\n  border-top: 3px solid var(--ag-primary) !important;\n  border-radius: 0 !important;`
        : `background: var(--ag-primary-soft) !important;\n  border: 1px solid ${hexToRgba(tokens.primary, 0.22)} !important;\n  border-radius: ${headerRadius} !important;`;

    const cardStyle =
      config.opportunities.dealCardStyle === 'accent-edge'
        ? `border-left: 3.5px solid var(--ag-primary) !important;`
        : config.opportunities.dealCardStyle === 'soft-tint'
          ? `background: ${hexToRgba(tokens.primary, 0.04)} !important;\n  border: 1px solid ${hexToRgba(tokens.primary, 0.16)} !important;`
          : `border: 1px solid var(--ag-surface-border) !important;`;

    const progressiveStageRules = config.opportunities.progressiveStageColors
      ? [1, 2, 3, 4, 5]
          .map(
            (idx) =>
              `${root} .crm-opportunities-board > .stage-column-transition:nth-child(5n+${idx}) .crm-opportunities-stage-header,\n${root} .opportunities-scroll > div:nth-child(5n+${idx}) .stage-header {\n  border-top: 3px solid var(--ag-stage-${idx}) !important;\n}`
          )
          .join('\n')
      : '';

    sections.push(`${scopeSelectors(root, 'opportunityStageHeader')} {
  ${headerStyle}
}
${scopeSelectors(root, 'opportunityCard')} {
  border-radius: var(--ag-radius-card) !important;
  ${cardStyle}
}${progressiveStageRules ? `\n${progressiveStageRules}` : ''}`);
  }

  // 8. Login Page
  if (config.login.enabled) {
    sections.push(`${scopeSelectors(root, 'loginRoot')} {
  background: var(--ag-login-gradient) !important;
}
${scopeSelectors(root, 'loginCard')} {
  border-radius: var(--ag-radius-card) !important;
  box-shadow: 0 24px 54px -18px rgba(15, 23, 42, 0.35) !important;
}
${
  config.login.hideFooter
    ? `${scopeSelectors(root, 'loginFooter')} { display: none !important; }`
    : ''
}`);
  }

  // 9. Privacy Eye PII Blur
  if (config.buttonsPrivacy.privacyEyeEnabled) {
    sections.push(`${scopeSelectors(`${root}[data-ag-privacy="on"]`, 'piiTargets')} {
  filter: blur(6px) !important;
  user-select: none !important;
  transition: filter 180ms ease;
}`);
  }

  // 10. Motion & Transition Effects (Motion-safe)
  if (config.layout.motionPreset !== 'none') {
    const motionBlocks: string[] = [];

    if (config.layout.cardHoverLift) {
      motionBlocks.push(`${scopeSelectors(root, 'cardSurface')},
  ${scopeSelectors(root, 'opportunityCard')} {
    transition: transform var(--ag-motion-base) var(--ag-motion-ease), box-shadow var(--ag-motion-base) var(--ag-motion-ease), border-color var(--ag-motion-base) var(--ag-motion-ease);
  }
  ${scopeSelectors(root, 'cardSurface', ':hover')},
  ${scopeSelectors(root, 'opportunityCard', ':hover')} {
    transform: translateY(-2px);
    border-color: var(--ag-primary-soft-strong) !important;
    box-shadow: 0 12px 28px -10px var(--ag-focus-ring), var(--ag-surface-shadow) !important;
  }`);
    }

    if (config.layout.buttonMicroInteractions) {
      motionBlocks.push(`${scopeSelectors(root, 'primaryButton', ':hover')},
  ${scopeSelectors(root, 'secondaryButton', ':hover')} {
    transform: translateY(-1px);
  }
  ${scopeSelectors(root, 'primaryButton', ':active')},
  ${scopeSelectors(root, 'secondaryButton', ':active')} {
    transform: scale(0.98);
  }`);
    }

    if (config.layout.navHoverSlide) {
      motionBlocks.push(`${scopeSelectors(root, 'navItem', ':hover')} {
    transform: translateX(3px);
  }`);
    }

    if (config.layout.routeTransitions) {
      motionBlocks.push(`${scopeSelectors(root, 'dashboardMain')},
  ${scopeSelectors(root, 'cardSurface')} {
    animation: adiosFadeSlideIn var(--ag-motion-base) var(--ag-motion-ease) both;
  }`);
    }

    if (motionBlocks.length > 0) {
      const keyframes = config.layout.routeTransitions
        ? `@keyframes adiosFadeSlideIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}\n`
        : '';
      sections.push(`${keyframes}@media (prefers-reduced-motion: no-preference) {
  ${motionBlocks.join('\n  ')}
}`);
    }
  }

  // 10b. Ambient Shimmer (Motion-safe)
  if (config.layout.ambientShimmer) {
    sections.push(`@keyframes adiosShimmer {
  0% { background-position: -180% 0; }
  100% { background-position: 180% 0; }
}
@media (prefers-reduced-motion: no-preference) {
  ${scopeSelectors(root, 'primaryButton')},
  ${scopeSelectors(root, 'navItemActive')} {
    position: relative;
    overflow: hidden;
  }
  ${scopeSelectors(root, 'primaryButton', '::after')} {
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

  // 11. Top-Bar Mode
  if (config.layout.navMode === 'topbar') {
    sections.push(`${root}[data-ag-topbar="true"] #sidebar-v2 {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  height: 58px !important;
  min-height: 58px !important;
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  gap: 8px !important;
  padding: 0 12px !important;
  z-index: 60 !important;
  overflow: visible !important;
  border-right: none !important;
  border-bottom: 1px solid var(--ag-sidebar-border) !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .hl_collapse-button,
${root}[data-ag-topbar="true"] #sidebar-v2 button[aria-label="Collapse sidebar"],
${root}[data-ag-topbar="true"] #sidebar-v2 .modal:not(.show) {
  display: none !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 > .relative.flex.flex-col,
${root}[data-ag-topbar="true"] #sidebar-v2 .lead-connector {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  width: 100% !important;
  max-width: 100% !important;
  height: 58px !important;
  min-height: 58px !important;
  padding: 0 !important;
  gap: 8px !important;
  overflow: visible !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .agency-logo-container {
  flex-shrink: 0 !important;
  width: auto !important;
  max-width: 132px !important;
  padding: 0 !important;
  margin: 0 !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .agency-logo {
  height: 28px !important;
  max-height: 28px !important;
  width: auto !important;
  max-width: 120px !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 #location-switcher-sidbar-v2 {
  flex-shrink: 0 !important;
  width: auto !important;
  max-width: 168px !important;
  margin: 0 !important;
  padding: 4px 8px !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .lead-connector > .mb-4 {
  margin: 0 !important;
  padding: 0 !important;
  height: auto !important;
  align-items: center !important;
  gap: 4px !important;
  flex-shrink: 0 !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 #globalSearchOpener {
  flex-shrink: 0 !important;
  width: auto !important;
  max-width: 130px !important;
  height: 32px !important;
  margin: 0 !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-header {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  flex: 1 1 0% !important;
  min-width: 0 !important;
  height: 100% !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  scrollbar-width: none !important;
  padding: 0 4px !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-settings {
  position: static !important;
  bottom: auto !important;
  width: auto !important;
  height: 100% !important;
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  flex-shrink: 0 !important;
  padding: 0 0 0 8px !important;
  border-top: none !important;
  border-left: 1px solid var(--ag-sidebar-border) !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-header > nav,
${root}[data-ag-topbar="true"] #sidebar-v2 .hl_nav-settings > nav {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 4px !important;
  width: auto !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 nav a {
  width: auto !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
  padding: 6px 10px !important;
}

${root}[data-ag-topbar="true"] #sidebar-v2 .divider,
${root}[data-ag-topbar="true"] #sidebar-v2 [id^="sb_divider"] {
  display: none !important;
}

${root}[data-ag-topbar="true"] .sidebar-v2-location > section.w-full,
${root}[data-ag-topbar="true"] .sidebar-v2-location > .hl_wrapper,
${root}[data-ag-topbar="true"] .hl_wrapper {
  margin-left: 0 !important;
  width: 100% !important;
  padding-top: 58px !important;
}

${root}[data-ag-topbar="true"] .hl_header {
  left: 0 !important;
  right: 0 !important;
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

  return sections.filter(Boolean);
}

export function compileThemeCss(
  config: ThemeConfig,
  tokens: ThemeTokens,
  options?: CompileCssOptions
): string {
  const font = getFont(config.fontId);
  const header = `/* ==========================================================================
 * AD-IOS Theme Builder — Custom CSS
 * Theme: ${config.name} | Scope: ${
    config.targeting.mode === 'single'
      ? `Single Sub-Account (${config.targeting.locationId || 'UNSET'})`
      : 'All Sub-Accounts'
  }
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom CSS
 * ========================================================================== */`;

  const fontImport = `@import url('${font.googleUrl}');`;
  const body = buildSingleThemeCssSections(config, tokens).join('\n\n');

  const combined = [header, fontImport, buildGradientSpacePreamble(), body]
    .filter(Boolean)
    .join('\n\n');

  return options?.compact ? compactCss(combined) : combined;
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

  const themeSections = uniqueThemes.map((theme) => {
    const tokens = computeThemeTokens(theme);
    return buildSingleThemeCssSections(theme, tokens);
  });

  // An explicitly global custom rule participates in the original per-theme
  // cascade order. Keep the old output order for that uncommon opt-out so
  // moving shared rules cannot change which theme's custom CSS wins.
  const hasGlobalCustomCss = uniqueThemes.some(
    (theme) => theme.customCss.code.trim() && !theme.customCss.scopeToTheme
  );
  const groupedSections = new Map<string, { section: string; roots: string[] }>();
  const roots = uniqueThemes.map(
    (theme) => `html[data-ag-theme="${slugifyThemeId(theme.id || theme.name, 'adios-theme')}"]`
  );

  if (!hasGlobalCustomCss) {
    themeSections.forEach((sections, themeIndex) => {
      sections.forEach((section, sectionIndex) => {
        // Keep the first (token) block and last (custom CSS) block scoped to
        // each theme. Group only generated structural/feature CSS.
        const isCustomCss =
          sectionIndex === sections.length - 1 && Boolean(uniqueThemes[themeIndex].customCss.code.trim());
        if (sectionIndex === 0 || isCustomCss) {
          return;
        }
        const normalized = roots.reduce(
          (value, root) => value.replaceAll(root, 'html[data-ag-theme="__AG_THEME__"]'),
          section
        );
        const groupKey = `${sectionIndex}:${normalized}`;
        const group = groupedSections.get(groupKey) ?? { section: normalized, roots: [] };
        if (!group.roots.includes(roots[themeIndex])) group.roots.push(roots[themeIndex]);
        groupedSections.set(groupKey, group);
      });
    });
  }

  const emittedGroups = new Set<string>();
  const blocks: string[] = [];
  themeSections.forEach((sections, themeIndex) => {
    sections.forEach((section, sectionIndex) => {
      const isCustomCss =
        sectionIndex === sections.length - 1 && Boolean(uniqueThemes[themeIndex].customCss.code.trim());
      if (hasGlobalCustomCss || sectionIndex === 0 || isCustomCss) {
        blocks.push(section);
        return;
      }
      const normalized = roots.reduce(
        (value, root) => value.replaceAll(root, 'html[data-ag-theme="__AG_THEME__"]'),
        section
      );
      const groupKey = `${sectionIndex}:${normalized}`;
      const group = groupedSections.get(groupKey);
      if (!group || group.roots.length < 2) {
        blocks.push(section);
        return;
      }
      if (emittedGroups.has(groupKey)) return;
      emittedGroups.add(groupKey);
      const combinedRoot = `:is(${group.roots.join(', ')})`;
      blocks.push(group.section.replaceAll('html[data-ag-theme="__AG_THEME__"]', combinedRoot));
    });
  });

  const combined = [header, fontImports, buildGradientSpacePreamble(), ...blocks]
    .filter(Boolean)
    .join('\n\n');

  return options?.compact ? compactCss(combined) : combined;
}
