import { describe, expect, it } from 'vitest';
import { AGENCY_BRAND } from '../../config/agencyBrand';
import {
  agencyConfigToThemeConfig,
  applyTemplatePreservingIdentity,
  createDefaultAgencyConfig,
  createDefaultThemeConfig,
  DEFAULT_MENU_ITEMS,
  extractLocationId,
  FONT_OPTIONS,
  parseAgencyConfigJson,
  parseThemeConfigJson,
  slugifyThemeId,
} from '../schema';
import { TEMPLATES, GRADIENT_PRESETS, getTemplateById } from '../templates';

describe('schema helpers', () => {
  it('extractLocationId handles raw IDs, full GHL URLs, white-label URLs, and invalid inputs', () => {
    expect(extractLocationId('ve9EPM428h8vShlRW1KT')).toBe('ve9EPM428h8vShlRW1KT');
    expect(
      extractLocationId(
        'https://app.gohighlevel.com/v2/location/ve9EPM428h8vShlRW1KT/dashboard?tab=1#top'
      )
    ).toBe('ve9EPM428h8vShlRW1KT');
    expect(
      extractLocationId('https://portal.ad-ios.io/v2/location/Loc_9988AAbb/opportunities/list/')
    ).toBe('Loc_9988AAbb');
    expect(extractLocationId('   ve9EPM428h8vShlRW1KT/  ')).toBe('ve9EPM428h8vShlRW1KT');
    expect(extractLocationId('')).toBe('');
    expect(extractLocationId('https://app.gohighlevel.com/agency_dashboard')).toBe('');
  });

  it('slugifyThemeId produces safe lowercase keys', () => {
    expect(slugifyThemeId('Obsidian Aurora — Client #1')).toBe('obsidian-aurora-client-1');
    expect(slugifyThemeId('   ', 'fallback')).toBe('fallback');
  });

  it('parseThemeConfigJson rejects malformed or non-object JSON and merges missing v1 fields', () => {
    expect(parseThemeConfigJson('{bad json').ok).toBe(false);
    expect(parseThemeConfigJson('[]').ok).toBe(false);
    expect(parseThemeConfigJson('"hello"').ok).toBe(false);

    const partial = JSON.stringify({
      schemaVersion: 1,
      name: 'Client Dental',
      brand: { name: 'Rivera Dental' },
      palette: { primary: '#0EA5E9' },
    });
    const parsed = parseThemeConfigJson(partial);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.config.name).toBe('Client Dental');
      expect(parsed.config.brand.name).toBe('Rivera Dental');
      expect(parsed.config.palette.primary).toBe('#0EA5E9');
      expect(parsed.config.palette.sidebarBg).toBeTruthy();
      expect(parsed.config.menuItems.length).toBe(DEFAULT_MENU_ITEMS.length);
      expect(parsed.config.customCss.scopeToTheme).toBe(true);
      expect(parsed.config.layout.motionPreset).toBe('smooth');
      expect(parsed.config.layout.cardHoverLift).toBe(true);
      expect(parsed.config.layout.routeTransitions).toBe(true);
      expect(parsed.config.layout.buttonMicroInteractions).toBe(true);
      expect(parsed.config.layout.navHoverSlide).toBe(true);
      expect(parsed.config.elementStyles.outboundBubbleBackground).toBe('#4F46E5');
    }
  });

  it('sanitizes element-specific colors from imported theme JSON', () => {
    const parsed = parseThemeConfigJson(JSON.stringify({
      elementStyles: {
        cardBackground: '#abcxyz',
        formBorder: 'red; color: black',
        outboundBubbleText: '#123456',
      },
    }));

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.config.elementStyles.cardBackground).toBe('#FFFFFF');
      expect(parsed.config.elementStyles.formBorder).toBe('#CBD5E1');
      expect(parsed.config.elementStyles.outboundBubbleText).toBe('#123456');
    }
  });

  it('applyTemplatePreservingIdentity keeps brand, targeting, id, and customCss intact', () => {
    const base = createDefaultThemeConfig();
    base.id = 'custom-client-1';
    base.brand.name = 'Apex Roofing';
    base.brand.logoUrl = 'https://apex.example/logo.svg';
    base.brand.domain = 'crm.apexroofing.com';
    base.targeting.mode = 'single';
    base.targeting.locationId = 'LOC12345';
    base.customCss.code = '.my-note { opacity: 0.9; }';

    const template = getTemplateById('obsidian-neon')!;
    expect(template).toBeDefined();

    const applied = applyTemplatePreservingIdentity(base, template);
    expect(applied.id).toBe('custom-client-1');
    expect(applied.templateId).toBe('obsidian-neon');
    expect(applied.brand).toEqual(base.brand);
    expect(applied.targeting).toEqual(base.targeting);
    expect(applied.customCss).toEqual(base.customCss);
    expect(applied.palette.primary).toBe(template.patch.palette.primary);
    expect(applied.palette.sidebarBg).toBe(template.patch.palette.sidebarBg);
  });
});

