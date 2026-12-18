import { AGENCY_BRAND } from '../config/agencyBrand';

export type GradientType = 'linear' | 'radial' | 'aurora' | 'duotone';
export type GradientIntensity = 'subtle' | 'balanced' | 'vivid';
export type CornerRadiusPreset = 'sharp' | 'modern' | 'soft';
export type SurfaceStyle = 'flat' | 'elevated' | 'glass';
export type MotionPreset = 'none' | 'subtle' | 'smooth' | 'energetic';
export type IconStyle = 'outline' | 'brand' | 'spectrum' | 'tiles' | 'tiles3d';
export type IconSize = 'sm' | 'md' | 'lg';
export type ActiveIndicator = 'pill' | 'bar' | 'tint' | 'glow';
export type BannerLayout = 'split' | 'centered' | 'compact' | 'spotlight' | 'dock' | 'editorial';
export type BannerDesign =
  | 'brand-gradient'
  | 'aurora-mesh'
  | 'frosted-glass'
  | 'midnight-grid'
  | 'soft-tint'
  | 'waves'
  | 'horizon'
  | 'photo';
export type BannerHeight = 'compact' | 'regular' | 'tall';
export type LoginLayout =
  | 'split-brand'
  | 'glass-card'
  | 'full-gradient'
  | 'photo-split'
  | 'obsidian-dark'
  | 'pass-card'
  | 'minimal-horizon'
  | 'stacked-showcase';
export type StageHeaderStyle = 'rounded' | 'square' | 'pill' | 'top-line';
export type DealCardStyle = 'accent-edge' | 'clean-border' | 'soft-tint';
export type ButtonStyle = 'solid' | 'gradient' | 'outline' | 'glass';
export type TemplateCategory = 'classic' | 'topbar' | 'signature';

export interface FontOption {
  id: string;
  label: string;
  cssFamily: string;
  googleUrl: string;
  sample: string;
}

export const FONT_OPTIONS: readonly FontOption[] = [
  {
    id: 'inter',
    label: 'Inter',
    cssFamily: "'Inter', system-ui, -apple-system, sans-serif",
    googleUrl: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
    sample: 'Clean SaaS standard',
  },
  {
    id: 'plus-jakarta-sans',
    label: 'Plus Jakarta Sans',
    cssFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    googleUrl:
      'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
    sample: 'Modern geometric',
  },
  {
    id: 'manrope',
    label: 'Manrope',
    cssFamily: "'Manrope', system-ui, sans-serif",
    googleUrl: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&display=swap',
    sample: 'Crisp tech precision',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    cssFamily: "'DM Sans', system-ui, sans-serif",
    googleUrl: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap',
    sample: 'Friendly & balanced',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    cssFamily: "'Outfit', system-ui, sans-serif",
    googleUrl: 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap',
    sample: 'Bold display modern',
  },
  {
    id: 'sora',
    label: 'Sora',
    cssFamily: "'Sora', system-ui, sans-serif",
    googleUrl: 'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&display=swap',
    sample: 'Futuristic agency',
  },
  {
    id: 'playfair-display',
    label: 'Playfair Display',
    cssFamily: "'Playfair Display', Georgia, serif",
    googleUrl:
      'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&display=swap',
    sample: 'Editorial luxury',
  },
] as const;

export interface MenuItemConfig {
  id: string;
  defaultLabel: string;
  label: string;
  route: string;
  visible: boolean;
  badge: string;
  color: string;
}

