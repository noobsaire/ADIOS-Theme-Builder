import { expect, test, type Frame, type Page } from '@playwright/test';

async function getPreviewFrame(page: Page): Promise<Frame> {
  const iframeEl = page.locator('iframe[title="AD-IOS Live GoHighLevel Preview"]');
  await expect(iframeEl).toBeVisible();
  const handle = await iframeEl.elementHandle();
  const frame = await handle?.contentFrame();
  if (!frame) throw new Error('Preview iframe contentFrame not available');
  await frame.waitForSelector('html[data-ag-theme]');
  await frame.waitForSelector('#sidebar-v2');
  return frame;
}

test.describe('Compiled runtime behaviors inside preview iframe', () => {
  test('Welcome Banner mounts on Dashboard, unmounts on other routes, and quick-links navigate via AppUtils', async ({
    page,
  }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const banner = frame.locator('#adios-welcome-banner');
    await expect(banner).toBeVisible();

    // Clicking Contacts quick-link inside the banner navigates via AppUtils.RouteHelper.navigate
    await banner.locator('a[data-ag-banner-link]', { hasText: 'Contacts' }).click();
    await expect(banner).toHaveCount(0);

    // Switching back to Dashboard re-mounts the banner
    const toolbar = page.locator('[data-tour-section="preview-toolbar"]');
    await toolbar.getByRole('button', { name: 'Dashboard', exact: true }).click();
    await expect(frame.locator('#adios-welcome-banner')).toBeVisible();
  });

  test('PatchManager patches menu items and restores original GHL inline order and labels on revert/unregister', async ({
    page,
  }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const result = await frame.evaluate(() => {
      const ctrl = (window as unknown as {
        __ADIOS_THEME_CONTROLLER__: {
          register: (list: unknown[], opts?: { replace?: boolean; sourceId?: string }) => void;
        };
      }).__ADIOS_THEME_CONTROLLER__;

      // 1. Unregister all themes to verify restoration to original GHL fixture values
      ctrl.register([], { replace: true });
      const conv = document.getElementById('sb_conversations')!;
      const convTitle = conv.querySelector('.nav-title')!;
      const cal = document.getElementById('sb_calendars')!;
      const baseline = {
        themeAttr: document.documentElement.getAttribute('data-ag-theme'),
        convOrder: conv.style.order,
        convText: (convTitle.textContent || '').trim(),
        calDisplay: cal.style.display,
        injectedCount: document.querySelectorAll('[data-custom-injected="true"]').length,
      };

      // 2. Register a theme that renames Conversations, hides Calendars, and sets order=0
      const makeTheme = (overrides: { convLabel: string; calVisible: boolean }) => ({
        key: 'e2e-patch',
        name: 'E2E Patch',
        brand: { name: 'AD-IOS', logoUrl: '', domain: '' },
        targeting: {
          mode: 'all',
          locationId: '',
          applyToAgency: true,
          applyToLogin: false,
          restrictToDomain: false,
        },
        layout: { navMode: 'sidebar', hoverFlyouts: true },
        welcomeBanner: {
          enabled: false,
          layout: 'split',
          design: 'aurora-mesh',
          height: 'standard',
          subtitle: '',
          showClock: false,
          iconOnlyLinks: false,
          photoUrl: '',
        },
        login: { enabled: false, layout: 'split', headline: '', subheadline: '', hideFooter: false },
        privacyEyeEnabled: true,
        menuItems: [
          {
            id: 'conversations',
            defaultLabel: 'Conversations',
            label: overrides.convLabel,
            visible: true,
            badge: '',
            order: 0,
          },
          {
            id: 'calendars',
            defaultLabel: 'Calendars',
            label: 'Calendars',
            visible: overrides.calVisible,
            badge: '',
            order: 1,
          },
        ],
      });

      ctrl.register([makeTheme({ convLabel: 'Team Inbox', calVisible: false })], { replace: true });
      const patched = {
        convOrder: conv.style.order,
        convText: (convTitle.textContent || '').trim(),
        calDisplay: cal.style.display,
      };

      // 3. Revert label to defaultLabel and unhide calendars
      ctrl.register([makeTheme({ convLabel: 'Conversations', calVisible: true })], { replace: true });
      const reverted = {
        convText: (convTitle.textContent || '').trim(),
        calDisplay: cal.style.display,
      };

      // 4. Unregister all -> restores original GHL inline order '2'
      ctrl.register([], { replace: true });
      const restored = {
        themeAttr: document.documentElement.getAttribute('data-ag-theme'),
        convOrder: conv.style.order,
        convText: (convTitle.textContent || '').trim(),
        injectedCount: document.querySelectorAll('[data-custom-injected="true"]').length,
      };

      return { baseline, patched, reverted, restored };
    });

    expect(result.baseline.themeAttr).toBeNull();
    expect(result.baseline.convOrder).toBe('2');
    expect(result.baseline.convText.length).toBeGreaterThan(0);
    expect(result.baseline.injectedCount).toBe(0);

    expect(result.patched.convOrder).toBe('0');
    expect(result.patched.convText).toBe('Team Inbox');
    expect(result.patched.calDisplay).toBe('none');

    expect(result.reverted.convText).toBe(result.baseline.convText);
    expect(result.reverted.calDisplay).toBe('');

    expect(result.restored.themeAttr).toBeNull();
    expect(result.restored.convOrder).toBe('2');
    expect(result.restored.convText).toBe(result.baseline.convText);
    expect(result.restored.injectedCount).toBe(0);
  });

  test('Hover Flyouts open on hover, dismiss on Escape, tear down on disable, and re-enable cleanly', async ({
    page,
  }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);

    // Hover #sb_conversations -> #adios-hover-flyout becomes visible with Unread Inbox
    await frame.locator('#sb_conversations').hover();
    const flyout = frame.locator('#adios-hover-flyout');
    await expect(flyout).toBeVisible();
    await expect(flyout).toContainText('Unread Inbox');

    // Escape dismisses the flyout
    await frame.locator('#sb_conversations').press('Escape');
    await expect(flyout).toBeHidden();

    // Disable hoverFlyouts via controller -> popup removed, hover does not reopen
    await frame.evaluate(() => {
      const ctrl = (window as unknown as {
        __ADIOS_THEME_CONTROLLER__: {
          register: (list: unknown[], opts?: { replace?: boolean }) => void;
        };
      }).__ADIOS_THEME_CONTROLLER__;
      ctrl.register(
        [
          {
            key: 'flyout-off',
            name: 'Flyout Off',
            brand: { name: 'AD-IOS', logoUrl: '', domain: '' },
            targeting: { mode: 'all', locationId: '', applyToAgency: true, applyToLogin: false, restrictToDomain: false },
            layout: { navMode: 'sidebar', hoverFlyouts: false },
            welcomeBanner: { enabled: false, layout: 'split', design: 'aurora-mesh', height: 'standard', subtitle: '', showClock: false, iconOnlyLinks: false, photoUrl: '' },
            login: { enabled: false, layout: 'split', headline: '', subheadline: '', hideFooter: false },
            privacyEyeEnabled: true,
            menuItems: [],
          },
        ],
        { replace: true }
      );
    });
    await expect(flyout).toHaveCount(0);
    await frame.locator('#sb_conversations').hover();
    await expect(flyout).toHaveCount(0);

    // Re-enable hoverFlyouts -> hovering opens new live popup (no stale closure)
    await frame.evaluate(() => {
      const ctrl = (window as unknown as {
        __ADIOS_THEME_CONTROLLER__: {
          register: (list: unknown[], opts?: { replace?: boolean }) => void;
        };
      }).__ADIOS_THEME_CONTROLLER__;
      ctrl.register(
        [
          {
            key: 'flyout-on',
            name: 'Flyout On',
            brand: { name: 'AD-IOS', logoUrl: '', domain: '' },
            targeting: { mode: 'all', locationId: '', applyToAgency: true, applyToLogin: false, restrictToDomain: false },
            layout: { navMode: 'sidebar', hoverFlyouts: true },
            welcomeBanner: { enabled: false, layout: 'split', design: 'aurora-mesh', height: 'standard', subtitle: '', showClock: false, iconOnlyLinks: false, photoUrl: '' },
            login: { enabled: false, layout: 'split', headline: '', subheadline: '', hideFooter: false },
            privacyEyeEnabled: true,
            menuItems: [],
          },
        ],
        { replace: true }
      );
    });
    // Move pointer away first so Chromium fires a fresh mouseover when re-hovering
    await page.mouse.move(5, 5);
    await frame.locator('#sb_conversations').hover();
    await expect(flyout).toBeVisible();
    await expect(flyout).toContainText('Unread Inbox');
  });

  test('Privacy Eye mounts in header controls and blurs PII when toggled', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const eye = frame.locator('.hl_header--controls #adios-privacy-eye');
    await expect(eye).toBeVisible();

    await eye.click();
    const state = await frame.evaluate(() => {
      const locName = document.querySelector('#location-switcher-sidbar-v2 .hl_switcher-loc-name');
      return {
        attr: document.documentElement.getAttribute('data-ag-privacy'),
        filter: locName ? getComputedStyle(locName).filter : null,
      };
    });

    expect(state.attr).toBe('on');
    expect(state.filter).toContain('blur(');
  });

  test('Controller lifecycle supports sourceId coexistence and clean destroy() teardown', async ({
    page,
  }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const result = await frame.evaluate(() => {
      const win = window as unknown as {
        __ADIOS_THEME_CONTROLLER__?: {
          register: (list: unknown[], opts?: { replace?: boolean; sourceId?: string }) => void;
          destroy: () => void;
        };
      };
      const ctrl = win.__ADIOS_THEME_CONTROLLER__!;

      const makeBase = (key: string, mode: 'all' | 'single', locationId: string) => ({
        key,
        name: key,
        brand: { name: 'AD-IOS', logoUrl: '', domain: '' },
        targeting: { mode, locationId, applyToAgency: true, applyToLogin: false, restrictToDomain: false },
        layout: { navMode: 'sidebar', hoverFlyouts: true },
        welcomeBanner: { enabled: false, layout: 'split', design: 'aurora-mesh', height: 'standard', subtitle: '', showClock: false, iconOnlyLinks: false, photoUrl: '' },
        login: { enabled: false, layout: 'split', headline: '', subheadline: '', hideFooter: false },
        privacyEyeEnabled: true,
        menuItems: [],
      });

      ctrl.register([makeBase('src-base', 'all', '')], { replace: true, sourceId: 's1' });
      ctrl.register([makeBase('src-override', 'single', 'LOC_PREVIEW')], { sourceId: 's2' });
      const withBoth = document.documentElement.getAttribute('data-ag-theme');

      // Replacing s2 with empty falls back to s1
      ctrl.register([], { sourceId: 's2' });
      const afterClearingS2 = document.documentElement.getAttribute('data-ag-theme');

      // destroy() cleans up everything
      ctrl.destroy();
      const conv = document.getElementById('sb_conversations')!;
      return {
        withBoth,
        afterClearingS2,
        controllerAfterDestroy: Boolean(win.__ADIOS_THEME_CONTROLLER__),
        themeAttrAfterDestroy: document.documentElement.getAttribute('data-ag-theme'),
        locationAttrAfterDestroy: document.documentElement.getAttribute('data-ghl-location-id'),
        injectedAfterDestroy: document.querySelectorAll('[data-custom-injected="true"]').length,
        convOrderAfterDestroy: conv.style.order,
      };
    });

    expect(result.withBoth).toBe('src-override');
    expect(result.afterClearingS2).toBe('src-base');
    expect(result.controllerAfterDestroy).toBe(false);
    expect(result.themeAttrAfterDestroy).toBeNull();
    expect(result.locationAttrAfterDestroy).toBeNull();
    expect(result.injectedAfterDestroy).toBe(0);
    expect(result.convOrderAfterDestroy).toBe('2');
  });
});
