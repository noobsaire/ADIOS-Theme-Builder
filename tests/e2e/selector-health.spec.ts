import { expect, test } from '@playwright/test';

test.describe('Selector Health panel', () => {
  test('imports GHL diagnostic JSON and reports matched and unmatched groups', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Selector Health' }).click();

    const input = page.getByLabel('Diagnostic JSON');
    await input.fill(JSON.stringify([
      { part: 'sidebar', matchedCount: 1, matchedSelector: '#sidebar-v2' },
      { part: 'opportunityCard', matchedCount: 0, matchedSelector: '(none)' },
    ]));
    await page.getByRole('button', { name: 'Import report' }).click();

    await expect(page.getByRole('status')).toContainText('2 selector groups');
    await expect(page.getByRole('row', { name: /sidebar 1 #sidebar-v2/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /opportunityCard 0 \(none\)/ })).toBeVisible();
  });

  test('shows a clear error for malformed input', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Selector Health' }).click();
    await page.getByLabel('Diagnostic JSON').fill('not json');
    await page.getByRole('button', { name: 'Import report' }).click();

    await expect(page.getByRole('alert')).toContainText('not valid JSON');
  });
});
