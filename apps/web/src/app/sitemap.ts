import type { MetadataRoute } from 'next';
import { ApiSuccessResponse, BlogPostDto, PaginatedResponse, ProductSummaryDto } from '@sunbun/shared';
import { getApiBaseUrl } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  const now = new Date();

  const staticRoutes = [
    '',
    '/shop',
    '/deals',
    '/about',
    '/sun-safety',
    '/contact',
    '/faq',
    '/legal/privacy',
    '/legal/terms',
    '/legal/refund-shipping',
    '/legal/ip',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: now,
    changeFrequency: 'weekly' as const,
    priority: route === '' ? 1 : 0.8,
  }));

  try {
    const apiBase = getApiBaseUrl();
    const [productsRes, blogRes] = await Promise.all([
      fetch(`${apiBase}/products?limit=50`, {
        cache: 'no-store',
      }),
      fetch(`${apiBase}/blog?limit=50`, {
        cache: 'no-store',
      }),
    ]);

    const dynamicEntries: MetadataRoute.Sitemap = [];

    if (productsRes.ok) {
      const json = (await productsRes.json()) as ApiSuccessResponse<
        PaginatedResponse<ProductSummaryDto>
      >;
      for (const product of json.data.items) {
        dynamicEntries.push({
          url: `${baseUrl}/products/${product.slug}`,
          lastModified: now,
          changeFrequency: 'weekly',
          priority: 0.9,
        });
      }
    }

    if (blogRes.ok) {
      const json = (await blogRes.json()) as ApiSuccessResponse<PaginatedResponse<BlogPostDto>>;
      for (const post of json.data.items) {
        dynamicEntries.push({
          url: `${baseUrl}/sun-safety/${post.slug}`,
          lastModified: post.publishedAt ? new Date(post.publishedAt) : now,
          changeFrequency: 'monthly',
          priority: 0.7,
        });
      }
    }

    return [...staticRoutes, ...dynamicEntries];
  } catch {
    return staticRoutes;
  }
}