describe('templates and constants', () => {
  it('provides 18 original templates (6 classic, 4 topbar, 8 signature) with valid hex colors', () => {
    expect(TEMPLATES.length).toBe(18);
    expect(TEMPLATES.filter((t) => t.category === 'classic').length).toBe(6);
    expect(TEMPLATES.filter((t) => t.category === 'topbar').length).toBe(4);
    expect(TEMPLATES.filter((t) => t.category === 'signature').length).toBe(8);

    const ids = new Set(TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(18);

    const hexRe = /^#[0-9a-fA-F]{6}$/;
    for (const tpl of TEMPLATES) {
      expect(tpl.patch.palette.primary).toMatch(hexRe);
      expect(tpl.patch.palette.accent).toMatch(hexRe);
      expect(tpl.patch.palette.sidebarBg).toMatch(hexRe);
      expect(tpl.patch.palette.canvasBg).toMatch(hexRe);
      expect(tpl.patch.palette.hoverText).toMatch(hexRe);
    }
  });

  it('provides 8 gradient presets, 7 Google fonts, and 15 default menu items', () => {
    expect(GRADIENT_PRESETS.length).toBe(8);
    expect(FONT_OPTIONS.length).toBe(7);
    expect(DEFAULT_MENU_ITEMS.length).toBe(15);
  });

  it('defaults theme targeting applyToAgency/applyToLogin to false and brand domain to app.ad-ios.com', () => {
    expect(AGENCY_BRAND.defaultDomain).toBe('app.ad-ios.com');
    expect(AGENCY_BRAND.defaultAgencySlug).toBe('ad-ios');

    const defaults = createDefaultThemeConfig();
    expect(defaults.targeting.applyToAgency).toBe(false);
    expect(defaults.targeting.applyToLogin).toBe(false);
    expect(defaults.brand.domain).toBe('app.ad-ios.com');
  });

  it('creates, parses, and converts AgencyStyleConfig safely', () => {
    const agency = createDefaultAgencyConfig();
    expect(agency.applyToLogin).toBe(false);
    expect(agency.applyToAgency).toBe(false);
    expect(agency.login.enabled).toBe(true);
    expect(agency.brand.domain).toBe('app.ad-ios.com');
    expect(agency.menuItems.length).toBe(DEFAULT_MENU_ITEMS.length);

    // Falls back safely on malformed or non-object JSON
    expect(parseAgencyConfigJson('{bad json')).toEqual(createDefaultAgencyConfig());
    expect(parseAgencyConfigJson('[]')).toEqual(createDefaultAgencyConfig());
    expect(parseAgencyConfigJson('"hello"')).toEqual(createDefaultAgencyConfig());

    // Round-trips cleanly with partial + full fields
    agency.brand.name = 'Apex Digital';
    agency.brand.domain = 'crm.apexdigital.com';
    agency.palette.primary = '#0EA5E9';
    agency.applyToLogin = true;
    agency.applyToAgency = true;
    agency.login.headline = 'Welcome to Apex';

    const roundTripped = parseAgencyConfigJson(JSON.stringify(agency));
    expect(roundTripped.brand.name).toBe('Apex Digital');
    expect(roundTripped.brand.domain).toBe('crm.apexdigital.com');
    expect(roundTripped.palette.primary).toBe('#0EA5E9');
    expect(roundTripped.applyToLogin).toBe(true);
    expect(roundTripped.applyToAgency).toBe(true);
    expect(roundTripped.login.headline).toBe('Welcome to Apex');

    // Maps to synthetic ThemeConfig with id 'agency-global'
    const syntheticEnabled = agencyConfigToThemeConfig(roundTripped);
    expect(syntheticEnabled.id).toBe('agency-global');
    expect(syntheticEnabled.targeting.mode).toBe('agency');
    expect(syntheticEnabled.targeting.applyToLogin).toBe(true);
    expect(syntheticEnabled.targeting.applyToAgency).toBe(true);
    expect(syntheticEnabled.login.enabled).toBe(true);

    // When login.enabled is false, targeting.applyToLogin and login.enabled become false even if applyToLogin is true
    const loginDisabled = {
      ...roundTripped,
      applyToLogin: true,
      applyToAgency: false,
      login: { ...roundTripped.login, enabled: false },
    };
    const syntheticDisabled = agencyConfigToThemeConfig(loginDisabled);
    expect(syntheticDisabled.id).toBe('agency-global');
    expect(syntheticDisabled.targeting.applyToLogin).toBe(false);
    expect(syntheticDisabled.targeting.applyToAgency).toBe(false);
    expect(syntheticDisabled.login.enabled).toBe(false);
  });
});
