import { test, expect } from '@playwright/test';

// Read-only regression for the app-shell mobile off-canvas drawer
// (src/main.js renderFrame: #sidebarToggle / #sidebarScrim / .sidebar.open;
// contract .orca/specs/ui-contract.md §2v2.1 "Mobile off-canvas toggle").
// No credentials, no database writes. Off-canvas applies under 900px.

const DRAWER_PAGE = '/booking.html';

async function openShell(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(DRAWER_PAGE);
  await page.waitForLoadState('networkidle');
  // shell() renders twice; wait for the stable re-rendered form + toggle.
  await expect(page.locator('#bookingform')).toBeVisible();
  await expect(page.locator('#bookingform .cs-trigger')).toBeVisible();
  await expect(page.locator('#sidebarToggle')).toBeVisible();
}

test.describe('mobile off-canvas drawer', () => {
  test('toggle opens and closes the sidebar drawer with scrim', async ({ page }) => {
    await openShell(page);
    const toggle = page.locator('#sidebarToggle');
    const sidebar = page.locator('#sidebar');
    const scrim = page.locator('#sidebarScrim');

    await expect(toggle).toHaveAttribute('aria-controls', 'sidebar');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sidebar).not.toHaveClass(/\bopen\b/);
    await expect(scrim).toBeHidden();

    await toggle.click();
    await expect(sidebar).toHaveClass(/\bopen\b/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(scrim).toBeVisible();

    // clicking the scrim closes
    await scrim.click();
    await expect(sidebar).not.toHaveClass(/\bopen\b/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(scrim).toBeHidden();
  });

  test('Escape closes the open drawer', async ({ page }) => {
    await openShell(page);
    const toggle = page.locator('#sidebarToggle');
    const sidebar = page.locator('#sidebar');
    const scrim = page.locator('#sidebarScrim');

    await toggle.click();
    await expect(sidebar).toHaveClass(/\bopen\b/);

    await page.keyboard.press('Escape');
    await expect(sidebar).not.toHaveClass(/\bopen\b/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(scrim).toBeHidden();
  });
});
