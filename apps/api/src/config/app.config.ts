import { registerAs } from '@nestjs/config';

/**
 * Typed application configuration factory registered globally in NestJS ConfigModule.
 */
export const appConfig = registerAs('app', () => {
  const rawOrigins = process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:3100';
  const corsAllowedOrigins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const rawPrefix = process.env.API_PREFIX ?? 'api/v1';
  const apiPrefix = rawPrefix.startsWith('/') ? rawPrefix.slice(1) : rawPrefix;

  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    appName: process.env.APP_NAME ?? 'Sunbun',
    appUrl: process.env.APP_URL ?? 'http://localhost:3100',
    port: Number(process.env.API_PORT ?? 4100),
    apiPrefix,
    corsAllowedOrigins,
    cookieDomain: process.env.COOKIE_DOMAIN || undefined,
    cookieSecure: process.env.COOKIE_SECURE === 'true',
  };
});
