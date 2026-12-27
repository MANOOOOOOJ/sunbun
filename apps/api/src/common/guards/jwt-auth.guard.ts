import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../../modules/auth/token.service';
import { resolvePortalCookieNames } from '../utils/portal-cookies.util';
import {
  AuthenticatedPrincipal,
  IS_OPTIONAL_AUTH_KEY,
  IS_PUBLIC_KEY,
} from '../decorators/auth.decorators';

/**
 * Validates JWT access tokens supplied via HTTP-only cookies or Authorization Bearer headers,
 * verifying the backing user and active session have not been deleted or revoked.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isOptionalAuth = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_OPTIONAL_AUTH_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedPrincipal }>();

    const token = this.extractToken(request);

    if (isPublic && !isOptionalAuth) {
      return true;
    }

    if (!token) {
      if (isOptionalAuth || isPublic) {
        return true;
      }
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required.',
      });
    }

    let payload;
    try {
      payload = this.tokenService.verifyAccessToken(token);
    } catch (error) {
      if (isOptionalAuth || isPublic) {
        return true;
      }
      throw error;
    }

    const [user, session] = await Promise.all([
      this.prisma.user.findFirst({
        where: { id: payload.sub, deletedAt: null },
        select: {
          id: true,
          email: true,
          role: true,
          totpEnabled: true,
          lockedUntil: true,
        },
      }),
      this.prisma.session.findFirst({
        where: {
          id: payload.sessionId,
          userId: payload.sub,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      }),
    ]);

    if (!user || !session) {
      if (isOptionalAuth) {
        return true;
      }
      throw new UnauthorizedException({
        code: 'SESSION_INVALID',
        message: 'Your session has expired or was revoked.',
      });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      if (isOptionalAuth) {
        return true;
      }
      throw new UnauthorizedException({
        code: 'ACCOUNT_LOCKED',
        message: 'Account temporarily locked.',
      });
    }

    request.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      totpEnabled: user.totpEnabled,
      sessionId: session.id,
    };

    return true;
  }

  private extractToken(request: Request): string | null {
    const cookies = (request.cookies ?? {}) as Record<string, string | undefined>;
    const cookieNames = resolvePortalCookieNames(request);
    const cookieToken = cookies[cookieNames.accessToken];
    if (typeof cookieToken === 'string' && cookieToken.trim()) {
      return cookieToken.trim();
    }

    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim() || null;
    }

    return null;
  }
}
