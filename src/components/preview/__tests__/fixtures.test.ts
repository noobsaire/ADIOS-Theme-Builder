import { describe, expect, it } from 'vitest';
import {
  FIXTURE_HTML,
  FIXTURE_ROUTES,
  getPlaceholderImgSrc,
  mapSidebarLinkIdToRoute,
} from '../fixtures';
import ghlBaselineCss from '../ghlBaseline.css?raw';

const ALL_CLASSIC_FIXTURES = import.meta.glob<string>('../../../../fixtures/classic/*.html', {
  eager: true,
  query: '?raw',
  import: 'default',
});

describe('Classic GHL preview fixtures and baseline CSS', () => {
  it('loads all 6 Classic fixtures as non-empty raw HTML with expected shell or login roots', () => {
    expect(FIXTURE_ROUTES.map((r) => r.id)).toEqual([
      'dashboard',
      'conversations',
      'contacts',
      'opportunities',
      'calendars',
      'login',
    ]);

    for (const route of FIXTURE_ROUTES) {
      const html = FIXTURE_HTML[route.id];
      expect(html.length, `${route.id} fixture length`).toBeGreaterThan(1000);
      if (route.id === 'login') {
        expect(html, 'login section.hl_login').toContain('class="hl_login"');
        expect(html, 'login .hl_login--body').toContain('hl_login--body');
      } else {
        expect(html, `${route.id} #sidebar-v2`).toContain('id="sidebar-v2"');
        expect(html, `${route.id} hl_header`).toContain('hl_header');
      }
      // Raw fixture files on disk remain untouched with blank src=""
      expect(html, `${route.id} untouched src=""`).toContain('src=""');
    }
  });

  it('removed the redirected settings-profile.html duplicate fixture', () => {
    const filenames = Object.keys(ALL_CLASSIC_FIXTURES)
      .map((p) => p.split('/').pop())
      .sort();
    expect(filenames).toEqual([
      'calendars.html',
      'contacts.html',
      'conversations.html',
      'dashboard.html',
      'login.html',
      'opportunities.html',
    ]);
  });

  it('keeps sanitized captured SVG viewBoxes valid', () => {
    for (const [filename, html] of Object.entries(ALL_CLASSIC_FIXTURES)) {
      expect(html, `${filename} malformed redacted viewBox`).not.toContain('viewBox="555-0100"');
      for (const match of html.matchAll(/<svg\b[^>]*\bviewBox="([^"]*)"/g)) {
        expect(match[1], `${filename} SVG viewBox`).toMatch(/^\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s*$/);
      }
    }
  });

  it('builds valid inline SVG data-URI placeholders for logo, nav, and generic images', () => {
    const logoUri = getPlaceholderImgSrc('logo');
    const navUri = getPlaceholderImgSrc('nav', 'sb_dashboard');
    const fallbackNavUri = getPlaceholderImgSrc('nav', 'sb_unknown');
    const genericUri = getPlaceholderImgSrc('generic');

    for (const uri of [logoUri, navUri, fallbackNavUri, genericUri]) {
      expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
      expect(decodeURIComponent(uri)).toContain('<svg');
    }
  });

  it('maps Classic sidebar link IDs to fixture routes via GHL_MENU_ID_MAP', () => {
    expect(mapSidebarLinkIdToRoute('sb_dashboard')).toBe('dashboard');
    expect(mapSidebarLinkIdToRoute('sb_conversations')).toBe('conversations');
    expect(mapSidebarLinkIdToRoute('sb_contacts')).toBe('contacts');
    expect(mapSidebarLinkIdToRoute('sb_opportunities')).toBe('opportunities');
    expect(mapSidebarLinkIdToRoute('sb_calendars')).toBe('calendars');
    expect(mapSidebarLinkIdToRoute('sb_payments')).toBeNull();
    expect(mapSidebarLinkIdToRoute('')).toBeNull();
  });

  it('provides GHL specificity-fight baseline rules with zero --ag-* theme tokens', () => {
    expect(ghlBaselineCss).toContain('#sidebar-v2.default-bg-color');
    expect(ghlBaselineCss).toContain('.text-white');
    expect(ghlBaselineCss).toContain('.hr-card');
    expect(ghlBaselineCss).toContain('.hr-button--primary');
    expect(ghlBaselineCss).toContain('header.hl_header');
    expect(ghlBaselineCss).toContain('.pmd-app__side-dock-main-surface');
    expect(ghlBaselineCss).not.toContain('var(--ag-');
  });

});
