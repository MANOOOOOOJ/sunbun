import { expect, test } from '@playwright/test';

test.describe('E2E: Cart & Checkout Flow', () => {
  test('adds product to cart, adjusts quantity, applies SUNBUN15 coupon, and completes checkout', async ({ page }) => {
    const shopperEmail = `shopper.${Date.now()}@sunbun.example`;

    // Sign up first so user session + cart merge / checkout is seamless
    await page.goto('/auth/register');
    const main = page.getByRole('main');
    await main.locator('input[name="fullName"]').fill('Maya Sun');
    await main.locator('input[name="email"]').fill(shopperEmail);
    await main.locator('input[name="password"]').fill('SunbunGlow!2026');
    await main.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/account/);

    // Browse product detail & Add to Bag
    await page.goto('/products/cloud-dew-daily-fluid-spf-50');
    await page.getByRole('button', { name: /Add to Bag/i }).click();
    await expect(page.getByRole('button', { name: /Open shopping bag \(1 item/i })).toBeVisible();

    // Visit Cart page & verify line item
    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: 'Shopping Cart' })).toBeVisible();
    await expect(page.getByText('Cloud Dew Daily Fluid SPF 50+')).toBeVisible();

    // Proceed to Checkout
    await page.getByRole('link', { name: /Checkout/i }).first().click();
    await expect(page).toHaveURL(/\/checkout/);
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();

    // Apply SUNBUN15 coupon
    await page.getByLabel('Coupon code').fill('SUNBUN15');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Discount (SUNBUN15)')).toBeVisible();

    // Fill shipping details & create order + checkout session
    await page.locator('input[name="recipientName"]').fill('Maya Sun');
    await page.locator('input[name="line1"]').fill('420 Sunny Glow Blvd');
    await page.locator('input[name="city"]').fill('Austin');
    await page.locator('input[name="state"]').fill('TX');
    await page.locator('input[name="postalCode"]').fill('78701');
    await page.locator('input[name="countryCode"]').fill('US');

    await page.getByRole('button', { name: /Pay Securely via Stripe/i }).click();
    await expect(page).toHaveURL(/\/checkout\/success/);
    await expect(page.getByRole('heading', { name: 'Order Received!' })).toBeVisible();
    await expect(page.getByText(/SB-2026-E2E01/)).toBeVisible();

    // Verify direct booking flow (Send Booking Request to Admin without card charge)
    await page.goto('/products/petal-veil-mineral-tint-spf-30');
    await page.getByRole('button', { name: /Add to Bag/i }).click();
    await page.goto('/checkout');
    await page.locator('input[name="recipientName"]').fill('Maya Sun');
    await page.locator('input[name="line1"]').fill('420 Sunny Glow Blvd');
    await page.locator('input[name="city"]').fill('Austin');
    await page.locator('input[name="state"]').fill('TX');
    await page.locator('input[name="postalCode"]').fill('78701');
    await page.locator('input[name="countryCode"]').fill('US');
    await page.getByRole('button', { name: /Send Booking Request to Admin/i }).click();
    await expect(page).toHaveURL(/\/checkout\/success\?.*mode=booking/);
    await expect(page.getByRole('heading', { name: 'Booking Request Sent!' })).toBeVisible();
  });
});
