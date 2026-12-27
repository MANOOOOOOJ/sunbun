import { expect, test } from '@playwright/test';

test.describe('E2E: Signup & Authentication Flow', () => {
  test('validates weak password, registers new customer, lands on account & displays footer credit', async ({ page }) => {
    const uniqueEmail = `e2e.nisha.${Date.now()}@sunbun.example`;

    await page.goto('/auth/register');
    await expect(page.getByRole('heading', { name: 'Create Account' })).toBeVisible();
    await expect(page.getByText('Developed by Nisha')).toBeVisible();

    // Reject weak password via shared Zod client validation
    const main = page.getByRole('main');
    await main.locator('input[name="fullName"]').fill('Nisha Glow');
    await main.locator('input[name="email"]').fill(uniqueEmail);
    await main.locator('input[name="password"]').fill('weak');
    await main.getByRole('button', { name: 'Create Account' }).click();
    await expect(page.getByText(/at least 10 characters/i)).toBeVisible();

    // Register with compliant password
    await main.locator('input[name="password"]').fill('SunbunGlow!2026');
    await main.getByRole('button', { name: 'Create Account' }).click();

    await expect(page).toHaveURL(/\/account/);
    await expect(page.getByText(uniqueEmail)).toBeVisible();
  });

  test('shows error on invalid credentials and allows customer login', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();

    const main = page.getByRole('main');
    await main.locator('input[name="email"]').fill('customer@sunbun.example');
    await main.locator('input[name="password"]').fill('WrongPass!1');
    await main.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText('Sign in failed')).toBeVisible();

    await main.locator('input[name="password"]').fill('SunbunGlow!2026');
    await main.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/account/);
    await expect(page.getByText('customer@sunbun.example')).toBeVisible();
  });
});
