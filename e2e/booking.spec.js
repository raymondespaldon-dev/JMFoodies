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
    await page.waitForURL(/\/(index|packages|booking|my-bookings|admin\/dashboard)/, { timeout: 15_000 });
    if (page.url().includes('admin/dashboard')) {
      test.skip(true, 'E2E account is an admin; booking path needs a customer account');
    }

    // --- booking page ---
    await page.goto('/booking.html');
    // a known catalog package, so leftovers in the staging catalog can't change
    // which package (and therefore which menu rules) this run exercises
    const pkg = page
      .locator('label.pkgchoice', { hasText: 'Basic Package' })
      .locator('input[name="package"]');
    await expect(pkg).toBeVisible({ timeout: 15_000 });
    await pkg.check();
    // wait for loadPackage() to finish: the price summary replaces its skeleton
    await expect(page.locator('#summary')).toContainText('Estimated total');
    await expect(page.locator('#menuarea .foodgroup').first()).toBeVisible({ timeout: 15_000 });

    // satisfy every required category (the catalog ships no default picks)
    const groups = page.locator('#menuarea .foodgroup');
    for (let i = 0; i < (await groups.count()); i++) {
      const group = groups.nth(i);
      const rule = await group.locator('.grouphead small').innerText();
      if (!/Required/.test(rule)) continue;
      const needed = Number((rule.match(/Select\s+(\d+)/) || [])[1] || 0);
      const boxes = group.locator('input[type="checkbox"]');
      for (let k = 0; k < needed; k++) await boxes.nth(k).check();
    }

    // guest count (Basic Package minimum is 30)
    await page.fill('#bookingform [name="guest_count"]', '40');

    // event date: at least 10 days out (satisfies 3-day notice) and spread over
    // the calendar — create_booking caps bookings per date (default 2), so a
    // fixed date starts failing once earlier runs have used that day up.
    const d = new Date();
    d.setDate(d.getDate() + 10 + Math.floor(Math.random() * 300));
    const iso = d.toISOString().slice(0, 10);
    await page.fill('#bookingform [name="event_date"]', iso);

    await page.fill('#bookingform [name="event_time"]', '10:00');
    await page.fill('#bookingform [name="full_name"]', 'E2E Test Customer');
    await page.fill('#bookingform [name="email"]', email);
    await page.fill('#bookingform [name="phone"]', '+63 917 000 0000');
    await page.fill('#bookingform [name="event_name"]', 'E2E Test Event');
    // event_type is a <select> behind the custom listbox enhancer
    await page.selectOption('#bookingform [name="event_type"]', 'Birthday');
    await page.fill('#bookingform [name="venue"]', 'E2E Test Venue');

    await page.click('#bookingform button[type="submit"]');

    // should redirect to track-booking with a JM- reference
    await page.waitForURL(/track-booking/, { timeout: 20_000 });
    const url = page.url();
    expect(url).toMatch(/ref=JM-/);
  });

  test.describe('deep links', () => {
    test('deep link /booking renders the booking flow shell', async ({ page }) => {
      await page.goto('/booking');
      await expect(page.getByRole('heading', { name: 'Build your catering booking' })).toBeVisible();
      await expect(page.locator('#pkgchoices')).toBeVisible();
      await expect(page.locator('#bookingform')).toBeVisible();
    });

    test('deep link /booking?guests=25 prefills the guest count', async ({ page }) => {
      await page.goto('/booking?guests=25');
      await expect(page.locator('#bookingform [name="guest_count"]')).toHaveValue('25');
    });

    test('deep link /track-booking renders lookup and resolves ?ref=', async ({ page }) => {
      await page.goto('/track-booking');
      await expect(page.getByRole('heading', { name: 'Track your booking' })).toBeVisible();
      await expect(page.locator('#trackform [name="ref"]')).toBeVisible();
      await page.goto('/track-booking?ref=JM-E2E-00000000');
      await expect(page.locator('#trackresult')).toContainText('No booking found');
    });
  });

  test.describe('spa history', () => {
    test('in-app nav and browser back/forward re-render booking routes', async ({ page }) => {
      await page.goto('/booking');
      await expect(page.locator('#sidebar')).toBeVisible();
      await page.click('[data-page="track-booking"]');
      await expect(page).toHaveURL(/track-booking/);
      await expect(page.getByRole('heading', { name: 'Track your booking' })).toBeVisible();

      await page.goBack();
      await expect(page).toHaveURL(/\/booking/);
      await expect(page.getByRole('heading', { name: 'Build your catering booking' })).toBeVisible();

      await page.goForward();
      await expect(page).toHaveURL(/track-booking/);
      await expect(page.getByRole('heading', { name: 'Track your booking' })).toBeVisible();
    });
  });

  for (const vp of [
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    test(`deep link /booking renders without horizontal overflow at ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/booking');
      await expect(page.locator('#bookingform')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
