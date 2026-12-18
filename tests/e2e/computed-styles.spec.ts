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

test.describe('Classic GHL fixture computed styles', () => {
  test('clicking a preview card opens its matching editor section', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);
    await page.getByRole('button', { name: /Inspector/ }).click();

    const card = frame.locator('.hr-card').first();
    await card.click();

    await expect(page.locator('[data-tour-section="elementStyles"] > div > button')).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await expect(card.locator('[data-ag-inspect-selected="true"]')).toHaveCount(1);
  });

  test('fills captured sidebar image icons with route-specific SVG placeholders', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);
    const dashboardIcon = frame.locator('#sb_dashboard img');
    await expect(dashboardIcon).toHaveAttribute('data-ag-placeholder', 'nav');
    await expect(dashboardIcon).toHaveAttribute('src', /^data:image\/svg\+xml/);
  });

  test('outbound bubble color can be edited and is reflected in the preview', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);
    await page
      .locator('[data-tour-section="preview-toolbar"]')
      .getByRole('button', { name: 'Conversations', exact: true })
      .click();
    await page.locator('[data-tour-section="elementStyles"] > div > button').click();
    await page.getByRole('textbox', { name: 'Bubble' }).fill('#123456');
    await page.getByRole('textbox', { name: 'Bubble' }).press('Tab');

    await expect
      .poll(() => frame.locator('.chat-bubble-outbound').evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe('rgb(18, 52, 86)');
  });

  test('Contacts table header color can be edited in the preview', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);
    await page
      .locator('[data-tour-section="preview-toolbar"]')
      .getByRole('button', { name: 'Contacts', exact: true })
      .click();
    await page.locator('[data-tour-section="elementStyles"] > div > button').click();
    await page.getByRole('textbox', { name: 'Header' }).fill('#123456');
    await page.getByRole('textbox', { name: 'Header' }).press('Tab');

    await expect
      .poll(() => frame.locator('.tabulator-col').first().evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe('rgb(18, 52, 86)');
  });

  test('keeps compiled tokens and sidebar styles correct across the first five shipped themes', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.goto('/');

    const templateSection = page.locator('[data-tour-section="template"]');
    const accordion = templateSection.getByRole('button').first();
    if ((await accordion.getAttribute('aria-expanded')) !== 'true') await accordion.click();

    const samples = [
      { name: 'AD-IOS Crisp', primary: '#2563EB' },
      { name: 'Cobalt Pro', primary: '#3B82F6' },
      { name: 'Nordic Slate', primary: '#475569' },
      { name: 'Emerald Studio', primary: '#059669' },
      { name: 'Amber Craft', primary: '#D97706' },
    ];

    for (const sample of samples) {
      await templateSection.getByRole('button', { name: /Browse 18 AD-IOS Templates/ }).click();
      await page.getByRole('dialog', { name: 'AD-IOS Template Gallery' }).getByRole('button', {
        name: new RegExp(sample.name),
      }).click();

      const frame = await getPreviewFrame(page);
      await expect
        .poll(() =>
          frame.evaluate((expectedPrimary) => {
            const resolveColor = (value: string): string => {
              const probe = document.createElement('div');
              probe.style.color = value;
              document.body.appendChild(probe);
              const color = getComputedStyle(probe).color;
              probe.remove();
              return color;
            };
            const rootStyle = getComputedStyle(document.documentElement);
            const sidebar = document.querySelector('#sidebar-v2');
            return Boolean(
              sidebar &&
                getComputedStyle(sidebar).backgroundColor ===
                  resolveColor(rootStyle.getPropertyValue('--ag-sidebar-bg').trim()) &&
                resolveColor(rootStyle.getPropertyValue('--ag-primary').trim()) ===
                  resolveColor(expectedPrimary)
            );
          }, sample.primary)
        )
        .toBe(true);
      const styles = await frame.evaluate((expectedPrimary) => {
        const root = document.documentElement;
        const resolveColor = (value: string): string => {
          const probe = document.createElement('div');
          probe.style.color = value;
          document.body.appendChild(probe);
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        };
        const sidebar = document.querySelector('#sidebar-v2');
        return {
          primary: resolveColor(getComputedStyle(root).getPropertyValue('--ag-primary').trim()),
          expectedPrimary: resolveColor(expectedPrimary),
          sidebar: sidebar ? getComputedStyle(sidebar).backgroundColor : null,
          expectedSidebar: resolveColor(getComputedStyle(root).getPropertyValue('--ag-sidebar-bg').trim()),
        };
      }, sample.primary);

      expect(styles.primary, sample.name).toBe(styles.expectedPrimary);
      expect(styles.sidebar, sample.name).toBe(styles.expectedSidebar);
    }

    expect(pageErrors).toEqual([]);
  });

  test('styles a sanitized live-captured outbound Conversations bubble', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);
    await page
      .locator('[data-tour-section="preview-toolbar"]')
      .getByRole('button', { name: 'Conversations', exact: true })
      .click();

    const bubble = frame.locator('.chat-bubble-outbound');
    await expect(bubble).toHaveCount(1);
    const styles = await bubble.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        backgroundColor: computed.backgroundColor,
        borderRadius: computed.borderRadius,
      };
    });
    const expectedRadius = await frame.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ag-radius-card').trim()
    );

    expect(styles.backgroundColor).toBe('rgb(79, 70, 229)');
    expect(styles.borderRadius).toBe(expectedRadius);
  });

  test('styles a sanitized live-captured Opportunities deal card', async ({ page }) => {
    await page.goto('/');
    const frame = await getPreviewFrame(page);
    await page
      .locator('[data-tour-section="preview-toolbar"]')
      .getByRole('button', { name: 'Opportunities', exact: true })
      .click();

    const card = frame.locator('.crm-opportunities-card');
    await expect(card).toHaveCount(1);
    const styles = await card.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        borderRadius: computed.borderRadius,
        borderLeftWidth: computed.borderLeftWidth,
      };
    });
    const expectedRadius = await frame.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ag-radius-card').trim()
    );

    expect(styles.borderRadius).toBe(expectedRadius);
    expect(styles.borderLeftWidth).toBe('3px');
  });

  test('applies production CSS tokens to sidebar, nav text, canvas, and cards without leaking onto modals', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const styles = await frame.evaluate(() => {
      const resolveColor = (cssValue: string): string => {
        const probe = document.createElement('div');
        probe.style.color = cssValue;
        document.body.appendChild(probe);
        const computed = getComputedStyle(probe).color;
        probe.remove();
        return computed;
      };

      const html = document.documentElement;
      const rootStyle = getComputedStyle(html);
      const sidebar = document.querySelector('#sidebar-v2')!;
      const navTitle = document.querySelector('#sidebar-v2 nav a .nav-title')!;
      const activeLink = document.querySelector('#sidebar-v2 nav a.active')!;
      const canvas = document.querySelector('.pmd-app__side-dock-main-surface')!;
      const card = document.querySelector('.hr-card');
      const modalWrapper = document.querySelector(
        '#send-review-request-modal-container .hr-wrapper-container'
      );

      return {
        themeAttr: html.getAttribute('data-ag-theme'),
        scopeAttr: html.getAttribute('data-ag-scope'),
        locationAttr: html.getAttribute('data-ghl-location-id'),
        expectedSidebarBg: resolveColor(rootStyle.getPropertyValue('--ag-sidebar-bg').trim()),
        actualSidebarBg: getComputedStyle(sidebar).backgroundColor,
        expectedSidebarText: resolveColor(rootStyle.getPropertyValue('--ag-sidebar-text').trim()),
        actualNavTitleColor: getComputedStyle(navTitle).color,
        activeLinkBg: getComputedStyle(activeLink).backgroundColor,
        activeLinkBgImage: getComputedStyle(activeLink).backgroundImage,
        expectedCanvasBg: resolveColor(rootStyle.getPropertyValue('--ag-canvas-bg').trim()),
        actualCanvasBg: getComputedStyle(canvas).backgroundColor,
        expectedSurfaceBg: resolveColor(rootStyle.getPropertyValue('--ag-surface-bg').trim()),
        actualCardBg: card ? getComputedStyle(card).backgroundColor : null,
        expectedCardRadius: rootStyle.getPropertyValue('--ag-radius-card').trim(),
        actualCardRadius: card ? getComputedStyle(card).borderRadius : null,
        modalWrapperBg: modalWrapper ? getComputedStyle(modalWrapper).backgroundColor : null,
      };
    });

    expect(pageErrors).toEqual([]);
    expect(styles.themeAttr).toBeTruthy();
    expect(styles.scopeAttr).toBe('location');
    expect(styles.locationAttr).toBe('LOC_PREVIEW');
    expect(styles.actualSidebarBg).toBe(styles.expectedSidebarBg);
    expect(styles.actualNavTitleColor).toBe(styles.expectedSidebarText);
    expect(
      styles.activeLinkBg !== 'rgba(0, 0, 0, 0)' || styles.activeLinkBgImage !== 'none'
    ).toBe(true);
    expect(styles.actualCanvasBg).toBe(styles.expectedCanvasBg);
    expect(styles.actualCardBg).toBe(styles.expectedSurfaceBg);
    expect(styles.actualCardRadius).toBe(styles.expectedCardRadius);
    // Non-leakage: modal .hr-wrapper-container must NOT inherit the canvas background
    expect(styles.modalWrapperBg).not.toBe(styles.expectedCanvasBg);
  });

  test('renders all 5 Classic fixture routes cleanly and styles Opportunities stage headers & primary buttons', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const toolbar = page.locator('[data-tour-section="preview-toolbar"]');
    const routes = ['Conversations', 'Contacts', 'Opportunities', 'Calendars', 'Dashboard'];

    for (const label of routes) {
      await toolbar.getByRole('button', { name: label, exact: true }).click();
      await frame.waitForSelector('#sidebar-v2');

      const check = await frame.evaluate(() => {
        const html = document.documentElement;
        const sidebar = document.querySelector('#sidebar-v2');
        const primaryBtn = document.querySelector(
          '.hr-button--primary-type, .hr-button--primary, .n-button--primary-type'
        );
        const stageHeader = document.querySelector('.crm-opportunities-stage-header');
        return {
          hasTheme: Boolean(html.getAttribute('data-ag-theme')),
          hasSidebar: Boolean(sidebar),
          primaryBtnBg: primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : null,
          primaryBtnBgImg: primaryBtn ? getComputedStyle(primaryBtn).backgroundImage : null,
          stageHeaderBorderTop: stageHeader ? getComputedStyle(stageHeader).borderTopColor : null,
        };
      });

      expect(check.hasTheme, `${label} data-ag-theme`).toBe(true);
      expect(check.hasSidebar, `${label} #sidebar-v2`).toBe(true);

      if (label === 'Opportunities') {
        expect(check.stageHeaderBorderTop).toBeTruthy();
        if (check.primaryBtnBg !== null) {
          expect(
            check.primaryBtnBg !== 'rgba(0, 0, 0, 0)' || check.primaryBtnBgImg !== 'none'
          ).toBe(true);
        }
      }
    }

    expect(pageErrors).toEqual([]);
  });

  test('styles shared HighRise controls (secondary buttons, selects, inputs) and motion transitions', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    const frame = await getPreviewFrame(page);

    const dashStyles = await frame.evaluate(() => {
      const rootStyle = getComputedStyle(document.documentElement);
      const secondaryBtn = document.querySelector('.hr-button--default-type');
      const selectBox = document.querySelector('.hr-base-selection');
      const card = document.querySelector('.hr-card');
      return {
        expectedRadius: rootStyle.getPropertyValue('--ag-radius-control').trim(),
        expectedControlBg: rootStyle.getPropertyValue('--ag-control-bg').trim(),
        btnRadius: secondaryBtn ? getComputedStyle(secondaryBtn).borderRadius : null,
        btnBg: secondaryBtn ? getComputedStyle(secondaryBtn).backgroundColor : null,
        selectRadius: selectBox ? getComputedStyle(selectBox).borderRadius : null,
        cardTransitionDuration: card ? getComputedStyle(card).transitionDuration : null,
      };
    });

    expect(dashStyles.btnRadius).toBe(dashStyles.expectedRadius);
    expect(dashStyles.btnBg).toBeTruthy();
    expect(dashStyles.selectRadius).toBe(dashStyles.expectedRadius);
    expect(dashStyles.cardTransitionDuration).not.toBe('0s');

    // Opportunities route has .hr-input
    await page
      .locator('[data-tour-section="preview-toolbar"]')
      .getByRole('button', { name: 'Opportunities', exact: true })
      .click();
    await frame.waitForSelector('.hr-input', { state: 'attached' });

    const inputRadius = await frame.evaluate(() => {
      const input = document.querySelector('.hr-input');
      const expected = getComputedStyle(document.documentElement)
        .getPropertyValue('--ag-radius-control')
        .trim();
      return {
        actual: input ? getComputedStyle(input).borderRadius : null,
        expected,
      };
    });

    expect(inputRadius.actual).toBe(inputRadius.expected);
    expect(pageErrors).toEqual([]);
  });

  test('renders Top bar navigation horizontally without overlapping settings or header', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.goto('/');

    const templateSection = page.locator('[data-tour-section="template"]');
    const accordion = templateSection.getByRole('button').first();
    if ((await accordion.getAttribute('aria-expanded')) !== 'true') await accordion.click();

    await templateSection.getByRole('button', { name: /Browse 18 AD-IOS Templates/ }).click();
    await page
      .getByRole('dialog', { name: 'AD-IOS Template Gallery' })
      .getByRole('button', { name: /Executive Horizon/ })
      .click();

    const frame = await getPreviewFrame(page);
    await frame.waitForSelector('html[data-ag-topbar="true"]');

    const layout = await frame.evaluate(() => {
      const sidebar = document.querySelector('#sidebar-v2');
      const leadConnector = document.querySelector('#sidebar-v2 .lead-connector');
      const navHeader = document.querySelector('#sidebar-v2 .hl_nav-header');
      const settings = document.querySelector('#sidebar-v2 .hl_nav-settings');
      const header = document.querySelector('.hl_header');
      const dash = document.querySelector('#sb_dashboard');
      const conv = document.querySelector('#sb_conversations');
      const sbSettings = document.querySelector('#sb_settings');

      const sbRect = sidebar?.getBoundingClientRect();
      const hdrRect = header?.getBoundingClientRect();
      const navHdrRect = navHeader?.getBoundingClientRect();
      const settingsBoxRect = settings?.getBoundingClientRect();
      const dashRect = dash?.getBoundingClientRect();
      const convRect = conv?.getBoundingClientRect();
      const setRect = sbSettings?.getBoundingClientRect();

      return {
        topbarAttr: document.documentElement.getAttribute('data-ag-topbar'),
        viewportWidth: window.innerWidth,
        sidebarHeight: sbRect?.height ?? 0,
        sidebarWidth: sbRect?.width ?? 0,
        leadDirection: leadConnector ? getComputedStyle(leadConnector).flexDirection : null,
        settingsPosition: settings ? getComputedStyle(settings).position : null,
        headerTop: hdrRect?.top ?? -1,
        headerLeft: hdrRect?.left ?? -1,
        navHeaderRight: navHdrRect?.right ?? 0,
        settingsLeft: settingsBoxRect?.left ?? 0,
        dashRect: dashRect ? { left: dashRect.left, right: dashRect.right, top: dashRect.top, bottom: dashRect.bottom, width: dashRect.width, height: dashRect.height } : null,
        convRect: convRect ? { left: convRect.left, right: convRect.right, top: convRect.top, bottom: convRect.bottom, width: convRect.width, height: convRect.height } : null,
        setRect: setRect ? { left: setRect.left, right: setRect.right, top: setRect.top, bottom: setRect.bottom, width: setRect.width, height: setRect.height } : null,
      };
    });

    expect(layout.topbarAttr).toBe('true');
    expect(layout.sidebarHeight).toBe(58);
    expect(layout.sidebarWidth).toBe(layout.viewportWidth);
    expect(layout.leadDirection).toBe('row');
    expect(layout.settingsPosition).toBe('static');
    expect(layout.headerTop).toBe(58);
    expect(layout.headerLeft).toBe(0);
    expect(layout.dashRect?.width).toBeGreaterThan(20);
    expect(layout.dashRect?.bottom).toBeLessThanOrEqual(58);
    expect(layout.convRect?.width).toBeGreaterThan(20);
    expect(layout.convRect?.bottom).toBeLessThanOrEqual(58);
    expect(layout.setRect?.width).toBeGreaterThan(20);
    // Settings is pinned at the right end and does not overlap the scrollable nav container
    expect(layout.settingsLeft).toBeGreaterThanOrEqual(layout.navHeaderRight - 1);
    expect(pageErrors).toEqual([]);
  });

  test('switches to Agency & Login workspace, previews native login when OFF, and applies Global Custom Login Page styles and layouts when ON', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.goto('/');

    // 1. Switch workspace to Agency & Login
    await page
      .getByRole('radiogroup', { name: 'Workspace mode' })
      .getByRole('radio', { name: 'Agency & Login' })
      .click();

    await expect(page.locator('main')).toContainText('app.ad-ios.com/login');
    const nativeNotice = page.locator('main').getByRole('status');
    await expect(nativeNotice).toContainText(
      'Global Custom Login Page is OFF — previewing native GoHighLevel login.'
    );

    const iframeEl = page.locator('iframe[title="AD-IOS Live GoHighLevel Preview"]');
    await expect(iframeEl).toBeVisible();
    const handle = await iframeEl.elementHandle();
    const frame = await handle?.contentFrame();
    if (!frame) throw new Error('Preview iframe contentFrame not available');
    await frame.waitForSelector('section.hl_login');

    // While OFF, login preview renders native GHL without data-ag-theme
    await expect
      .poll(() =>
        frame.evaluate(() => ({
          themeAttr: document.documentElement.getAttribute('data-ag-theme'),
          bgImage: getComputedStyle(document.querySelector('section.hl_login')!).backgroundImage,
          footerDisplay: getComputedStyle(document.querySelector('.foot-note')!).display,
        }))
      )
      .toEqual({
        themeAttr: null,
        bgImage: 'none',
        footerDisplay: 'block',
      });

    // 2. Toggle Enable Global Custom Login Page ON inside [data-tour-section="agency-login"]
    const loginSection = page.locator('[data-tour-section="agency-login"]');
    const accordion = loginSection.getByRole('button').first();
    if ((await accordion.getAttribute('aria-expanded')) !== 'true') await accordion.click();

    await loginSection.getByRole('switch', { name: 'Enable Global Custom Login Page' }).click();
    await expect(nativeNotice).toHaveCount(0);

    await expect
      .poll(() =>
        frame.evaluate(() => {
          const root = document.querySelector('section.hl_login');
          const card = document.querySelector('.hl_login--body .card');
          const footer = document.querySelector('.foot-note');
          const expectedRadius = getComputedStyle(document.documentElement)
            .getPropertyValue('--ag-radius-card')
            .trim();
          return {
            themeAttr: document.documentElement.getAttribute('data-ag-theme'),
            scopeAttr: document.documentElement.getAttribute('data-ag-scope'),
            bgImage: root ? getComputedStyle(root).backgroundImage : 'none',
            cardRadius: card ? getComputedStyle(card).borderRadius : null,
            expectedRadius,
            footerDisplay: footer ? getComputedStyle(footer).display : null,
          };
        })
      )
      .toEqual({
        themeAttr: 'agency-global',
        scopeAttr: 'login',
        bgImage: expect.stringContaining('gradient'),
        cardRadius: expect.any(String),
        expectedRadius: expect.any(String),
        footerDisplay: 'none',
      });

    const loginStyles = await frame.evaluate(() => {
      const root = document.querySelector('section.hl_login')!;
      const card = document.querySelector('.hl_login--body .card');
      const expectedRadius = getComputedStyle(document.documentElement)
        .getPropertyValue('--ag-radius-card')
        .trim();
      return {
        initialBgImage: getComputedStyle(root).backgroundImage,
        cardRadius: card ? getComputedStyle(card).borderRadius : null,
        expectedRadius,
      };
    });
    expect(loginStyles.cardRadius).toBe(loginStyles.expectedRadius);

    // 3. Switch login layouts (Split Brand -> Obsidian Dark -> Glass Card) and verify preview updates
    await loginSection.getByRole('button', { name: /Obsidian Dark/ }).click();
    await expect(loginSection.getByRole('button', { name: /Obsidian Dark/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(loginSection).toContainText('obsidian-dark layout');

    await expect
      .poll(() =>
        frame.evaluate(
          () => getComputedStyle(document.querySelector('section.hl_login')!).backgroundImage
        )
      )
      .not.toBe(loginStyles.initialBgImage);

    const obsidianBgImage = await frame.evaluate(
      () => getComputedStyle(document.querySelector('section.hl_login')!).backgroundImage
    );
    expect(obsidianBgImage).toContain('rgb(9, 13, 26)');

    await loginSection.getByRole('button', { name: /Glass Card/ }).click();
    await expect(loginSection.getByRole('button', { name: /Glass Card/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(loginSection).toContainText('glass-card layout');

    await expect
      .poll(() =>
        frame.evaluate(
          () => getComputedStyle(document.querySelector('section.hl_login')!).backgroundImage
        )
      )
      .toBe(loginStyles.initialBgImage);

    // 4. Toggle Hide HighLevel Powered-By Footer off and verify footer becomes visible
    await loginSection.getByRole('switch', { name: /Hide HighLevel Powered-By Footer/ }).click();
    await expect
      .poll(() =>
        frame.evaluate(() => {
          const footer = document.querySelector('.foot-note');
          return footer ? getComputedStyle(footer).display : null;
        })
      )
      .toBe('block');

    expect(pageErrors).toEqual([]);
  });
});
