import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { SUNBUN_BRAND } from '@sunbun/shared';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

export interface SunbunAppRuntimeConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
}

/**
 * Applies shared security headers, CORS allowlist, cookie parser, exception filtering,
 * and Swagger API Explorer configuration to a NestExpressApplication instance.
 */
export function configureSunbunApiApp(
  app: NestExpressApplication,
  logger: Logger,
  options: { enableApiStrictCsp?: boolean } = {},
): SunbunAppRuntimeConfig {
  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('app.nodeEnv', 'development');
  const port = configService.get<number>('app.port', 4100);
  const apiPrefix = configService.get<string>('app.apiPrefix', 'api/v1');
  const allowedOrigins = configService.get<string[]>('app.corsAllowedOrigins', [
    'http://localhost:3100',
  ]);
  const isStrictProd = nodeEnv === 'production' || nodeEnv === 'staging';
  const useApiStrictCsp = options.enableApiStrictCsp ?? isStrictProd;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true });

  if (isStrictProd) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const proto = req.headers['x-forwarded-proto'];
      if (proto && proto !== 'https' && !req.path.endsWith('/health')) {
        const host = req.headers.host;
        if (host) {
          res.redirect(301, `https://${host}${req.originalUrl}`);
          return;
        }
      }
      next();
    });
  }

  app.use(
    helmet({
      contentSecurityPolicy: useApiStrictCsp
        ? {
            directives: {
              defaultSrc: ["'none'"],
              frameAncestors: ["'none'"],
              baseUri: ["'none'"],
              formAction: ["'none'"],
            },
          }
        : false,
      hsts: isStrictProd
        ? {
            maxAge: 63072000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
      frameguard: { action: 'deny' },
      noSniff: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    next();
  });

  app.setGlobalPrefix(apiPrefix);
  app.use(cookieParser());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();

  const isPrivateDevOrigin = (reqOrigin: string): boolean => {
    if (nodeEnv !== 'development') {
      return false;
    }
    try {
      const parsed = new URL(reqOrigin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      const host = parsed.hostname;
      return (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)
      );
    } catch {
      return false;
    }
  };

  const readSingleHeader = (
    headers: Record<string, string | string[] | undefined>,
    name: string,
  ): string | undefined => {
    const raw = headers[name];
    return Array.isArray(raw) ? raw[0] : raw;
  };

  const isSameOriginRequest = (
    reqOrigin: string,
    headers: Record<string, string | string[] | undefined>,
  ): boolean => {
    try {
      const originHost = new URL(reqOrigin).host.toLowerCase();
      const host = readSingleHeader(headers, 'host')?.toLowerCase();
      const forwardedHost = readSingleHeader(headers, 'x-forwarded-host')
        ?.split(',')[0]
        ?.trim()
        .toLowerCase();
      return Boolean(
        (host && originHost === host) || (forwardedHost && originHost === forwardedHost),
      );
    } catch {
      return false;
    }
  };

  app.enableCors((req, callback) => {
    const headers = req.headers as Record<string, string | string[] | undefined>;
    const reqOrigin = readSingleHeader(headers, 'origin');
    const allowed =
      !reqOrigin ||
      isSameOriginRequest(reqOrigin, headers) ||
      allowedOrigins.includes(reqOrigin) ||
      isPrivateDevOrigin(reqOrigin);

    callback(null, {
      origin: allowed,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With'],
    });
  });

  if (nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(`${SUNBUN_BRAND.name} Commerce API`)
      .setDescription(`Production REST API for ${SUNBUN_BRAND.name} (${SUNBUN_BRAND.footerCredit})`)
      .setVersion('1.0.0')
      .addBearerAuth()
      .addCookieAuth('sunbun_access')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  return { nodeEnv, port, apiPrefix };
}
