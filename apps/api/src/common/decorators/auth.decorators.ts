import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { UserRole } from '@sunbun/shared';
import { Request } from 'express';

export const IS_PUBLIC_KEY = 'sunbun:isPublic';
export const IS_OPTIONAL_AUTH_KEY = 'sunbun:isOptionalAuth';
export const ROLES_KEY = 'sunbun:roles';
export const REQUIRE_2FA_KEY = 'sunbun:require2fa';
export const RATE_LIMIT_KEY = 'sunbun:rateLimit';

export interface AuthenticatedPrincipal {
  id: string;
  email: string;
  role: UserRole;
  totpEnabled: boolean;
  sessionId?: string;
}

export interface RateLimitOptions {
  keyPrefix: string;
  limit: number;
  windowSeconds: number;
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const RequireTwoFactor = () => SetMetadata(REQUIRE_2FA_KEY, true);

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrincipal => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedPrincipal }>();
    if (!request.user) {
      throw new Error('CurrentUser decorator requires JwtAuthGuard');
    }
    return request.user;
  },
);