export const DEFAULT_MENU_ITEMS: readonly MenuItemConfig[] = [
  { id: 'launchpad', defaultLabel: 'Launchpad', label: 'Launchpad', route: 'dashboard', visible: true, badge: '', color: '#6366F1' },
  { id: 'dashboard', defaultLabel: 'Dashboard', label: 'Dashboard', route: 'dashboard', visible: true, badge: '', color: '#3B82F6' },
  { id: 'conversations', defaultLabel: 'Conversations', label: 'Conversations', route: 'conversations', visible: true, badge: '4', color: '#06B6D4' },
  { id: 'calendars', defaultLabel: 'Calendars', label: 'Calendars', route: 'calendars', visible: true, badge: '', color: '#10B981' },
  { id: 'contacts', defaultLabel: 'Contacts', label: 'Contacts', route: 'contacts', visible: true, badge: '', color: '#8B5CF6' },
  { id: 'opportunities', defaultLabel: 'Opportunities', label: 'Opportunities', route: 'opportunities', visible: true, badge: '', color: '#F59E0B' },
  { id: 'payments', defaultLabel: 'Payments', label: 'Payments', route: 'dashboard', visible: true, badge: '', color: '#14B8A6' },
  { id: 'ai-agents', defaultLabel: 'AI Agents', label: 'AI Agents', route: 'dashboard', visible: true, badge: 'AI', color: '#EC4899' },
  { id: 'marketing', defaultLabel: 'Marketing', label: 'Marketing', route: 'dashboard', visible: true, badge: '', color: '#F97316' },
  { id: 'automation', defaultLabel: 'Automation', label: 'Automation', route: 'dashboard', visible: true, badge: '', color: '#0EA5E9' },
  { id: 'sites', defaultLabel: 'Sites', label: 'Sites', route: 'dashboard', visible: true, badge: '', color: '#6366F1' },
  { id: 'media-storage', defaultLabel: 'Media Storage', label: 'Media Storage', route: 'dashboard', visible: true, badge: '', color: '#64748B' },
  { id: 'reputation', defaultLabel: 'Reputation', label: 'Reputation', route: 'dashboard', visible: true, badge: '', color: '#EAB308' },
  { id: 'reporting', defaultLabel: 'Reporting', label: 'Reporting', route: 'dashboard', visible: true, badge: '', color: '#22C55E' },
  { id: 'settings', defaultLabel: 'Settings', label: 'Settings', route: 'dashboard', visible: true, badge: '', color: '#475569' },
] as const;

export interface BrandConfig {
  name: string;
  logoUrl: string;
  domain: string;
}

export interface PaletteConfig {
  primary: string;
  accent: string;
  sidebarBg: string;
  canvasBg: string;
  hoverText: string;
}

export interface GradientConfig {
  type: GradientType;
  angle: number;
  useMidpoint: boolean;
  midpoint: string;
  intensity: GradientIntensity;
}

export interface LayoutConfig {
  navMode: 'sidebar' | 'topbar';
  hoverFlyouts: boolean;
  ambientShimmer: boolean;
  cornerRadius: CornerRadiusPreset;
  surfaceStyle: SurfaceStyle;
  motionPreset: MotionPreset;
  cardHoverLift: boolean;
  routeTransitions: boolean;
  buttonMicroInteractions: boolean;
  navHoverSlide: boolean;
}

export interface MenuStyleConfig {
  iconStyle: IconStyle;
  iconSize: IconSize;
  activeIndicator: ActiveIndicator;
}

export interface WelcomeBannerConfig {
  enabled: boolean;
  layout: BannerLayout;
  design: BannerDesign;
  height: BannerHeight;
  subtitle: string;
  showClock: boolean;
  iconOnlyLinks: boolean;
  photoUrl: string;
}

export interface LoginConfig {
  enabled: boolean;
  layout: LoginLayout;
  headline: string;
  subheadline: string;
  photoUrl: string;
  hideFooter: boolean;
}

export interface OpportunitiesConfig {
  enabled: boolean;
  stageHeaderStyle: StageHeaderStyle;
  dealCardStyle: DealCardStyle;
  progressiveStageColors: boolean;
}

export interface ButtonsPrivacyConfig {
  buttonStyle: ButtonStyle;
  syncButtonWithPrimary: boolean;
  buttonColor: string;
  privacyEyeEnabled: boolean;
}

export interface ElementStylesConfig {
  cardBackground: string;
  cardBorder: string;
  formBackground: string;
  formBorder: string;
  tableHeaderBackground: string;
  tableRowHoverBackground: string;
  tableBorder: string;
  outboundBubbleBackground: string;
  outboundBubbleText: string;
}

export type TargetingMode = 'locations' | 'agency' | 'single' | 'all';

export interface TargetingConfig {
  mode: TargetingMode;
  locationId: string;
  locationIds?: string[];
  allowedHost?: string;
  subAccountLabel: string;
  applyToAgency: boolean;
  applyToLogin: boolean;
  restrictToDomain: boolean;
}

