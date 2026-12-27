import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import express, { Express, Request, Response } from 'express';
import { configureSunbunApiApp } from './app-bootstrap.util';
import { AppModule } from './app.module';
import { initSentry } from './common/security/sentry.util';
import { ensureCatalogBootstrapped } from './prisma/bootstrap-seed';
import { normalizePostgresDatabaseUrl } from './prisma/postgres-url.util';

let cachedHandlerPromise: Promise<Express> | null = null;

function applyVercelRuntimeDefaults(): void {
  if (!process.env.REDIS_URL && process.env.KV_URL) {
    process.env.REDIS_URL = process.env.KV_URL;
  }
  const rawDb = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_PRISMA_URL?.trim() || '';
  const normalizedDb = normalizePostgresDatabaseUrl(rawDb);
  if (normalizedDb) {
    process.env.DATABASE_URL = normalizedDb;
  }
  const host =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim() || '';
  if (host) {
    const origin = host.startsWith('https://') ? host : `https://${host}`;
    if (!process.env.APP_URL) {
      process.env.APP_URL = origin;
    }
    if (!process.env.API_URL) {
      process.env.API_URL = origin;
    }
    if (!process.env.CORS_ALLOWED_ORIGINS) {
      const previewHost = process.env.VERCEL_URL?.trim();
      const origins = new Set([origin]);
      if (previewHost) {
        origins.add(previewHost.startsWith('https://') ? previewHost : `https://${previewHost}`);
      }
      process.env.CORS_ALLOWED_ORIGINS = Array.from(origins).join(',');
    }
  }
  if (!process.env.ADMIN_PORT) {
    process.env.ADMIN_PORT = '0';
  }
  if (!process.env.COOKIE_SECURE && process.env.NODE_ENV === 'production') {
    process.env.COOKIE_SECURE = 'true';
  }
  if (!process.env.ADMIN_REQUIRE_2FA && process.env.NODE_ENV === 'production') {
    process.env.ADMIN_REQUIRE_2FA = 'true';
  }
}

async function getExpressApp(): Promise<Express> {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = (async () => {
      initSentry();
      applyVercelRuntimeDefaults();

      const logger = new Logger('VercelApi');
      const expressApp = express();
      const nestApp = await NestFactory.create<NestExpressApplication>(
        AppModule,
        new ExpressAdapter(expressApp),
        { rawBody: true },
      );

      configureSunbunApiApp(nestApp, logger);
      await nestApp.init();

      if (process.env.AUTO_SEED_ON_EMPTY !== 'false') {
        await ensureCatalogBootstrapped().catch((err: unknown) => {
          logger.warn(
            `Skipped cold-start catalog seed: ${err instanceof Error ? err.message : String(err)}`,
          );
        });
      }

      return expressApp;
    })().catch((err) => {
      cachedHandlerPromise = null;
      throw err;
    });
  }
  return cachedHandlerPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await getExpressApp();
  app(req, res);
}
