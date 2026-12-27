import { expect, test } from '@playwright/test';

const PUBLIC_ROUTES = [
  '/',
  '/shop',
  '/products/cloud-dew-daily-fluid-spf-50',
  '/about',
  '/sun-safety',
  '/sun-safety/understanding-spf-pa-and-broad-spectrum-uv-science',
  '/faq',
  '/contact',
  '/legal/privacy',
  '/legal/terms',
  '/legal/refund-shipping',
  '/legal/ip',
  '/cart',
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
];

test.describe('E2E: Full Site Image, Link, Sunscreen Content, Legal & Hidden-Env Audit', () => {
  test('every route renders without console errors, broken requests, or broken images', async ({ page }) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    const badResponses: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(`${page.url()}: ${err.message}`));
    page.on('response', (res) => {
      const status = res.status();
      const url = res.url();
      // Ignore expected 401 on anonymous /auth/me & /auth/refresh probes
      if ((url.endsWith('/api/v1/auth/me') || url.endsWith('/api/v1/auth/refresh')) && status === 401) {
        return;
      }
      if (status >= 400) {
        badResponses.push(`${status} ${url}`);
      }
    });

    for (const route of PUBLIC_ROUTES) {
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.status(), `HTTP status for ${route}`).toBeLessThan(400);
      await expect(page.getByRole('contentinfo').getByText('Developed by Nisha')).toBeVisible();

      // Verify all visible <img> tags on page actually loaded with non-zero dimensions
      const imgs = page.locator('img');
      const count = await imgs.count();
      for (let i = 0; i < count; i++) {
        const img = imgs.nth(i);
        await img.scrollIntoViewIfNeeded();
        const loaded = await img.evaluate(async (el: HTMLImageElement) => {
          if (!el.complete) {
            await new Promise<void>((resolve) => {
              el.addEventListener('load', () => resolve(), { once: true });
              el.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 4000);
            });
          }
          return el.complete && el.naturalWidth > 0;
        });
        expect(loaded, `Broken image on ${route} at index ${i}`).toBe(true);
      }
    }

    expect(pageErrors, `Unexpected runtime page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(badResponses, `Unexpected >=400 HTTP responses: ${badResponses.join(' | ')}`).toEqual([]);
  });

  test('verifies homepage hero studio switcher, 8 seeded sunscreen JPG images, and dark theme toggle', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Sky Mist 50' }).click();
    await expect(page.getByText('Sky Mist Invisible Gel SPF 50').first()).toBeVisible();

    await page.goto('/shop', { waitUntil: 'networkidle' });
    const productImages = page.locator('main img');
    await expect(productImages).toHaveCount(8);

    for (let i = 0; i < 8; i++) {
      const img = productImages.nth(i);
      const ok = await img.evaluate(
        (el: HTMLImageElement) => el.complete && el.naturalWidth > 0,
      );
      expect(ok, `Shop product image #${i} failed to load`).toBe(true);
    }

    // Toggle dark theme and confirm data-theme flips cleanly
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('verifies sunscreen education, Sunbun company info, legal compliance, SEO & dotfile protection', async ({ page, request }) => {
    // 1. Sun Safety reference + articles
    await page.goto('/sun-safety');
    await expect(page.getByText(/Two-Finger Rule/i).first()).toBeVisible();
    await expect(page.getByText(/UVA \(320-400 nm\)/i)).toBeVisible();
    await expect(page.getByText(/Oxybenzone-free/i).first()).toBeVisible();

    // 2. Legal compliance pages (GDPR, India DPDPA 2023, Terms, Shipping/Refunds)
    await page.goto('/legal/privacy');
    await expect(page.getByText(/India DPDPA 2023/i).first()).toBeVisible();
    await expect(page.getByText(/hello@sunbun.example/i)).toBeVisible();

    await page.goto('/legal/terms');
    await expect(page.getByText(/Cosmetic Product Disclaimer/i)).toBeVisible();

    await page.goto('/legal/refund-shipping');
    await expect(page.getByText(/Free Standard Shipping/i)).toBeVisible();
    await expect(page.getByText(/unopened, tamper-sealed products/i)).toBeVisible();

    // 3. About & FAQ company/product facts
    await page.goto('/about');
    await expect(page.getByText(/Nisha/).first()).toBeVisible();

    // 4. Favicon, robots.txt, sitemap.xml & hidden dotfile protection
    const iconRes = await request.get('/icon.svg');
    expect(iconRes.status()).toBe(200);

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain('/studio-nisha-ops');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapTxt = await sitemapRes.text();
    expect(sitemapTxt).toContain('/products/cloud-dew-daily-fluid-spf-50');

    for (const secretPath of ['/.env', '/.env.production', '/.git/config']) {
      const probe = await request.get(secretPath);
      expect(probe.status(), `Secret file ${secretPath} must return 404`).toBe(404);
    }
  });

  test('verifies mobile responsiveness across storefront and admin console without horizontal overflow', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    const mobileRoutes = [
      '/',
      '/shop',
      '/products/cloud-dew-daily-fluid-spf-50',
      '/cart',
      '/auth/login',
      '/about',
      '/sun-safety',
      '/contact',
      '/studio-nisha-ops',
    ];

    for (const route of mobileRoutes) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(
        overflowPx,
        `Mobile horizontal overflow detected on ${route}: +${overflowPx}px`,
      ).toBeLessThanOrEqual(2);
    }

    await context.close();
  });
});
