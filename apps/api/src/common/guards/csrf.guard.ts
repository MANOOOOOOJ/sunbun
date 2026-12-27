import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { SECURITY_CONSTANTS } from '@sunbun/shared';
import { Request } from 'express';
import crypto from 'node:crypto';
import { timingSafeEqualStrings } from '../crypto/encryption.util';
import { resolvePortalCookieNames } from '../utils/portal-cookies.util';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Verifies Double-Submit Cookie + HMAC-bound CSRF tokens for state-changing requests
 * that authenticate via HTTP-only cookies. Skips Bearer-only API clients and Stripe webhooks.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    // Raw webhook callbacks use provider HMAC/secret signatures instead of browser CSRF cookies
    if (
      request.path.includes('/payments/webhook') ||
      request.path.includes('/webhooks/telegram')
    ) {
      return true;
    }

    const cookies = (request.cookies ?? {}) as Record<string, string | undefined>;
    const cookieNames = resolvePortalCookieNames(request);
    const hasAccessCookie = Boolean(cookies[cookieNames.accessToken]);
    const hasRefreshCookie = Boolean(cookies[cookieNames.refreshToken]);

    // Only enforce CSRF when browser cookies carry session credentials
    if (!hasAccessCookie && !hasRefreshCookie) {
      return true;
    }

    const cookieToken = cookies[cookieNames.csrf];
    const headerToken = request.headers[SECURITY_CONSTANTS.csrfHeaderName];

    if (
      typeof cookieToken !== 'string' ||
      typeof headerToken !== 'string' ||
      !cookieToken ||
      !headerToken
    ) {
      throw new ForbiddenException({
        code: 'CSRF_TOKEN_MISSING',
        message: 'CSRF token missing or invalid.',
      });
    }

    if (!timingSafeEqualStrings(cookieToken, headerToken)) {
      throw new ForbiddenException({
        code: 'CSRF_TOKEN_MISMATCH',
        message: 'CSRF verification failed.',
      });
    }

    // Verify HMAC signature embedded inside the token (`nonce.sig`)
    const csrfSecret = process.env.CSRF_SECRET;
    if (csrfSecret && !csrfSecret.includes('CHANGE_ME')) {
      const parts = cookieToken.split('.');
      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        throw new ForbiddenException({
          code: 'CSRF_TOKEN_MALFORMED',
          message: 'CSRF token format invalid.',
        });
      }
      const expectedSig = crypto
        .createHmac('sha256', csrfSecret)
        .update(parts[0])
        .digest('base64url');
      if (!timingSafeEqualStrings(parts[1], expectedSig)) {
        throw new ForbiddenException({
          code: 'CSRF_SIGNATURE_INVALID',
          message: 'CSRF token signature invalid.',
        });
      }
    }

    return true;
  }
}
