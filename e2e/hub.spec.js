import { test, expect } from '@playwright/test';

// Read-only: signs in as the customer fixture, renders the hub, and follows the
// planner to /booking. It never submits a booking.
const email = process.env.E2E_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD;

test.describe('customer hub', () => {
  test('signed-in Home stays inside the shell and prefills a booking', async ({ page }) => {
    test.skip(!email || !password, 'E2E_TEST_EMAIL / E2E_TEST_PASSWORD not set');

    await page.goto('/login.html');
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('#authform button[type="submit"]');
    await page.waitForURL(/\/(index|my-bookings|admin\/dashboard)/, { timeout: 15_000 });
    test.skip(page.url().includes('admin/dashboard'), 'E2E account is an admin; hub needs a customer');

    await page.goto('/index.html');
    await expect(page.locator('#appShell')).toBeVisible();
    await expect(page.locator('.hub')).toBeVisible();
    await expect(page.locator('.topbar-title')).toHaveText('Home');
    await expect(page.locator('.cf-nav')).toHaveCount(0);
    await expect(page.locator('.hub-actions a[href="/booking"]')).toHaveCount(1);
    await expect(page.locator('.hub-actions a[href="/track-booking"]')).toHaveCount(1);

    await expect(page.locator('#hubSummary')).not.toContainText('Loading', { timeout: 15_000 });
    await expect(page.locator('#hubBookings .sk-rows')).toHaveCount(0);
    expect(await page.locator('#hubBookings .hub-booking').count()).toBeLessThanOrEqual(2);
    await expect(page.locator('#hubBookings a[href="/my-bookings"]')).toHaveCount(0);
    await expect(page.locator('.hub a[href="/my-bookings"]')).toHaveCount(1);

    await page.locator('#hubDateTrigger').click();
    await page.locator('.uc-dp-day[tabindex="0"]').first().click();
    await page.locator('.uc-dp-confirm').click();
    const iso = await page.locator('#hubDate').inputValue();
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await page.locator('#hubPlanForm input[name="guests"]').fill('80');
    await page.locator('#hubPlanForm button[type="submit"]').click();
    await page.waitForURL(new RegExp(`/booking\\?date=${iso}&guests=80`));
    await expect(page.locator('#bookingform')).toBeVisible();
  });

  test('customer hub has no horizontal overflow at 390px', async ({ page }) => {
    test.skip(!email || !password, 'E2E_TEST_EMAIL / E2E_TEST_PASSWORD not set');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login.html');
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('#authform button[type="submit"]');
    await page.waitForURL(/\/(index|my-bookings|admin\/dashboard)/, { timeout: 15_000 });
    test.skip(page.url().includes('admin/dashboard'), 'E2E account is an admin; hub needs a customer');

    await page.goto('/index.html');
    await expect(page.locator('#hubSummary')).not.toContainText('Loading', { timeout: 15_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  });
});
