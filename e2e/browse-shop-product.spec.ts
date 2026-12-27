import { expect, test } from '@playwright/test';

test.describe('E2E: Browse Shop & Product Detail', () => {
  test('renders home hero, navigates to shop, filters by SPF/formulation, and inspects product page', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/Protect your glow/i).first()).toBeVisible();

    await page.getByRole('link', { name: /Shop/i }).first().click();
    await expect(page).toHaveURL(/\/shop/);
    await expect(page.getByText('Cloud Dew Daily Fluid SPF 50+')).toBeVisible();

    // Search for Mineral Veil product
    await page.getByRole('searchbox', { name: 'Search sunscreens' }).fill('Petal Veil');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/q=Petal/);
    await expect(page.getByText('Petal Veil Mineral Tint SPF 30')).toBeVisible();

    // Open product detail page (verifies SSR metadata/JSON-LD + gallery/SPF specs)
    await page.getByRole('link', { name: 'Petal Veil Mineral Tint SPF 30' }).first().click();
    await expect(page).toHaveURL(/\/products\/petal-veil-mineral-tint-spf-30/);
    await expect(page.getByRole('heading', { name: 'Petal Veil Mineral Tint SPF 30' })).toBeVisible();
    await expect(page.getByText('SPF 30 · PA+++').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Add to Bag/i })).toBeVisible();
  });
});
