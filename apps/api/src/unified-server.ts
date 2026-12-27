import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import fs from 'node:fs';
import http, { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { configureSunbunApiApp } from './app-bootstrap.util';
import { AppModule } from './app.module';
import { initSentry } from './common/security/sentry.util';

interface NextAppInstance {
  prepare(): Promise<void>;
  getRequestHandler(): (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;
  close?: () => Promise<void>;
}

type NextFactory = (opts: {
  dev: boolean;
  dir: string;
  hostname?: string;
  port?: number;
}) => NextAppInstance;

function resolveWebWorkspaceDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'apps/web'),
    path.resolve(process.cwd(), '../web'),
    path.resolve(__dirname, '../../web'),
    path.resolve(__dirname, '../../../apps/web'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
  }
  throw new Error('Could not locate apps/web workspace directory for unified server');
}

function loadNextFactory(webDir: string): NextFactory {
  const req = createRequire(__filename);
  const resolved = req.resolve('next', {
    paths: [webDir, process.cwd(), path.resolve(webDir, '../..')],
  });
  const mod = req(resolved) as NextFactory | { default?: NextFactory };
  if (typeof mod === 'function') {
    return mod;
  }
  if (mod && typeof mod.default === 'function') {
    return mod.default;
  }
  throw new Error('Unable to load Next.js server module');
}

/**
 * Dual-Port Shared-Backend Server:
 * 1) Public Storefront & Commerce API Server (:3100)
 * 2) Dedicated Admin Operations Server (:3200 -> maps '/' straight to Admin Console)
 * Both share the exact same live NestJS API, cache, and database instance.
 */
async function bootstrapUnified(): Promise<void> {
  initSentry();
  const logger = new Logger('UnifiedServer');
  const webDir = resolveWebWorkspaceDir();
  const publicPort = Number(process.env.PORT || process.env.WEB_PORT || 3100);
  const adminPortRaw = process.env.ADMIN_PORT ?? '3200';
  const adminPort = Number(adminPortRaw);
  const adminSegment = (process.env.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX || '/studio-nisha-ops').replace(
    /^\/+/,
    '',
  );

  const detectedPlatformOrigin =
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}` : '') ||
    (process.env.KOYEB_PUBLIC_DOMAIN ? `https://${process.env.KOYEB_PUBLIC_DOMAIN.trim()}` : '');

  if (detectedPlatformOrigin.startsWith('https://')) {
    if (!process.env.APP_URL) {
      process.env.APP_URL = detectedPlatformOrigin;
    }
    if (!process.env.NEXT_PUBLIC_APP_URL) {
      process.env.NEXT_PUBLIC_APP_URL = detectedPlatformOrigin;
    }
    if (!process.env.API_URL) {
      process.env.API_URL = detectedPlatformOrigin;
    }
    if (!process.env.CORS_ALLOWED_ORIGINS) {
      process.env.CORS_ALLOWED_ORIGINS = detectedPlatformOrigin;
    }
  }

  if (!process.env.API_INTERNAL_URL) {
    process.env.API_INTERNAL_URL = `http://127.0.0.1:${publicPort}`;
  }
  if (!process.env.API_URL) {
    process.env.API_URL = `http://localhost:${publicPort}`;
  }

  const apiExpress = express();
  const nestApp = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(apiExpress),
    { rawBody: true },
  );

  const { apiPrefix } = configureSunbunApiApp(nestApp, logger);
  await nestApp.init();

  const hasNextBuild = fs.existsSync(path.join(webDir, '.next', 'BUILD_ID'));
  const useNextDev = process.env.UNIFIED_NEXT_DEV === 'true' || !hasNextBuild;
  const createNextApp = loadNextFactory(webDir);
  const nextApp = createNextApp({
    dev: useNextDev,
    dir: webDir,
    hostname: '0.0.0.0',
    port: publicPort,
  });

  await nextApp.prepare();
  const nextHandler = nextApp.getRequestHandler();
  const normalizedPrefix = `/${apiPrefix}`;

  const createDispatcher = (isDedicatedAdminHost: boolean) =>
    (req: IncomingMessage, res: ServerResponse) => {
      const reqUrl = req.url || '/';
      const [rawPath, rawQuery] = reqUrl.split('?');
      const reqPath = rawPath ?? '/';

      if (
        reqPath === normalizedPrefix ||
        reqPath.startsWith(`${normalizedPrefix}/`) ||
        reqPath === '/api/docs' ||
        reqPath.startsWith('/api/docs/')
      ) {
        apiExpress(req, res);
        return;
      }

      if (isDedicatedAdminHost && (reqPath === '/' || reqPath === '')) {
        const target = rawQuery ? `/${adminSegment}?${rawQuery}` : `/${adminSegment}`;
        res.statusCode = 307;
        res.setHeader('Location', target);
        res.setHeader('Cache-Control', 'no-store');
        res.end();
        return;
      }

      void Promise.resolve(nextHandler(req, res)).catch((err) => {
        logger.error(
          `Request handling error (${req.url}): ${err instanceof Error ? err.message : 'unknown'}`,
        );
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end('Internal Server Error');
        }
      });
    };

  const publicServer = http.createServer(createDispatcher(false));
  const adminServer =
    Number.isFinite(adminPort) && adminPort > 0 && adminPort !== publicPort
      ? http.createServer(createDispatcher(true))
      : null;

  const shutdown = async () => {
    logger.log('Shutting down Sunbun Public & Admin servers gracefully...');
    publicServer.close();
    adminServer?.close();
    await nextApp.close?.().catch(() => undefined);
    await nestApp.close().catch(() => undefined);
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  await new Promise<void>((resolve) => {
    publicServer.listen(publicPort, '0.0.0.0', () => resolve());
  });

  if (adminServer) {
    await new Promise<void>((resolve) => {
      adminServer.listen(adminPort, '0.0.0.0', () => resolve());
    });
  }

  logger.log(
    `[PUBLIC SERVER]  http://localhost:${publicPort} (Storefront + API ${normalizedPrefix} | Swagger: /api/docs)`,
  );
  if (adminServer) {
    logger.log(
      `[ADMIN PANEL]    http://localhost:${adminPort} (Dedicated Operations Console + 2FA)`,
    );
  }
}

void bootstrapUnified();
