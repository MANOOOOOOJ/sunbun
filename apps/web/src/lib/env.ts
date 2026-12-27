import { z } from 'zod';

/**
 * Validated public runtime environment configuration for the Next.js frontend.
 * Only NEXT_PUBLIC_* variables are exposed to client components.
 */
const emptyToUndefined = (val: unknown): unknown =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

const apiBaseUrlSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .refine(
      (val) => {
        if (val.startsWith('/')) return val.length > 1;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'NEXT_PUBLIC_API_BASE_URL must be an http(s) URL or a root-relative path such as /api/v1' },
    )
    .default('http://localhost:4100/api/v1'),
);

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z.string().trim().url().default('http://localhost:3100'),
  ),
  NEXT_PUBLIC_API_BASE_URL: apiBaseUrlSchema,
  NEXT_PUBLIC_SITE_NAME: z.string().min(1).default('Sunbun'),
  NEXT_PUBLIC_CURRENCY: z.preprocess(emptyToUndefined, z.string().trim().min(3).default('inr')),
  NEXT_PUBLIC_ADMIN_ROUTE_PREFIX: z.string().default('/studio-nisha-ops'),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_SENTRY_DSN: z.string().optional().default(''),
});

export const publicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_SITE_NAME: process.env.NEXT_PUBLIC_SITE_NAME,
  NEXT_PUBLIC_CURRENCY: process.env.NEXT_PUBLIC_CURRENCY,
  NEXT_PUBLIC_ADMIN_ROUTE_PREFIX: process.env.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
});
