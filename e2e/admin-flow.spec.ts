import { expect, test } from '@playwright/test';

test.describe('E2E: Hidden Admin Route, RBAC & Operations Console', () => {
  test('returns 404 on guessed /admin path and gates hidden route until ADMIN + 2FA signs in', async ({ page }) => {
    // Non-configured admin path must return Next.js 404
    const guessedRes = await page.goto('/admin');
    expect(guessedRes?.status()).toBe(404);

    // Unauthenticated access to hidden operations route prompts sign-in
    await page.goto('/studio-nisha-ops');
    await expect(page.getByText('Operations Sign-In Required')).toBeVisible();

    // Sign in as 2FA-enabled ADMIN
    await page.goto('/auth/login?redirect=/studio-nisha-ops');
    const main = page.getByRole('main');
    await main.locator('input[name="email"]').fill('admin@sunbun.example');
    await main.locator('input[name="password"]').fill('AdminGlow!2026');
    await main.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/studio-nisha-ops/);
    await expect(page.getByRole('heading', { name: 'Sunbun Operations Console' })).toBeVisible();
    await expect(page.getByText('$1,850.00')).toBeVisible();

    // Switch to Products & Stock and Audit Logs tabs
    await page.getByRole('button', { name: 'Products & Stock' }).click();
    await expect(page.getByText('Cloud Dew Daily Fluid SPF 50+')).toBeVisible();

    await page.getByRole('button', { name: 'Audit Logs', exact: true }).click();
    await expect(page.getByText(/Every action is recorded in AuditLog/i)).toBeVisible();

    await page.getByRole('button', { name: 'Connectivity & DB', exact: true }).click();
    await expect(page.getByText(/Telegram Bot & Live Webhook/i)).toBeVisible();
    await expect(page.getByText(/Discord & Slack \/ Zapier Webhooks/i)).toBeVisible();
    await expect(page.getByText(/Auto-Generated Orders Excel Ledger/i)).toBeVisible();
    await expect(page.getByText('sqlite-local').first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'All Sheets (.xlsx)', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('sunbun-admin-all-');
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);

    const bookingsDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Auto Bookings (.xlsx)', exact: true }).click();
    const bookingsDownload = await bookingsDownloadPromise;
    expect(bookingsDownload.suggestedFilename()).toBe('sunbun-orders-bookings-latest.xlsx');
  });
});
