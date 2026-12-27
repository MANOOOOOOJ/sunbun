import { SECURITY_CONSTANTS } from '@sunbun/shared';
import type { Request } from 'express';

export interface PortalCookieNames {
  accessToken: string;
  refreshToken: string;
  csrf: string;
}

const ADMIN_COOKIE_NAMES: PortalCookieNames = {
  accessToken: 'sunbun_admin_access',
  refreshToken: 'sunbun_admin_refresh',
  csrf: 'sunbun_admin_csrf',
};

const STOREFRONT_COOKIE_NAMES: PortalCookieNames = {
  accessToken: SECURITY_CONSTANTS.accessTokenCookieName,
  refreshToken: SECURITY_CONSTANTS.refreshTokenCookieName,
  csrf: SECURITY_CONSTANTS.csrfCookieName,
};

function readHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function matchesPort(candidate: string, port: string): boolean {
  if (!candidate) return false;
  const trimmed = candidate.split(',')[0]?.trim().toLowerCase() ?? '';
  return (
    trimmed.endsWith(`:${port}`) ||
    trimmed.includes(`:${port}/`)
  );
}

/**
 * Isolates Dedicated Admin Server (:3200) session cookies from Storefront (:3100) cookies
 * so different accounts (e.g. Admin + Customer) remain logged in concurrently in the same browser.
 */
export function resolvePortalCookieNames(req?: Pick<Request, 'headers'>): PortalCookieNames {
  if (!req?.headers) {
    return STOREFRONT_COOKIE_NAMES;
  }
  const adminPort = (process.env.ADMIN_PORT || '3200').trim();
  if (!adminPort || adminPort === '0') {
    return STOREFRONT_COOKIE_NAMES;
  }

  const host = readHeaderValue(req.headers.host);
  const forwardedHost = readHeaderValue(req.headers['x-forwarded-host']);
  const origin = readHeaderValue(req.headers.origin);

  if (
    matchesPort(host, adminPort) ||
    matchesPort(forwardedHost, adminPort) ||
    matchesPort(origin, adminPort)
  ) {
    return ADMIN_COOKIE_NAMES;
  }

  return STOREFRONT_COOKIE_NAMES;
}
