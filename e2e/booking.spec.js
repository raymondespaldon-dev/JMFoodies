import { test, expect } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD;

test.describe('booking path', () => {
  test.skip(!email || !password, 'E2E_TEST_EMAIL / E2E_TEST_PASSWORD not set');

  test('customer can submit a booking and receive a reference', async ({ page }) => {
    // --- sign in ---
    await page.goto('/login.html');
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('#authform button[type="submit"], #authform .btn');
    await page.waitForURL(/\/(index|packages|booking|admin\/dashboard)/, { timeout: 15_000 });
    if (page.url().includes('admin/dashboard')) {
      test.skip(true, 'E2E account is an admin; booking path needs a customer account');
    }

    // --- booking page ---
    await page.goto('/booking.html');
    // select the first available package
    const pkg = page.locator('input[name="package"]').first();
    await expect(pkg).toBeVisible({ timeout: 15_000 });
    await pkg.check();
    await page.waitForTimeout(500); // let loadPackage finish

    // guest count (Basic package minimum is 30)
    await page.fill('#bookingform [name="guest_count"]', '40');

    // event date: 10 days out (satisfies 3-day notice)
    const d = new Date();
    d.setDate(d.getDate() + 10);
    const iso = d.toISOString().slice(0, 10);
    await page.fill('#bookingform [name="event_date"]', iso);

    await page.fill('#bookingform [name="event_time"]', '10:00');
    await page.fill('#bookingform [name="full_name"]', 'E2E Test Customer');
    await page.fill('#bookingform [name="email"]', email);
    await page.fill('#bookingform [name="phone"]', '+63 917 000 0000');
    await page.fill('#bookingform [name="event_name"]', 'E2E Test Event');
    await page.fill('#bookingform [name="event_type"]', 'Birthday');
    await page.fill('#bookingform [name="venue"]', 'E2E Test Venue');

    await page.click('#bookingform button[type="submit"]');

    // should redirect to track-booking with a JM- reference
    await page.waitForURL(/track-booking/, { timeout: 20_000 });
    const url = page.url();
    expect(url).toMatch(/ref=JM-/);
  });
});
