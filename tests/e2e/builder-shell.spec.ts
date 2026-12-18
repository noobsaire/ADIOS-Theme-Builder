import { expect, test } from '@playwright/test';

test.describe('Builder editing workspace', () => {
  test('keeps the settings rail and preview within the desktop viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const rail = page.getByRole('complementary', { name: 'Theme customization controls' });
    const preview = page.getByRole('main');
    await expect(rail.getByRole('heading', { name: 'Theme settings' })).toBeVisible();
    await expect(preview.getByTitle('AD-IOS Live GoHighLevel Preview')).toBeVisible();

    const dimensions = await page.evaluate(() => {
      const railElement = document.querySelector<HTMLElement>(
        '[aria-label="Theme customization controls"]'
      )!;
      const previewElement = document.querySelector<HTMLElement>('main')!;
      return {
        pageHeight: document.documentElement.scrollHeight,
        viewportHeight: innerHeight,
        railCanScroll: railElement.scrollHeight > railElement.clientHeight,
        previewFits: previewElement.getBoundingClientRect().bottom <= innerHeight,
      };
    });

    expect(dimensions.pageHeight).toBe(dimensions.viewportHeight);
    expect(dimensions.railCanScroll).toBe(true);
    expect(dimensions.previewFits).toBe(true);
  });

  test('keeps preview controls usable without page level horizontal overflow on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const preview = page.getByRole('main');
    await expect(preview.getByRole('button', { name: 'Dashboard', exact: true })).toBeVisible();
    await preview.getByRole('button', { name: 'Contacts', exact: true }).click();
    await preview.getByRole('button', { name: 'Mobile view' }).click();

    const dimensions = await page.evaluate(() => ({
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      previewWidth: document.querySelector('main iframe')?.getBoundingClientRect().width,
    }));

    expect(dimensions.pageWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
    expect(dimensions.previewWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  });
});
