import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@sunbun/shared';
import { Request, Response } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import crypto from 'node:crypto';
import { resolvePortalCookieNames } from '../../common/utils/portal-cookies.util';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  totpEnabled: boolean;
  sessionId: string;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  sessionId: string;
  familyId: string;
  jti: string;
  type: 'refresh';
}

export interface MfaChallengePayload {
  sub: string;
  purpose: 'mfa_challenge';
}

/**
 * Manages JWT access/refresh tokens, MFA challenge tokens, HMAC-bound CSRF tokens,
 * and hardened SameSite=Strict HTTP-only cookie attributes.
 */
@Injectable()
export class TokenService {
  constructor(private readonly config: ConfigService) {}

  private getRequiredSecret(envKey: string, label: string): string {
    const val = process.env[envKey]?.trim();
    if (!val || val.includes('CHANGE_ME') || val.length < 32) {
      throw new InternalServerErrorException(`${label} is not properly configured`);
    }
    return val;
  }

  signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
    const secret = this.getRequiredSecret('JWT_ACCESS_SECRET', 'JWT access secret');
    const expiresIn = (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as SignOptions['expiresIn'];

    return jwt.sign({ ...payload, type: 'access' }, secret, {
      algorithm: 'HS256',
      expiresIn,
      issuer: 'sunbun-api',
      audience: 'sunbun-web',
    });
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    const secret = this.getRequiredSecret('JWT_ACCESS_SECRET', 'JWT access secret');
    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: 'sunbun-api',
        audience: 'sunbun-web',
      }) as AccessTokenPayload;
      if (decoded.type !== 'access' || !decoded.sub) {
        throw new Error('Invalid token type');
      }
      return decoded;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: 'Authentication required.',
      });
    }
  }

  signRefreshToken(payload: Omit<RefreshTokenPayload, 'type'>): string {
    const secret = this.getRequiredSecret('JWT_REFRESH_SECRET', 'JWT refresh secret');
    const expiresIn = (process.env.JWT_REFRESH_EXPIRES_IN || '7d') as SignOptions['expiresIn'];

    return jwt.sign({ ...payload, type: 'refresh' }, secret, {
      algorithm: 'HS256',
      expiresIn,
      issuer: 'sunbun-api',
      audience: 'sunbun-auth',
    });
  }

  verifyRefreshToken(token: string): RefreshTokenPayload {
    const secret = this.getRequiredSecret('JWT_REFRESH_SECRET', 'JWT refresh secret');
    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: 'sunbun-api',
        audience: 'sunbun-auth',
      }) as RefreshTokenPayload;
      if (decoded.type !== 'refresh' || !decoded.sub || !decoded.sessionId || !decoded.familyId) {
        throw new Error('Invalid refresh token payload');
      }
      return decoded;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh session expired or invalid.',
      });
    }
  }

  signMfaChallengeToken(userId: string): string {
    const secret = this.getRequiredSecret('JWT_ACCESS_SECRET', 'JWT access secret');
    return jwt.sign({ sub: userId, purpose: 'mfa_challenge' }, secret, {
      algorithm: 'HS256',
      expiresIn: '5m',
      issuer: 'sunbun-api',
      audience: 'sunbun-mfa',
    });
  }

  verifyMfaChallengeToken(token: string): MfaChallengePayload {
    const secret = this.getRequiredSecret('JWT_ACCESS_SECRET', 'JWT access secret');
    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: 'sunbun-api',
        audience: 'sunbun-mfa',
      }) as MfaChallengePayload;
      if (decoded.purpose !== 'mfa_challenge' || !decoded.sub) {
        throw new Error('Invalid MFA token');
      }
      return decoded;
    } catch {
      throw new UnauthorizedException({
        code: 'MFA_CHALLENGE_EXPIRED',
        message: 'Two-factor challenge expired. Please sign in again.',
      });
    }
  }

  generateCsrfToken(): string {
    const csrfSecret = this.getRequiredSecret('CSRF_SECRET', 'CSRF secret');
    const nonce = crypto.randomBytes(16).toString('base64url');
    const signature = crypto.createHmac('sha256', csrfSecret).update(nonce).digest('base64url');
    return `${nonce}.${signature}`;
  }

  setAuthCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string; csrfToken: string },
    req?: Pick<Request, 'headers'>,
  ): void {
    const secure = this.config.get<boolean>('app.cookieSecure', false);
    const domain = this.config.get<string | undefined>('app.cookieDomain');
    const apiPrefix = this.config.get<string>('app.apiPrefix', 'api/v1');
    const cookieNames = resolvePortalCookieNames(req);

    res.cookie(cookieNames.accessToken, tokens.accessToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure,
      domain,
      path: '/',
      maxAge: 15 * 60 * 1000,
    });

    res.cookie(cookieNames.refreshToken, tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure,
      domain,
      path: `/${apiPrefix}/auth`,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.cookie(cookieNames.csrf, tokens.csrfToken, {
      httpOnly: false,
      sameSite: 'strict',
      secure,
      domain,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  setCsrfCookieOnly(
    res: Response,
    csrfToken: string,
    req?: Pick<Request, 'headers'>,
  ): void {
    const secure = this.config.get<boolean>('app.cookieSecure', false);
    const domain = this.config.get<string | undefined>('app.cookieDomain');
    const cookieNames = resolvePortalCookieNames(req);

    res.cookie(cookieNames.csrf, csrfToken, {
      httpOnly: false,
      sameSite: 'strict',
      secure,
      domain,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  clearAuthCookies(res: Response, req?: Pick<Request, 'headers'>): void {
    const secure = this.config.get<boolean>('app.cookieSecure', false);
    const domain = this.config.get<string | undefined>('app.cookieDomain');
    const apiPrefix = this.config.get<string>('app.apiPrefix', 'api/v1');
    const cookieNames = resolvePortalCookieNames(req);

    res.clearCookie(cookieNames.accessToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure,
      domain,
      path: '/',
    });

    res.clearCookie(cookieNames.refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure,
      domain,
      path: `/${apiPrefix}/auth`,
    });

    res.clearCookie(cookieNames.csrf, {
      httpOnly: false,
      sameSite: 'strict',
      secure,
      domain,
      path: '/',
    });
  }
}
