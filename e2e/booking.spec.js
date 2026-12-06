import { test, expect } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD;

test.describe('booking path', () => {
  test('customer can submit a booking and receive a reference', async ({ page }) => {
    test.skip(!email || !password, 'E2E_TEST_EMAIL / E2E_TEST_PASSWORD not set');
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
    // staging ships Package A/B/C (not the repo seed's "Basic Package").
    // packages are ordered by sort_order, so the first radio is deterministic.
    const pkg = page.locator('#pkgchoices input[name="package"]').first();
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

    await page.fill('#bookingform [name="guest_count"]', '40');

    // date is chosen through the real datepicker (the input is hidden).
    // Two months out clears the 3-day notice; picking a random enabled day
    // avoids the per-date booking cap filling up on a fixed date.
    await page.locator('#bookingDateTrigger').click();
    const panel = page.locator('.uc-dp-panel');
    await panel.locator('[data-nav="1"]').click();
    await panel.locator('[data-nav="1"]').click();
    const days = panel.locator('.uc-dp-day:not([disabled])');
    const day = days.nth(Math.floor(Math.random() * (await days.count())));
    const iso = await day.getAttribute('data-date');
    await day.click();
    await panel.locator('.uc-dp-confirm').click();
    await expect(page.locator('#bookingDate')).toHaveValue(iso);

    // event time is chosen through the same custom picker (hidden input).
    await page.locator('#bookingTimeTrigger').click();
    const timePanel = page.locator('.uc-tp-panel');
    await expect(timePanel).toBeVisible();
    await timePanel.locator('[data-step="h"][data-dir="1"]').click(); // draft opens at 9:00 AM
    await timePanel.locator('[data-done]').click();
    await expect(page.locator('#bookingTime')).toHaveValue('10:00');
    await expect(page.locator('#bookingTimeTrigger .uc-dp-value')).toHaveText('10:00 AM');
    await page.fill('#bookingform [name="full_name"]', 'E2E Test Customer');
    await page.fill('#bookingform [name="email"]', email);
    await page.fill('#bookingform [name="phone"]', '+63 917 000 0000');
    await page.fill('#bookingform [name="event_name"]', 'E2E Test Event');
    // event_type is a <select> behind the custom listbox enhancer
    await page.locator('#bookingform .cs-trigger').click();
    await page.getByRole('option', { name: 'Birthday' }).click();
    await expect(page.locator('#bookingform [name="event_type"]')).toHaveValue('Birthday');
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
