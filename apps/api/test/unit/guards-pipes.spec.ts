import { BadRequestException, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { loginSchema, SECURITY_CONSTANTS } from '@sunbun/shared';
import crypto from 'node:crypto';
import { REQUIRE_2FA_KEY, ROLES_KEY } from '../../src/common/decorators/auth.decorators';
import { CsrfGuard } from '../../src/common/guards/csrf.guard';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { ZodValidationPipe } from '../../src/common/pipes/zod-validation.pipe';
import { resolvePortalCookieNames } from '../../src/common/utils/portal-cookies.util';
import { TokenService } from '../../src/modules/auth/token.service';

function mockHttpContext(reqOverrides: Record<string, unknown>): ExecutionContext {
  const handler = () => undefined;
  class DummyClass {}
  return {
    getHandler: () => handler,
    getClass: () => DummyClass,
    switchToHttp: () => ({
      getRequest: () => reqOverrides,
    }),
  } as unknown as ExecutionContext;
}

describe('API Unit: Guards, Pipes & TokenService', () => {
  const accessSecret = 'x'.repeat(64);
  const refreshSecret = 'y'.repeat(64);
  const csrfSecret = 'z'.repeat(32);

  beforeEach(() => {
    process.env.JWT_ACCESS_SECRET = accessSecret;
    process.env.JWT_REFRESH_SECRET = refreshSecret;
    process.env.CSRF_SECRET = csrfSecret;
  });

  it('RolesGuard enforces RBAC and mandatory 2FA for admins', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockImplementation((key: string) =>
          key === ROLES_KEY ? ['ADMIN'] : key === REQUIRE_2FA_KEY ? true : undefined,
        ),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        mockHttpContext({ user: { id: 'u1', email: 'c@x.com', role: 'CUSTOMER', totpEnabled: true } }),
      ),
    ).toThrow(ForbiddenException);

    expect(() =>
      guard.canActivate(
        mockHttpContext({ user: { id: 'u2', email: 'a@x.com', role: 'ADMIN', totpEnabled: false } }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        mockHttpContext({ user: { id: 'u2', email: 'a@x.com', role: 'ADMIN', totpEnabled: true } }),
      ),
    ).toBe(true);

    // Local dev opt-out works strictly in development + ADMIN_REQUIRE_2FA=false, never in production
    const prevEnv = process.env.NODE_ENV;
    const prevReq = process.env.ADMIN_REQUIRE_2FA;
    try {
      process.env.NODE_ENV = 'development';
      process.env.ADMIN_REQUIRE_2FA = 'false';
      expect(
        guard.canActivate(
          mockHttpContext({ user: { id: 'u2', email: 'a@x.com', role: 'ADMIN', totpEnabled: false } }),
        ),
      ).toBe(true);

      process.env.NODE_ENV = 'production';
      expect(() =>
        guard.canActivate(
          mockHttpContext({ user: { id: 'u2', email: 'a@x.com', role: 'ADMIN', totpEnabled: false } }),
        ),
      ).toThrow(ForbiddenException);
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.ADMIN_REQUIRE_2FA = prevReq;
    }
  });

  it('CsrfGuard enforces HMAC-bound double-submit cookies on state-changing requests', () => {
    const guard = new CsrfGuard();
    const nonce = 'nonce123456';
    const sig = crypto.createHmac('sha256', csrfSecret).update(nonce).digest('base64url');
    const validCsrf = `${nonce}.${sig}`;

    expect(guard.canActivate(mockHttpContext({ method: 'GET', path: '/api/v1/products', cookies: {}, headers: {} }))).toBe(true);
    expect(guard.canActivate(mockHttpContext({ method: 'POST', path: '/api/v1/payments/webhook', cookies: {}, headers: {} }))).toBe(true);

    // Cookie auth without CSRF header fails
    expect(() =>
      guard.canActivate(
        mockHttpContext({
          method: 'POST',
          path: '/api/v1/orders',
          cookies: { [SECURITY_CONSTANTS.accessTokenCookieName]: 'jwt', [SECURITY_CONSTANTS.csrfCookieName]: validCsrf },
          headers: {},
        }),
      ),
    ).toThrow(ForbiddenException);

    // Matching valid HMAC CSRF passes
    expect(
      guard.canActivate(
        mockHttpContext({
          method: 'POST',
          path: '/api/v1/orders',
          cookies: { [SECURITY_CONSTANTS.accessTokenCookieName]: 'jwt', [SECURITY_CONSTANTS.csrfCookieName]: validCsrf },
          headers: { [SECURITY_CONSTANTS.csrfHeaderName]: validCsrf },
        }),
      ),
    ).toBe(true);
  });

  it('ZodValidationPipe formats field-level validation issues safely', () => {
    const pipe = new ZodValidationPipe(loginSchema);
    expect(pipe.transform({ email: 'NISHA@Example.com', password: 'secret' })).toEqual({
      email: 'nisha@example.com',
      password: 'secret',
    });

    expect(() => pipe.transform({ email: 'not-an-email', password: '' })).toThrow(
      BadRequestException,
    );
  });

  it('TokenService signs and verifies JWT access & refresh tokens and rejects tampering', () => {
    const tokenService = new TokenService({} as ConfigService);
    const access = tokenService.signAccessToken({
      sub: 'user-1',
      email: 'nisha@sunbun.example',
      role: 'ADMIN',
      totpEnabled: true,
      sessionId: 'sess-1',
    });
    const decoded = tokenService.verifyAccessToken(access);
    expect(decoded.sub).toBe('user-1');
    expect(decoded.role).toBe('ADMIN');

    expect(() => tokenService.verifyAccessToken(`${access}tamper`)).toThrow();
  });

  it('resolvePortalCookieNames isolates Admin (:3200) cookies from Storefront (:3100)', () => {
    const prevAdminPort = process.env.ADMIN_PORT;
    process.env.ADMIN_PORT = '3200';
    try {
      const publicCookies = resolvePortalCookieNames({ headers: { host: 'localhost:3100' } });
      expect(publicCookies.accessToken).toBe(SECURITY_CONSTANTS.accessTokenCookieName);

      const adminHostCookies = resolvePortalCookieNames({ headers: { host: 'localhost:3200' } });
      expect(adminHostCookies.accessToken).toBe('sunbun_admin_access');
      expect(adminHostCookies.refreshToken).toBe('sunbun_admin_refresh');
      expect(adminHostCookies.csrf).toBe('sunbun_admin_csrf');

      const forwardedAdminCookies = resolvePortalCookieNames({
        headers: { 'x-forwarded-host': '127.0.0.1:3200' },
      });
      expect(forwardedAdminCookies.accessToken).toBe('sunbun_admin_access');
    } finally {
      process.env.ADMIN_PORT = prevAdminPort;
    }
  });
});
