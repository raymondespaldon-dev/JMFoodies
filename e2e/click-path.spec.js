import { test, expect } from '@playwright/test';

// Regression checks for click-path audit findings CLICK-PATH-001 and -004.
// Both are unauthenticated, read-only UI checks: no bookings, no DB writes.

test('shell skip link resolves to the main landmark', async ({ page }) => {
  await page.goto('/booking.html');
  await expect(page.locator('.skip-link[href="#shellmain"]')).toHaveCount(1);
  await expect(page.locator('main.shellmain#shellmain')).toHaveCount(1);
});

test('date picker hides the day grid in month mode', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('[data-cf-date-trigger]').click();
  const grid = page.locator('.uc-dp-panel .uc-dp-grid');
  await expect(grid).toBeVisible();

  await page.locator('.uc-dp-panel [data-drill="months"]').click();
  await expect(grid).toHaveAttribute('hidden', '');
  expect(await grid.evaluate(el => getComputedStyle(el).display)).toBe('none');
});
