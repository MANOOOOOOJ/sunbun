import { z } from 'zod';

/**
 * Validates and parses backend environment variables on application startup.
 * Fails fast on missing or placeholder secrets in staging/production so the server
 * never silently falls back to hardcoded credentials.
 */
const nonPlaceholderSecret = (minLength: number, label: string) =>
  z
    .string()
    .min(minLength, `${label} must be at least ${minLength} characters`)
    .refine(
      (val) => !val.includes('CHANGE_ME'),
      `${label} cannot use the placeholder CHANGE_ME value`,
    );

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  APP_NAME: z.string().min(1).default('Sunbun'),
  APP_URL: z.string().url().default('http://localhost:3100'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  API_PREFIX: z
    .string()
    .min(1)
    .default('/api/v1')
    .transform((val) => (val.startsWith('/') ? val.slice(1) : val)),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3100'),
  COOKIE_DOMAIN: z.string().optional().default(''),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),

  DATABASE_URL: z.string().optional(),
  ALLOW_LOCAL_SQLITE_FALLBACK: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  ALLOW_DEMO_SEED_CREDENTIALS: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  SEED_ADMIN_EMAIL: z.string().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  OWNER_ADMIN_EMAIL: z.string().optional(),
  OWNER_ADMIN_EMAILS: z.string().optional(),
  OWNER_ADMIN_SETUP_KEY: z.string().optional(),
  ADMIN_REQUIRE_2FA: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  SEED_CUSTOMER_EMAIL: z.string().optional(),
  SEED_CUSTOMER_PASSWORD: z.string().optional(),
  REDIS_URL: z.string().optional(),
  DATA_ENCRYPTION_KEY: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().optional(),
  JWT_REFRESH_SECRET: z.string().optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CSRF_SECRET: z.string().optional(),
  TOTP_ISSUER: z.string().default('Sunbun'),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().optional(),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  PAYMENT_CURRENCY: z.string().default('usd'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_ADMIN_CHAT_ID: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET_TOKEN: z.string().optional(),
  DISCORD_WEBHOOK_URL: z.string().optional(),
  CUSTOM_WEBHOOK_URL: z.string().optional(),
  CUSTOM_WEBHOOK_SECRET: z.string().optional(),
  ADMIN_PORT: z.coerce.number().int().min(0).max(65535).optional(),
  NEXT_PUBLIC_ADMIN_ROUTE_PREFIX: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  API_URL: z.string().optional(),
});

export type EnvConfig = z.infer<typeof baseEnvSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): EnvConfig {
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const env = parsed.data;
  const isStrictEnv = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';

  // Enforce strong secrets in staging/production, and reject placeholder strings in all environments.
  const secretChecks: Array<[string | undefined, number, string, boolean]> = [
    [env.JWT_ACCESS_SECRET, 32, 'JWT_ACCESS_SECRET', isStrictEnv],
    [env.JWT_REFRESH_SECRET, 32, 'JWT_REFRESH_SECRET', isStrictEnv],
    [env.CSRF_SECRET, 32, 'CSRF_SECRET', isStrictEnv],
    [env.DATA_ENCRYPTION_KEY, 64, 'DATA_ENCRYPTION_KEY', isStrictEnv],
  ];

  for (const [value, minLen, name, required] of secretChecks) {
    if (required && !value) {
      throw new Error(`${name} is required in ${env.NODE_ENV} environment`);
    }
    if (value) {
      const check = nonPlaceholderSecret(minLen, name).safeParse(value);
      if (!check.success) {
        throw new Error(check.error.issues[0]?.message ?? `Invalid ${name}`);
      }
    }
  }

  if (isStrictEnv) {
    if (!env.DATABASE_URL) {
      throw new Error(`DATABASE_URL is required in ${env.NODE_ENV}`);
    }
    if (!env.REDIS_URL) {
      throw new Error(`REDIS_URL is required in ${env.NODE_ENV}`);
    }
    if (!env.COOKIE_SECURE) {
      throw new Error(`COOKIE_SECURE must be true in ${env.NODE_ENV}`);
    }
    if (env.ALLOW_LOCAL_SQLITE_FALLBACK || env.ALLOW_DEMO_SEED_CREDENTIALS) {
      throw new Error(
        'Local SQLite fallback and demo seed credentials are development-only features',
      );
    }
    if (!env.ADMIN_REQUIRE_2FA) {
      throw new Error(`ADMIN_REQUIRE_2FA cannot be false in ${env.NODE_ENV}`);
    }
    if (
      env.CORS_ALLOWED_ORIGINS.includes('*') ||
      /localhost|127\.0\.0\.1/i.test(env.CORS_ALLOWED_ORIGINS)
    ) {
      throw new Error(
        `CORS_ALLOWED_ORIGINS must specify explicit HTTPS domains (not '*' or localhost) in ${env.NODE_ENV}`,
      );
    }
    if (env.NODE_ENV === 'production' && !env.APP_URL.startsWith('https://')) {
      throw new Error('APP_URL must use HTTPS in production');
    }
  }

  return env;
}
