import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminFirstSetupDto,
  adminFirstSetupSchema,
  AdminSetupStatusDto,
  ApiSuccessResponse,
  AuthProvidersStatus,
  AuthSessionResponse,
  AuthUserDto,
  DisableTotpDto,
  disableTotpSchema,
  EnableTotpDto,
  enableTotpSchema,
  ForgotPasswordDto,
  forgotPasswordSchema,
  LoginDto,
  loginSchema,
  MfaChallengeDto,
  mfaChallengeSchema,
  MfaChallengeResponse,
  RegisterDto,
  registerSchema,
  ResendVerificationDto,
  resendVerificationSchema,
  ResetPasswordDto,
  resetPasswordSchema,
  TotpSetupResponse,
  VerifyEmailDto,
  verifyEmailSchema,
} from '@sunbun/shared';
import { Request, Response } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  OptionalAuth,
  Public,
  RateLimit,
} from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { resolvePortalCookieNames } from '../../common/utils/portal-cookies.util';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

const OAUTH_STATE_COOKIE = 'sunbun_oauth_state';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
  ) {}

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Issue a fresh CSRF double-submit token cookie' })
  getCsrf(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): ApiSuccessResponse<{ csrfToken: string }> {
    const csrfToken = this.tokenService.generateCsrfToken();
    this.tokenService.setCsrfCookieOnly(res, csrfToken, req);
    return { success: true, data: { csrfToken } };
  }

  @Public()
  @Get('providers')
  @ApiOperation({ summary: 'Inspect enabled auth providers and active database engine' })
  getProviders(): ApiSuccessResponse<AuthProvidersStatus> {
    return { success: true, data: this.authService.getAuthProvidersStatus() };
  }

  @Public()
  @Post('register')
  @RateLimit({ keyPrefix: 'auth:register', limit: 10, windowSeconds: 900 })
  @ApiOperation({ summary: 'Register a new customer account with Argon2id & email verification' })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<AuthSessionResponse>> {
    const bundle = await this.authService.register(
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    this.tokenService.setAuthCookies(res, bundle, req);
    return { success: true, data: bundle.sessionResponse };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:login', limit: 15, windowSeconds: 300 })
  @ApiOperation({ summary: 'Authenticate with email/password (+ optional TOTP or MFA challenge)' })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<AuthSessionResponse | MfaChallengeResponse>> {
    const result = await this.authService.login(
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );

    if ('requiresTwoFactor' in result && result.requiresTwoFactor) {
      return { success: true, data: result };
    }

    const bundle = result as Awaited<ReturnType<AuthService['register']>>;
    this.tokenService.setAuthCookies(res, bundle, req);
    return { success: true, data: bundle.sessionResponse };
  }

  @Public()
  @Post('2fa/challenge')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:mfa', limit: 10, windowSeconds: 300 })
  @ApiOperation({ summary: 'Complete login by verifying TOTP 2FA challenge token' })
  async verifyMfaChallenge(
    @Body(new ZodValidationPipe(mfaChallengeSchema)) dto: MfaChallengeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<AuthSessionResponse>> {
    const bundle = await this.authService.verifyMfaChallenge(
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    this.tokenService.setAuthCookies(res, bundle, req);
    return { success: true, data: bundle.sessionResponse };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:refresh', limit: 30, windowSeconds: 300 })
  @ApiOperation({ summary: 'Rotate HTTP-only refresh token and issue a fresh access token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<AuthSessionResponse>> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const cookieNames = resolvePortalCookieNames(req);
    const rawRefresh = cookies[cookieNames.refreshToken];

    try {
      const bundle = await this.authService.refreshSession(
        rawRefresh,
        extractClientIp(req),
        extractUserAgent(req),
      );
      this.tokenService.setAuthCookies(res, bundle, req);
      return { success: true, data: bundle.sessionResponse };
    } catch (error) {
      this.tokenService.clearAuthCookies(res, req);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active refresh session and clear authentication cookies' })
  async logout(
    @Req() req: Request & { user?: AuthenticatedPrincipal },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<{ loggedOut: true }>> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const cookieNames = resolvePortalCookieNames(req);
    const rawRefresh = cookies[cookieNames.refreshToken];

    await this.authService.logout(
      rawRefresh,
      req.user,
      extractClientIp(req),
      extractUserAgent(req),
    );
    this.tokenService.clearAuthCookies(res, req);
    return { success: true, data: { loggedOut: true } };
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:verify-email', limit: 15, windowSeconds: 900 })
  @ApiOperation({ summary: 'Verify account email address with single-use token' })
  async verifyEmail(
    @Body(new ZodValidationPipe(verifyEmailSchema)) dto: VerifyEmailDto,
  ): Promise<ApiSuccessResponse<{ message: string }>> {
    const data = await this.authService.verifyEmail(dto.token);
    return { success: true, data };
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:resend-verify', limit: 5, windowSeconds: 900 })
  @ApiOperation({ summary: 'Resend verification email (anti-enumeration safe)' })
  async resendVerification(
    @Body(new ZodValidationPipe(resendVerificationSchema)) dto: ResendVerificationDto,
  ): Promise<ApiSuccessResponse<{ message: string }>> {
    const data = await this.authService.resendVerification(dto.email);
    return { success: true, data };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:forgot', limit: 5, windowSeconds: 900 })
  @ApiOperation({ summary: 'Send password reset email (anti-enumeration safe)' })
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: ForgotPasswordDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ message: string }>> {
    const data = await this.authService.forgotPassword(dto, extractClientIp(req));
    return { success: true, data };
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:reset', limit: 10, windowSeconds: 900 })
  @ApiOperation({ summary: 'Complete password reset and revoke all active sessions' })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ message: string }>> {
    const data = await this.authService.resetPassword(
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    return { success: true, data };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user summary' })
  async getMe(@CurrentUser() user: AuthenticatedPrincipal): Promise<ApiSuccessResponse<AuthUserDto>> {
    const data = await this.authService.getMe(user.id);
    return { success: true, data };
  }

  @Public()
  @Get('admin-setup/status')
  @ApiOperation({ summary: 'Check if first-time owner admin password setup is pending in dev' })
  async getAdminSetupStatus(): Promise<ApiSuccessResponse<AdminSetupStatusDto>> {
    const data = await this.authService.getAdminSetupStatus();
    return { success: true, data };
  }

  @Public()
  @Post('admin-setup')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'auth:admin-setup', limit: 10, windowSeconds: 900 })
  @ApiOperation({ summary: 'Initialize first-time password for configured owner admin email' })
  async completeAdminFirstSetup(
    @Body(new ZodValidationPipe(adminFirstSetupSchema)) dto: AdminFirstSetupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<AuthSessionResponse>> {
    const bundle = await this.authService.completeAdminFirstSetup(
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    this.tokenService.setAuthCookies(res, bundle, req);
    return { success: true, data: bundle.sessionResponse };
  }

  @Public()
  @OptionalAuth()
  @Get('session')
  @ApiOperation({ summary: 'Inspect optional active session state without 401 console errors' })
  async getSession(
    @Req() req: Request & { user?: AuthenticatedPrincipal },
  ): Promise<
    ApiSuccessResponse<{
      authenticated: boolean;
      user: AuthUserDto | null;
      canRefresh: boolean;
      adminTwoFactorRequired: boolean;
    }>
  > {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const cookieNames = resolvePortalCookieNames(req);
    const canRefresh = Boolean(cookies[cookieNames.refreshToken]);
    const adminTwoFactorRequired = this.authService.isAdminTwoFactorRequired();
    if (!req.user) {
      return {
        success: true,
        data: { authenticated: false, user: null, canRefresh, adminTwoFactorRequired },
      };
    }
    try {
      const user = await this.authService.getMe(req.user.id);
      return {
        success: true,
        data: { authenticated: true, user, canRefresh, adminTwoFactorRequired },
      };
    } catch {
      return {
        success: true,
        data: { authenticated: false, user: null, canRefresh: false, adminTwoFactorRequired },
      };
    }
  }

  @Post('2fa/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate encrypted TOTP 2FA secret and authenticator QR code' })
  async setupTotp(
    @CurrentUser() user: AuthenticatedPrincipal,
  ): Promise<ApiSuccessResponse<TotpSetupResponse>> {
    const data = await this.authService.setupTotp(user.id);
    return { success: true, data };
  }

  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Confirm TOTP code and activate 2FA on account' })
  async enableTotp(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(enableTotpSchema)) dto: EnableTotpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<AuthSessionResponse>> {
    const bundle = await this.authService.enableTotp(
      user.id,
      dto.totpCode,
      extractClientIp(req),
      extractUserAgent(req),
    );
    this.tokenService.setAuthCookies(res, bundle, req);
    return { success: true, data: bundle.sessionResponse };
  }

  @Post('2fa/disable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable TOTP 2FA (blocked for ADMIN accounts)' })
  async disableTotp(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body(new ZodValidationPipe(disableTotpSchema)) dto: DisableTotpDto,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ totpEnabled: false }>> {
    const data = await this.authService.disableTotp(
      user.id,
      dto,
      extractClientIp(req),
      extractUserAgent(req),
    );
    return { success: true, data };
  }

  @Public()
  @Get('google')
  @ApiOperation({ summary: 'Initiate Google OAuth 2.0 login flow' })
  async googleLogin(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (!this.authService.isGoogleOAuthConfigured()) {
      const appUrl = this.resolveFrontendOrigin(req);
      res.redirect(`${appUrl}/auth/login?oauth=google_unconfigured`);
      return;
    }

    const { redirectUrl, state } = await this.authService.createGoogleAuthorizationUrl();
    res.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax', // Required for OAuth top-level cross-site callback redirect
      secure: process.env.COOKIE_SECURE === 'true',
      maxAge: 5 * 60 * 1000,
      path: '/',
    });
    res.redirect(redirectUrl);
  }

  private resolveFrontendOrigin(req: Request): string {
    const configured = (process.env.APP_URL || 'http://localhost:3100').replace(/\/+$/, '');
    if (process.env.NODE_ENV !== 'development') {
      return configured;
    }
    const candidate = req.get('origin') || req.get('referer');
    if (!candidate) {
      return configured;
    }
    try {
      const parsed = new URL(candidate);
      const host = parsed.hostname;
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
      ) {
        return parsed.origin;
      }
    } catch {
      return configured;
    }
    return configured;
  }

  @Public()
  @Get('google/callback')
  @ApiOperation({ summary: 'Complete Google OAuth 2.0 login and set HTTP-only session cookies' })
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const cookieState = cookies[OAUTH_STATE_COOKIE];

    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

    if (oauthError) {
      res.redirect(`${this.resolveFrontendOrigin(req)}/auth/login?oauth=google_cancelled`);
      return;
    }

    const { bundle, frontendRedirectUrl } = await this.authService.handleGoogleCallback(
      code,
      state,
      cookieState,
      extractClientIp(req),
      extractUserAgent(req),
    );

    this.tokenService.setAuthCookies(res, bundle, req);
    res.redirect(frontendRedirectUrl);
  }
}
