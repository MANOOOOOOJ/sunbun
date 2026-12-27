import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

export default function robots(): MetadataRoute.Robots {
  const adminPrefix = publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX.startsWith('/')
    ? publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX
    : `/${publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX}`;

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/account', '/cart', '/checkout', '/auth', adminPrefix],
    },
    sitemap: `${publicEnv.NEXT_PUBLIC_APP_URL}/sitemap.xml`,
  };
}