export interface CustomCssConfig {
  code: string;
  scopeToTheme: boolean;
}

export interface AgencyStyleConfig {
  brand: BrandConfig;
  palette: PaletteConfig;
  gradient: GradientConfig;
  fontId: string;
  layout: LayoutConfig;
  menuStyle: MenuStyleConfig;
  menuItems: MenuItemConfig[];
  login: LoginConfig;
  buttonsPrivacy: ButtonsPrivacyConfig;
  customCss: CustomCssConfig;
  applyToLogin: boolean;
  applyToAgency: boolean;
}

export interface ThemeConfig {
  schemaVersion: 1;
  id: string;
  name: string;
  templateId: string;
  brand: BrandConfig;
  palette: PaletteConfig;
  gradient: GradientConfig;
  fontId: string;
  layout: LayoutConfig;
  menuStyle: MenuStyleConfig;
  menuItems: MenuItemConfig[];
  welcomeBanner: WelcomeBannerConfig;
  login: LoginConfig;
  opportunities: OpportunitiesConfig;
  buttonsPrivacy: ButtonsPrivacyConfig;
  elementStyles: ElementStylesConfig;
  targeting: TargetingConfig;
  customCss: CustomCssConfig;
}

export interface SavedThemeRecord {
  id: string;
  updatedAt: string;
  config: ThemeConfig;
}

export interface ThemeTemplatePatch {
  palette: PaletteConfig;
  gradient: GradientConfig;
  fontId: string;
  layout: Partial<LayoutConfig>;
  menuStyle: MenuStyleConfig;
  welcomeBanner: Partial<WelcomeBannerConfig>;
  login: Partial<LoginConfig>;
  opportunities: Partial<OpportunitiesConfig>;
  buttonsPrivacy: Partial<ButtonsPrivacyConfig>;
}

export interface ThemeTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  patch: ThemeTemplatePatch;
}

export interface GradientPreset {
  id: string;
  name: string;
  primary: string;
  accent: string;
  midpoint: string;
  useMidpoint: boolean;
  type: GradientType;
  angle: number;
}

export function cloneMenuItems(): MenuItemConfig[] {
  return DEFAULT_MENU_ITEMS.map((item) => ({ ...item }));
}

export function slugifyThemeId(input: string, fallback = 'adios-theme'): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function extractLocationId(input: string): string {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return '';

  const locationPathMatch = trimmed.match(/\/v2\/location\/([a-zA-Z0-9_-]+)/i);
  if (locationPathMatch && locationPathMatch[1]) {
    return locationPathMatch[1];
  }

  // Reject arbitrary URLs that do not contain a /v2/location/<id> segment
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('://')) {
    return '';
  }

  // Raw ID possibly with trailing slashes or query fragments
  const candidate = trimmed.replace(/^\/+|\/+$/g, '').split(/[/?#]/)[0] ?? '';
  if (/^[a-zA-Z0-9_-]{4,64}$/.test(candidate)) {
    return candidate;
  }
  return '';
}

export function normalizeAgencyDomain(raw: string, fallback = ''): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '')
    .trim()
    .toLowerCase();
  return cleaned || fallback;
}

