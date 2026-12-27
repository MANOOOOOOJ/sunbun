import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@sunbun/shared';
import { Request } from 'express';
import {
  AuthenticatedPrincipal,
  REQUIRE_2FA_KEY,
  ROLES_KEY,
} from '../decorators/auth.decorators';

/**
 * Enforces Role-Based Access Control (RBAC) and mandatory 2FA on elevated routes (e.g. ADMIN).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requireTwoFactor = this.reflector.getAllAndOverride<boolean | undefined>(
      REQUIRE_2FA_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length && !requireTwoFactor) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedPrincipal }>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Access denied.',
      });
    }

    if (requiredRoles?.length && !requiredRoles.includes(user.role)) {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_ROLE',
        message: 'You do not have permission to perform this action.',
      });
    }

    const skipTwoFactorInLocalDev =
      process.env.NODE_ENV === 'development' && process.env.ADMIN_REQUIRE_2FA === 'false';

    if (requireTwoFactor && !skipTwoFactorInLocalDev && !user.totpEnabled) {
      throw new ForbiddenException({
        code: 'TWO_FACTOR_REQUIRED',
        message: 'Two-factor authentication must be enabled to access this resource.',
      });
    }

    return true;
  }
}