export function normalizeLocationIds(rawIds: unknown): string[] {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawIds) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const extracted = extractLocationId(trimmed);
    const id =
      extracted ||
      (!trimmed.includes('://') && !/[\s/?#]/.test(trimmed) ? trimmed : '');
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function createDefaultThemeConfig(): ThemeConfig {
  return {
    schemaVersion: 1,
    id: 'ad-ios-nebula',
    name: 'Nebula Aurora',
    templateId: 'nebula-aurora',
    brand: {
      name: AGENCY_BRAND.defaultAgencyName,
      logoUrl: '',
      domain: AGENCY_BRAND.defaultDomain,
    },
    palette: {
      primary: '#4F46E5',
      accent: '#06B6D4',
      sidebarBg: '#FFFFFF',
      canvasBg: '#F4F7FB',
      hoverText: '#312E81',
    },
    gradient: {
      type: 'aurora',
      angle: 135,
      useMidpoint: true,
      midpoint: '#7C3AED',
      intensity: 'balanced',
    },
    fontId: 'plus-jakarta-sans',
    layout: {
      navMode: 'sidebar',
      hoverFlyouts: true,
      ambientShimmer: true,
      cornerRadius: 'modern',
      surfaceStyle: 'elevated',
      motionPreset: 'smooth',
      cardHoverLift: true,
      routeTransitions: true,
      buttonMicroInteractions: true,
      navHoverSlide: true,
    },
    menuStyle: {
      iconStyle: 'tiles3d',
      iconSize: 'md',
      activeIndicator: 'pill',
    },
    menuItems: cloneMenuItems(),
    welcomeBanner: {
      enabled: true,
      layout: 'split',
      design: 'aurora-mesh',
      height: 'regular',
      subtitle: 'Here is what is happening across {agency} today.',
      showClock: true,
      iconOnlyLinks: false,
      photoUrl: '',
    },
    login: {
      enabled: true,
      layout: 'split-brand',
      headline: 'Welcome back to your growth command center',
      subheadline: 'Sign in to manage pipelines, conversations, and automations.',
      photoUrl: '',
      hideFooter: true,
    },
    opportunities: {
      enabled: true,
      stageHeaderStyle: 'rounded',
      dealCardStyle: 'accent-edge',
      progressiveStageColors: true,
    },
    buttonsPrivacy: {
      buttonStyle: 'gradient',
      syncButtonWithPrimary: true,
      buttonColor: '#4F46E5',
      privacyEyeEnabled: true,
    },
    elementStyles: {
      cardBackground: '#FFFFFF',
      cardBorder: '#E2E8F0',
      formBackground: '#FFFFFF',
      formBorder: '#CBD5E1',
      tableHeaderBackground: '#F9FAFB',
      tableRowHoverBackground: '#F9FAFB',
      tableBorder: '#E5E7EB',
      outboundBubbleBackground: '#4F46E5',
      outboundBubbleText: '#FFFFFF',
    },
    targeting: {
      mode: 'all',
      locationId: '',
      subAccountLabel: '',
      applyToAgency: false,
      applyToLogin: false,
      restrictToDomain: false,
    },
    customCss: {
      code: '',
      scopeToTheme: true,
    },
  };
}

export function createDefaultAgencyConfig(): AgencyStyleConfig {
  const defaults = createDefaultThemeConfig();
  return {
    brand: { ...defaults.brand },
    palette: { ...defaults.palette },
    gradient: { ...defaults.gradient },
    fontId: defaults.fontId,
    layout: { ...defaults.layout },
    menuStyle: { ...defaults.menuStyle },
    menuItems: defaults.menuItems.map((item) => ({ ...item })),
    login: { ...defaults.login, enabled: true },
    buttonsPrivacy: { ...defaults.buttonsPrivacy },
    customCss: { ...defaults.customCss },
    applyToLogin: false,
    applyToAgency: false,
  };
}

export function agencyConfigToThemeConfig(cfg: AgencyStyleConfig): ThemeConfig {
  const defaults = createDefaultThemeConfig();
  const loginEnabled = Boolean(cfg.applyToLogin && cfg.login.enabled);
  const agencyEnabled = Boolean(cfg.applyToAgency);

  return {
    schemaVersion: 1,
    id: 'agency-global',
    name: 'Agency & Login',
    templateId: 'agency-global',
    brand: { ...cfg.brand },
    palette: { ...cfg.palette },
    gradient: { ...cfg.gradient },
    fontId: cfg.fontId,
    layout: { ...cfg.layout },
    menuStyle: { ...cfg.menuStyle },
    menuItems: cfg.menuItems.map((item) => ({ ...item })),
    welcomeBanner: { ...defaults.welcomeBanner, enabled: false },
    login: { ...cfg.login, enabled: loginEnabled },
    opportunities: { ...defaults.opportunities, enabled: false },
    buttonsPrivacy: { ...cfg.buttonsPrivacy },
    elementStyles: { ...defaults.elementStyles },
    targeting: {
      mode: 'agency',
      locationId: '',
      subAccountLabel: '',
      applyToAgency: agencyEnabled,
      applyToLogin: loginEnabled,
      restrictToDomain: false,
    },
    customCss: { ...cfg.customCss },
  };
}

export function applyTemplatePreservingIdentity(
  current: ThemeConfig,
  template: ThemeTemplate
): ThemeConfig {
  const { patch } = template;
  return {
    ...current,
    templateId: template.id,
    palette: { ...patch.palette },
    gradient: { ...patch.gradient },
    fontId: patch.fontId,
    layout: {
      ...createDefaultThemeConfig().layout,
      ...patch.layout,
    },
    menuStyle: { ...patch.menuStyle },
    welcomeBanner: {
      ...current.welcomeBanner,
      ...patch.welcomeBanner,
    },
    login: {
      ...current.login,
      ...patch.login,
    },
    opportunities: {
      ...current.opportunities,
      ...patch.opportunities,
    },
    buttonsPrivacy: {
      ...current.buttonsPrivacy,
      ...patch.buttonsPrivacy,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
    ? value.toUpperCase()
    : fallback;
}

function parseSharedThemeSections(
  parsed: Record<string, unknown>,
  defaults: ThemeConfig
): Pick<
  ThemeConfig,
  | 'brand'
  | 'palette'
  | 'gradient'
  | 'fontId'
  | 'layout'
  | 'menuStyle'
  | 'menuItems'
  | 'login'
  | 'buttonsPrivacy'
  | 'elementStyles'
  | 'customCss'
> {
  const brand = isRecord(parsed.brand) ? parsed.brand : {};
  const palette = isRecord(parsed.palette) ? parsed.palette : {};
  const gradient = isRecord(parsed.gradient) ? parsed.gradient : {};
  const layout = isRecord(parsed.layout) ? parsed.layout : {};
  const menuStyle = isRecord(parsed.menuStyle) ? parsed.menuStyle : {};
  const login = isRecord(parsed.login) ? parsed.login : {};
  const buttonsPrivacy = isRecord(parsed.buttonsPrivacy) ? parsed.buttonsPrivacy : {};
  const elementStyles = isRecord(parsed.elementStyles) ? parsed.elementStyles : {};
  const customCss = isRecord(parsed.customCss) ? parsed.customCss : {};

  let menuItems = defaults.menuItems;
  if (Array.isArray(parsed.menuItems) && parsed.menuItems.length > 0) {
    const sanitized = parsed.menuItems
      .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === 'string')
      .map((item) => {
        const fallback =
          DEFAULT_MENU_ITEMS.find((d) => d.id === item.id) ?? DEFAULT_MENU_ITEMS[0];
        return {
          id: String(item.id),
          defaultLabel: typeof item.defaultLabel === 'string' ? item.defaultLabel : fallback.defaultLabel,
          label: typeof item.label === 'string' ? item.label : fallback.label,
          route: typeof item.route === 'string' ? item.route : fallback.route,
          visible: typeof item.visible === 'boolean' ? item.visible : true,
          badge: typeof item.badge === 'string' ? item.badge.slice(0, 12) : '',
          color: typeof item.color === 'string' ? item.color : fallback.color,
        };
      });
    if (sanitized.length > 0) {
      menuItems = sanitized;
    }
  }

  return {
    brand: {
      name: typeof brand.name === 'string' ? brand.name : defaults.brand.name,
      logoUrl: typeof brand.logoUrl === 'string' ? brand.logoUrl : defaults.brand.logoUrl,
      domain: typeof brand.domain === 'string' ? brand.domain : defaults.brand.domain,
    },
    palette: {
      primary: typeof palette.primary === 'string' ? palette.primary : defaults.palette.primary,
      accent: typeof palette.accent === 'string' ? palette.accent : defaults.palette.accent,
      sidebarBg: typeof palette.sidebarBg === 'string' ? palette.sidebarBg : defaults.palette.sidebarBg,
      canvasBg: typeof palette.canvasBg === 'string' ? palette.canvasBg : defaults.palette.canvasBg,
      hoverText: typeof palette.hoverText === 'string' ? palette.hoverText : defaults.palette.hoverText,
    },
    gradient: {
      type:
        gradient.type === 'linear' ||
        gradient.type === 'radial' ||
        gradient.type === 'aurora' ||
        gradient.type === 'duotone'
          ? gradient.type
          : defaults.gradient.type,
      angle:
        typeof gradient.angle === 'number' && Number.isFinite(gradient.angle)
          ? Math.max(0, Math.min(360, gradient.angle))
          : defaults.gradient.angle,
      useMidpoint:
        typeof gradient.useMidpoint === 'boolean'
          ? gradient.useMidpoint
          : defaults.gradient.useMidpoint,
      midpoint: typeof gradient.midpoint === 'string' ? gradient.midpoint : defaults.gradient.midpoint,
      intensity:
        gradient.intensity === 'subtle' ||
        gradient.intensity === 'balanced' ||
        gradient.intensity === 'vivid'
          ? gradient.intensity
          : defaults.gradient.intensity,
    },
    fontId:
      typeof parsed.fontId === 'string' && FONT_OPTIONS.some((f) => f.id === parsed.fontId)
        ? parsed.fontId
        : defaults.fontId,
    layout: {
      navMode: layout.navMode === 'topbar' ? 'topbar' : 'sidebar',
      hoverFlyouts:
        typeof layout.hoverFlyouts === 'boolean' ? layout.hoverFlyouts : defaults.layout.hoverFlyouts,
      ambientShimmer:
        typeof layout.ambientShimmer === 'boolean'
          ? layout.ambientShimmer
          : defaults.layout.ambientShimmer,
      cornerRadius:
        layout.cornerRadius === 'sharp' ||
        layout.cornerRadius === 'modern' ||
        layout.cornerRadius === 'soft'
          ? layout.cornerRadius
          : defaults.layout.cornerRadius,
      surfaceStyle:
        layout.surfaceStyle === 'flat' ||
        layout.surfaceStyle === 'elevated' ||
        layout.surfaceStyle === 'glass'
          ? layout.surfaceStyle
          : defaults.layout.surfaceStyle,
      motionPreset:
        layout.motionPreset === 'none' ||
        layout.motionPreset === 'subtle' ||
        layout.motionPreset === 'smooth' ||
        layout.motionPreset === 'energetic'
          ? layout.motionPreset
          : defaults.layout.motionPreset,
      cardHoverLift:
        typeof layout.cardHoverLift === 'boolean'
          ? layout.cardHoverLift
          : defaults.layout.cardHoverLift,
      routeTransitions:
        typeof layout.routeTransitions === 'boolean'
          ? layout.routeTransitions
          : defaults.layout.routeTransitions,
      buttonMicroInteractions:
        typeof layout.buttonMicroInteractions === 'boolean'
          ? layout.buttonMicroInteractions
          : defaults.layout.buttonMicroInteractions,
      navHoverSlide:
        typeof layout.navHoverSlide === 'boolean'
          ? layout.navHoverSlide
          : defaults.layout.navHoverSlide,
    },
    menuStyle: {
      iconStyle:
        menuStyle.iconStyle === 'outline' ||
        menuStyle.iconStyle === 'brand' ||
        menuStyle.iconStyle === 'spectrum' ||
        menuStyle.iconStyle === 'tiles' ||
        menuStyle.iconStyle === 'tiles3d'
          ? menuStyle.iconStyle
          : defaults.menuStyle.iconStyle,
      iconSize:
        menuStyle.iconSize === 'sm' || menuStyle.iconSize === 'md' || menuStyle.iconSize === 'lg'
          ? menuStyle.iconSize
          : defaults.menuStyle.iconSize,
      activeIndicator:
        menuStyle.activeIndicator === 'pill' ||
        menuStyle.activeIndicator === 'bar' ||
        menuStyle.activeIndicator === 'tint' ||
        menuStyle.activeIndicator === 'glow'
          ? menuStyle.activeIndicator
          : defaults.menuStyle.activeIndicator,
    },
    menuItems,
    login: {
      enabled: typeof login.enabled === 'boolean' ? login.enabled : defaults.login.enabled,
      layout:
        typeof login.layout === 'string' ? (login.layout as LoginLayout) : defaults.login.layout,
      headline: typeof login.headline === 'string' ? login.headline : defaults.login.headline,
      subheadline:
        typeof login.subheadline === 'string' ? login.subheadline : defaults.login.subheadline,
      photoUrl: typeof login.photoUrl === 'string' ? login.photoUrl : defaults.login.photoUrl,
      hideFooter:
        typeof login.hideFooter === 'boolean' ? login.hideFooter : defaults.login.hideFooter,
    },
    buttonsPrivacy: {
      buttonStyle:
        buttonsPrivacy.buttonStyle === 'solid' ||
        buttonsPrivacy.buttonStyle === 'gradient' ||
        buttonsPrivacy.buttonStyle === 'outline' ||
        buttonsPrivacy.buttonStyle === 'glass'
          ? buttonsPrivacy.buttonStyle
          : defaults.buttonsPrivacy.buttonStyle,
      syncButtonWithPrimary:
        typeof buttonsPrivacy.syncButtonWithPrimary === 'boolean'
          ? buttonsPrivacy.syncButtonWithPrimary
          : defaults.buttonsPrivacy.syncButtonWithPrimary,
      buttonColor:
        typeof buttonsPrivacy.buttonColor === 'string'
          ? buttonsPrivacy.buttonColor
          : defaults.buttonsPrivacy.buttonColor,
      privacyEyeEnabled:
        typeof buttonsPrivacy.privacyEyeEnabled === 'boolean'
          ? buttonsPrivacy.privacyEyeEnabled
          : defaults.buttonsPrivacy.privacyEyeEnabled,
    },
    elementStyles: {
      cardBackground: parseHex(elementStyles.cardBackground, defaults.elementStyles.cardBackground),
      cardBorder: parseHex(elementStyles.cardBorder, defaults.elementStyles.cardBorder),
      formBackground: parseHex(elementStyles.formBackground, defaults.elementStyles.formBackground),
      formBorder: parseHex(elementStyles.formBorder, defaults.elementStyles.formBorder),
      tableHeaderBackground: parseHex(
        elementStyles.tableHeaderBackground,
        defaults.elementStyles.tableHeaderBackground
      ),
      tableRowHoverBackground: parseHex(
        elementStyles.tableRowHoverBackground,
        defaults.elementStyles.tableRowHoverBackground
      ),
      tableBorder: parseHex(elementStyles.tableBorder, defaults.elementStyles.tableBorder),
      outboundBubbleBackground: parseHex(
        elementStyles.outboundBubbleBackground,
        defaults.elementStyles.outboundBubbleBackground
      ),
      outboundBubbleText: parseHex(
        elementStyles.outboundBubbleText,
        defaults.elementStyles.outboundBubbleText
      ),
    },
    customCss: {
      code: typeof customCss.code === 'string' ? customCss.code : '',
      scopeToTheme:
        typeof customCss.scopeToTheme === 'boolean' ? customCss.scopeToTheme : true,
    },
  };
}

export function parseAgencyConfigJson(raw: string): AgencyStyleConfig {
  const fallback = createDefaultAgencyConfig();
  if (typeof raw !== 'string') return fallback;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }

  if (!isRecord(parsed)) {
    return fallback;
  }

  const defaults = createDefaultThemeConfig();
  const shared = parseSharedThemeSections(parsed, defaults);

  return {
    ...shared,
    applyToLogin:
      typeof parsed.applyToLogin === 'boolean' ? parsed.applyToLogin : fallback.applyToLogin,
    applyToAgency:
      typeof parsed.applyToAgency === 'boolean' ? parsed.applyToAgency : fallback.applyToAgency,
  };
}

export function parseThemeConfigJson(
  raw: string
): { ok: true; config: ThemeConfig } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Theme JSON must be an object.' };
  }

  const defaults = createDefaultThemeConfig();
  const shared = parseSharedThemeSections(parsed, defaults);

  const welcomeBanner = isRecord(parsed.welcomeBanner) ? parsed.welcomeBanner : {};
  const opportunities = isRecord(parsed.opportunities) ? parsed.opportunities : {};
  const targeting = isRecord(parsed.targeting) ? parsed.targeting : {};

  const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : defaults.name;
  const id =
    typeof parsed.id === 'string' && parsed.id.trim()
      ? slugifyThemeId(parsed.id)
      : slugifyThemeId(name, defaults.id);

  const mode: TargetingMode =
    targeting.mode === 'single' ||
    targeting.mode === 'locations' ||
    targeting.mode === 'agency' ||
    targeting.mode === 'all'
      ? targeting.mode
      : 'all';
  const parsedLocationIds = Array.isArray(targeting.locationIds)
    ? normalizeLocationIds(targeting.locationIds)
    : undefined;
  const parsedAllowedHost =
    typeof targeting.allowedHost === 'string' && targeting.allowedHost.trim()
      ? normalizeAgencyDomain(targeting.allowedHost)
      : undefined;

  const config: ThemeConfig = {
    schemaVersion: 1,
    id,
    name,
    templateId: typeof parsed.templateId === 'string' ? parsed.templateId : defaults.templateId,
    ...shared,
    welcomeBanner: {
      enabled:
        typeof welcomeBanner.enabled === 'boolean'
          ? welcomeBanner.enabled
          : defaults.welcomeBanner.enabled,
      layout:
        typeof welcomeBanner.layout === 'string'
          ? (welcomeBanner.layout as BannerLayout)
          : defaults.welcomeBanner.layout,
      design:
        typeof welcomeBanner.design === 'string'
          ? (welcomeBanner.design as BannerDesign)
          : defaults.welcomeBanner.design,
      height:
        welcomeBanner.height === 'compact' ||
        welcomeBanner.height === 'regular' ||
        welcomeBanner.height === 'tall'
          ? welcomeBanner.height
          : defaults.welcomeBanner.height,
      subtitle:
        typeof welcomeBanner.subtitle === 'string'
          ? welcomeBanner.subtitle
          : defaults.welcomeBanner.subtitle,
      showClock:
        typeof welcomeBanner.showClock === 'boolean'
          ? welcomeBanner.showClock
          : defaults.welcomeBanner.showClock,
      iconOnlyLinks:
        typeof welcomeBanner.iconOnlyLinks === 'boolean'
          ? welcomeBanner.iconOnlyLinks
          : defaults.welcomeBanner.iconOnlyLinks,
      photoUrl:
        typeof welcomeBanner.photoUrl === 'string'
          ? welcomeBanner.photoUrl
          : defaults.welcomeBanner.photoUrl,
    },
    opportunities: {
      enabled:
        typeof opportunities.enabled === 'boolean'
          ? opportunities.enabled
          : defaults.opportunities.enabled,
      stageHeaderStyle:
        opportunities.stageHeaderStyle === 'rounded' ||
        opportunities.stageHeaderStyle === 'square' ||
        opportunities.stageHeaderStyle === 'pill' ||
        opportunities.stageHeaderStyle === 'top-line'
          ? opportunities.stageHeaderStyle
          : defaults.opportunities.stageHeaderStyle,
      dealCardStyle:
        opportunities.dealCardStyle === 'accent-edge' ||
        opportunities.dealCardStyle === 'clean-border' ||
        opportunities.dealCardStyle === 'soft-tint'
          ? opportunities.dealCardStyle
          : defaults.opportunities.dealCardStyle,
      progressiveStageColors:
        typeof opportunities.progressiveStageColors === 'boolean'
          ? opportunities.progressiveStageColors
          : defaults.opportunities.progressiveStageColors,
    },
    targeting: {
      mode,
      locationId:
        typeof targeting.locationId === 'string' ? extractLocationId(targeting.locationId) : '',
      ...(parsedLocationIds ? { locationIds: parsedLocationIds } : {}),
      ...(parsedAllowedHost ? { allowedHost: parsedAllowedHost } : {}),
      subAccountLabel:
        typeof targeting.subAccountLabel === 'string' ? targeting.subAccountLabel : '',
      applyToAgency:
        typeof targeting.applyToAgency === 'boolean'
          ? targeting.applyToAgency
          : defaults.targeting.applyToAgency,
      applyToLogin:
        typeof targeting.applyToLogin === 'boolean'
          ? targeting.applyToLogin
          : defaults.targeting.applyToLogin,
      restrictToDomain:
        typeof targeting.restrictToDomain === 'boolean'
          ? targeting.restrictToDomain
          : defaults.targeting.restrictToDomain,
    },
  };

  return { ok: true, config };
}
