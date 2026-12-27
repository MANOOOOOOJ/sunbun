import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AdminFirstSetupDto,
  AdminSetupStatusDto,
  AuthProvidersStatus,
  AuthSessionResponse,
  AuthUserDto,
  DisableTotpDto,
  ForgotPasswordDto,
  LoginDto,
  MfaChallengeDto,
  MfaChallengeResponse,
  RegisterDto,
  ResetPasswordDto,
  SECURITY_CONSTANTS,
  TotpSetupResponse,
} from '@sunbun/shared';
import { User } from '@prisma/client';
import argon2 from 'argon2';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  generateOpaqueToken,
  sha256Hex,
  timingSafeEqualStrings,
} from '../../common/crypto/encryption.util';
import {
  buildOtpAuthUrl,
  generateTotpSecret,
  verifyTotpToken,
} from '../../common/crypto/totp.util';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { TurnstileService } from '../../common/security/turnstile.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { EmailService } from '../email/email.service';
import { TelegramService } from '../telegram/telegram.service';
import { getConfiguredOwnerAdminEmails, isConfiguredOwnerAdminEmail } from './owner-admin.util';
import { TokenService } from './token.service';

export interface AuthTokenBundle {
  sessionResponse: AuthSessionResponse;
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleUserInfoResponse {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

@Injectable()
export class AuthService {
  private dummyPasswordHashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly tokenService: TokenService,
    private readonly turnstile: TurnstileService,
    private readonly emailService: EmailService,
    private readonly audit: AuditService,
    @Optional() private readonly telegram?: TelegramService,
    @Optional() private readonly connectivity?: ConnectivityService,
  ) {}

  isGoogleOAuthConfigured(): boolean {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    return Boolean(
      clientId &&
        clientSecret &&
        !clientId.includes('CHANGE_ME') &&
        !clientSecret.includes('CHANGE_ME'),
    );
  }

  getAuthProvidersStatus(): AuthProvidersStatus {
    const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
    return {
      googleEnabled: this.isGoogleOAuthConfigured(),
      turnstileEnabled: Boolean(turnstileSecret && !turnstileSecret.includes('CHANGE_ME')),
      databaseEngine: this.prisma.getDatabaseEngine(),
    };
  }

  private getDataEncryptionKey(): string {
    const key = process.env.DATA_ENCRYPTION_KEY?.trim();
    if (!key || !/^[0-9a-fA-F]{64}$/.test(key) || key.includes('CHANGE_ME')) {
      throw new InternalServerErrorException('Data encryption key is not configured');
    }
    return key;
  }

  private getDummyPasswordHash(): Promise<string> {
    if (!this.dummyPasswordHashPromise) {
      this.dummyPasswordHashPromise = argon2.hash(
        crypto.randomBytes(32).toString('hex'),
        ARGON2_OPTIONS,
      );
    }
    return this.dummyPasswordHashPromise;
  }

  toAuthUserDto(user: Pick<User, 'id' | 'email' | 'fullName' | 'role' | 'emailVerifiedAt' | 'totpEnabled' | 'consentMarketing' | 'createdAt'>): AuthUserDto {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      emailVerified: Boolean(user.emailVerifiedAt),
      totpEnabled: user.totpEnabled,
      consentMarketing: user.consentMarketing,
      createdAt: user.createdAt.toISOString(),
    };
  }

  async register(
    dto: RegisterDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle> {
    await this.turnstile.verifyToken(dto.turnstileToken, ipAddress);

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true, deletedAt: true },
    });

    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await argon2.hash(dto.password, ARGON2_OPTIONS);
    const rawVerifyToken = generateOpaqueToken(32);
    const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        fullName: dto.fullName,
        passwordHash,
        emailVerificationTokenHash: sha256Hex(rawVerifyToken),
        emailVerificationExpiresAt: verifyExpires,
        consentMarketing: dto.consentMarketing,
        consentDpdpAcceptedAt: new Date(),
      },
    });

    const appUrl = process.env.APP_URL ?? 'http://localhost:3100';
    const verifyUrl = `${appUrl}/auth/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    await this.emailService.sendVerificationEmail(user.email, user.fullName, verifyUrl);

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return this.createSessionBundle(user, ipAddress, userAgent);
  }

  async login(
    dto: LoginDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle | MfaChallengeResponse> {
    await this.turnstile.verifyToken(dto.turnstileToken, ipAddress);

    const user = await this.prisma.user.findFirst({
      where: { email: dto.email, deletedAt: null },
    });

    if (!user || !user.passwordHash) {
      // Equalize timing even when the account does not exist or uses OAuth only
      const dummy = await this.getDummyPasswordHash();
      await argon2.verify(dummy, dto.password).catch(() => false);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const remainingMinutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: `Account locked after repeated failed attempts. Try again in ${remainingMinutes} minute(s).`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      await this.recordFailedLogin(user, ipAddress, userAgent);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (user.totpEnabled) {
      if (!dto.totpCode) {
        return {
          requiresTwoFactor: true,
          mfaToken: this.tokenService.signMfaChallengeToken(user.id),
        };
      }
      await this.assertValidUserTotp(user, dto.totpCode, ipAddress, userAgent);
    }

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return this.createSessionBundle(user, ipAddress, userAgent);
  }

  async verifyMfaChallenge(
    dto: MfaChallengeDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle> {
    const payload = this.tokenService.verifyMfaChallengeToken(dto.mfaToken);

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
    });

    if (!user || !user.totpEnabled || !user.totpSecretEncrypted) {
      throw new UnauthorizedException({
        code: 'MFA_INVALID',
        message: 'Two-factor authentication is not active for this account.',
      });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: 'Account temporarily locked. Please wait before retrying.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.assertValidUserTotp(user, dto.totpCode, ipAddress, userAgent);

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_2FA',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return this.createSessionBundle(user, ipAddress, userAgent);
  }

  async refreshSession(
    rawRefreshToken: string | undefined,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_MISSING',
        message: 'Refresh token missing.',
      });
    }

    const payload = this.tokenService.verifyRefreshToken(rawRefreshToken);
    const tokenHash = sha256Hex(rawRefreshToken);

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: { user: true },
    });

    if (!session || session.user.deletedAt) {
      throw new UnauthorizedException({
        code: 'SESSION_NOT_FOUND',
        message: 'Session invalid. Please sign in again.',
      });
    }

    // Reuse detection: if an already-revoked refresh token is presented, revoke the entire family
    if (session.revokedAt !== null || !timingSafeEqualStrings(session.refreshTokenHash, tokenHash)) {
      await this.prisma.session.updateMany({
        where: { tokenFamilyId: session.tokenFamilyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.audit.log({
        actorUserId: session.userId,
        actorEmail: session.user.email,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        entityType: 'Session',
        entityId: session.id,
        ipAddress,
        userAgent,
      });

      throw new UnauthorizedException({
        code: 'SESSION_COMPROMISED',
        message: 'Session invalidated for security. Please sign in again.',
      });
    }

    if (session.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Session expired. Please sign in again.',
      });
    }

    const newSessionId = crypto.randomUUID();
    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const nextRefreshToken = this.tokenService.signRefreshToken({
      sub: session.user.id,
      sessionId: newSessionId,
      familyId: session.tokenFamilyId,
      jti,
    });

    await this.prisma.$transaction([
      this.prisma.session.create({
        data: {
          id: newSessionId,
          userId: session.user.id,
          refreshTokenHash: sha256Hex(nextRefreshToken),
          tokenFamilyId: session.tokenFamilyId,
          userAgent,
          ipAddress,
          expiresAt,
        },
      }),
      this.prisma.session.update({
        where: { id: session.id },
        data: {
          revokedAt: new Date(),
          replacedBySessionId: newSessionId,
        },
      }),
    ]);

    const accessToken = this.tokenService.signAccessToken({
      sub: session.user.id,
      email: session.user.email,
      role: session.user.role,
      totpEnabled: session.user.totpEnabled,
      sessionId: newSessionId,
    });
    const csrfToken = this.tokenService.generateCsrfToken();

    return {
      sessionResponse: {
        requiresTwoFactor: false,
        user: this.toAuthUserDto(session.user),
        csrfToken,
      },
      accessToken,
      refreshToken: nextRefreshToken,
      csrfToken,
    };
  }

  async logout(
    rawRefreshToken: string | undefined,
    user: AuthenticatedPrincipal | undefined,
    ipAddress: string,
    userAgent: string,
  ): Promise<void> {
    let actorId = user?.id ?? null;
    let actorEmail = user?.email ?? null;
    let sessionId = user?.sessionId ?? null;

    if (rawRefreshToken) {
      const tokenHash = sha256Hex(rawRefreshToken);
      const session = await this.prisma.session.findUnique({
        where: { refreshTokenHash: tokenHash },
        include: { user: { select: { id: true, email: true } } },
      });
      if (session) {
        actorId = actorId ?? session.user.id;
        actorEmail = actorEmail ?? session.user.email;
        sessionId = sessionId ?? session.id;
        if (!session.revokedAt) {
          await this.prisma.session.update({
            where: { id: session.id },
            data: { revokedAt: new Date() },
          });
        }
      }
    } else if (user?.sessionId) {
      await this.prisma.session.updateMany({
        where: { id: user.sessionId, userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    if (actorId) {
      await this.audit.log({
        actorUserId: actorId,
        actorEmail,
        action: 'AUTH_LOGOUT',
        entityType: 'Session',
        entityId: sessionId,
        ipAddress,
        userAgent,
      });
    }
  }

  async verifyEmail(rawToken: string): Promise<{ message: string }> {
    const tokenHash = sha256Hex(rawToken);
    const user = await this.prisma.user.findFirst({
      where: {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: { gt: new Date() },
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!user) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Verification link is invalid or has expired.',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifiedAt: new Date(),
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
      },
    });

    return { message: 'Email address verified successfully.' };
  }

  async resendVerification(email: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true, email: true, fullName: true, emailVerifiedAt: true },
    });

    if (user && !user.emailVerifiedAt) {
      const rawToken = generateOpaqueToken(32);
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerificationTokenHash: sha256Hex(rawToken),
          emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      const appUrl = process.env.APP_URL ?? 'http://localhost:3100';
      const verifyUrl = `${appUrl}/auth/verify-email?token=${encodeURIComponent(rawToken)}`;
      await this.emailService.sendVerificationEmail(user.email, user.fullName, verifyUrl);
    }

    // Always return generic response to prevent account enumeration
    return { message: 'If that account requires verification, a link has been sent.' };
  }

  async forgotPassword(dto: ForgotPasswordDto, ipAddress: string): Promise<{ message: string }> {
    await this.turnstile.verifyToken(dto.turnstileToken, ipAddress);

    const user = await this.prisma.user.findFirst({
      where: { email: dto.email, deletedAt: null },
      select: { id: true, email: true, fullName: true },
    });

    if (user) {
      const rawResetToken = generateOpaqueToken(32);
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetTokenHash: sha256Hex(rawResetToken),
          passwordResetExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });

      const appUrl = process.env.APP_URL ?? 'http://localhost:3100';
      const resetUrl = `${appUrl}/auth/reset-password?token=${encodeURIComponent(rawResetToken)}`;
      await this.emailService.sendPasswordResetEmail(user.email, user.fullName, resetUrl);
    }

    return { message: 'If an account matches that email, a password reset link has been sent.' };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<{ message: string }> {
    const tokenHash = sha256Hex(dto.token);
    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { gt: new Date() },
        deletedAt: null,
      },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'Password reset link is invalid or has expired.',
      });
    }

    const passwordHash = await argon2.hash(dto.newPassword, ARGON2_OPTIONS);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      // Revoke all existing sessions whenever a password is reset
      this.prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_RESET',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return { message: 'Password updated successfully. Please sign in with your new password.' };
  }

  async setupTotp(userId: string): Promise<TotpSetupResponse> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, totpEnabled: true },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const secret = generateTotpSecret();
    const encryptedSecret = encryptSensitiveField(secret, this.getDataEncryptionKey());
    const issuer = process.env.TOTP_ISSUER || 'Sunbun';
    const otpauthUrl = buildOtpAuthUrl(issuer, user.email, secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        totpSecretEncrypted: encryptedSecret,
        // Keep totpEnabled untouched until verified via /auth/2fa/enable
      },
    });

    return {
      otpauthUrl,
      qrCodeDataUrl,
      manualEntryKey: secret,
    };
  }

  async enableTotp(
    userId: string,
    totpCode: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user || !user.totpSecretEncrypted) {
      throw new BadRequestException({
        code: 'TOTP_NOT_INITIALIZED',
        message: 'Initialize two-factor setup before enabling it.',
      });
    }

    const secret = decryptSensitiveField(user.totpSecretEncrypted, this.getDataEncryptionKey());
    if (!verifyTotpToken(secret, totpCode)) {
      throw new BadRequestException({
        code: 'INVALID_TOTP_CODE',
        message: 'Invalid authenticator code.',
      });
    }

    await this.consumeTotpReplayGuard(user.id, totpCode);

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { totpEnabled: true },
    });

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_2FA_ENABLED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return this.createSessionBundle(updatedUser, ipAddress, userAgent);
  }

  async disableTotp(
    userId: string,
    dto: DisableTotpDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<{ totpEnabled: false }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.role === 'ADMIN') {
      throw new ForbiddenException({
        code: 'ADMIN_2FA_MANDATORY',
        message: 'Administrators cannot disable mandatory two-factor authentication.',
      });
    }

    if (!user.passwordHash || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException({
        code: 'INVALID_PASSWORD',
        message: 'Current password is incorrect.',
      });
    }

    if (!user.totpEnabled || !user.totpSecretEncrypted) {
      throw new BadRequestException({
        code: 'TOTP_NOT_ENABLED',
        message: 'Two-factor authentication is not enabled.',
      });
    }

    const secret = decryptSensitiveField(user.totpSecretEncrypted, this.getDataEncryptionKey());
    if (!verifyTotpToken(secret, dto.totpCode)) {
      throw new BadRequestException({
        code: 'INVALID_TOTP_CODE',
        message: 'Invalid authenticator code.',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { totpEnabled: false, totpSecretEncrypted: null },
    });

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_2FA_DISABLED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return { totpEnabled: false };
  }

  async getMe(userId: string): Promise<AuthUserDto> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.toAuthUserDto(user);
  }

  async createGoogleAuthorizationUrl(): Promise<{ redirectUrl: string; state: string }> {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const callbackUrl =
      process.env.GOOGLE_CALLBACK_URL?.trim() || 'http://localhost:4100/api/v1/auth/google/callback';

    if (!this.isGoogleOAuthConfigured() || !clientId || !clientSecret) {
      throw new ServiceUnavailableException({
        code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
        message: 'Google Sign-In is not configured for this environment.',
      });
    }

    const state = generateOpaqueToken(24);
    await this.redis.set(`oauth:google:state:${state}`, '1', 300);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });

    return {
      redirectUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      state,
    };
  }

  async handleGoogleCallback(
    code: string | undefined,
    state: string | undefined,
    cookieState: string | undefined,
    ipAddress: string,
    userAgent: string,
  ): Promise<{ bundle: AuthTokenBundle; frontendRedirectUrl: string }> {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const callbackUrl =
      process.env.GOOGLE_CALLBACK_URL?.trim() || 'http://localhost:4100/api/v1/auth/google/callback';

    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException('Google OAuth is not configured');
    }

    if (!code || !state || !cookieState || !timingSafeEqualStrings(state, cookieState)) {
      throw new UnauthorizedException('Invalid OAuth state');
    }

    const storedState = await this.redis.get(`oauth:google:state:${state}`);
    if (!storedState) {
      throw new UnauthorizedException('Expired OAuth state');
    }
    await this.redis.del(`oauth:google:state:${state}`);

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const tokenJson = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new UnauthorizedException('Failed to authenticate with Google');
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const profile = (await profileRes.json()) as GoogleUserInfoResponse;

    if (!profileRes.ok || !profile.sub || !profile.email || !profile.email_verified) {
      throw new UnauthorizedException('Google account email is missing or unverified');
    }

    const normalizedEmail = profile.email.trim().toLowerCase();
    const isOwnerAdmin = isConfiguredOwnerAdminEmail(normalizedEmail);
    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.sub }, { email: normalizedEmail }],
      },
    });

    if (user?.deletedAt) {
      throw new UnauthorizedException('This account has been deleted');
    }

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          fullName: profile.name?.trim() || normalizedEmail.split('@')[0] || 'Sunbun Member',
          role: isOwnerAdmin ? 'ADMIN' : 'CUSTOMER',
          googleId: profile.sub,
          emailVerifiedAt: new Date(),
          consentDpdpAcceptedAt: new Date(),
        },
      });
    } else if (!user.googleId || !user.emailVerifiedAt || (isOwnerAdmin && user.role !== 'ADMIN')) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId ?? profile.sub,
          role: isOwnerAdmin ? 'ADMIN' : user.role,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
      });
    }

    await this.audit.log({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_GOOGLE_OAUTH',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    const bundle = await this.createSessionBundle(user, ipAddress, userAgent);
    const appUrl = process.env.APP_URL ?? 'http://localhost:3100';

    return {
      bundle,
      frontendRedirectUrl: `${appUrl}/auth/callback?status=success`,
    };
  }

  private async createSessionBundle(
    user: User,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle> {
    const sessionId = crypto.randomUUID();
    const familyId = crypto.randomUUID();
    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const refreshToken = this.tokenService.signRefreshToken({
      sub: user.id,
      sessionId,
      familyId,
      jti,
    });

    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: sha256Hex(refreshToken),
        tokenFamilyId: familyId,
        userAgent,
        ipAddress,
        expiresAt,
      },
    });

    const accessToken = this.tokenService.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      totpEnabled: user.totpEnabled,
      sessionId,
    });
    const csrfToken = this.tokenService.generateCsrfToken();

    return {
      sessionResponse: {
        requiresTwoFactor: false,
        user: this.toAuthUserDto(user),
        csrfToken,
      },
      accessToken,
      refreshToken,
      csrfToken,
    };
  }

  private async recordFailedLogin(user: User, ipAddress: string, userAgent: string): Promise<void> {
    const nextFailures = user.failedLoginAttempts + 1;
    const shouldLock = nextFailures >= SECURITY_CONSTANTS.maxFailedLoginAttempts;
    const lockedUntil = shouldLock
      ? new Date(Date.now() + SECURITY_CONSTANTS.loginLockoutMinutes * 60 * 1000)
      : null;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: nextFailures,
        lockedUntil,
      },
    });

    if (shouldLock) {
      await this.audit.log({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'AUTH_ACCOUNT_LOCKED',
        entityType: 'User',
        entityId: user.id,
        ipAddress,
        userAgent,
        afterState: { failedLoginAttempts: nextFailures, lockedUntil: lockedUntil?.toISOString() },
      });

      void this.telegram
        ?.notifyAdmin(
          `<b>Security Alert: Account Locked</b>\nFailed attempts: ${nextFailures}\nIP: <code>${ipAddress}</code>`,
        )
        .catch(() => undefined);

      void this.connectivity
        ?.notifySecurityEvent(
          'Brute-Force Account Lockout',
          `Account temporarily locked after ${nextFailures} failed login attempts from IP ${ipAddress}.`,
        )
        .catch(() => undefined);
    }
  }

  private async assertValidUserTotp(
    user: User,
    totpCode: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<void> {
    if (!user.totpSecretEncrypted) {
      throw new UnauthorizedException('Two-factor configuration missing');
    }

    const secret = decryptSensitiveField(user.totpSecretEncrypted, this.getDataEncryptionKey());
    if (!verifyTotpToken(secret, totpCode)) {
      await this.recordFailedLogin(user, ipAddress, userAgent);
      throw new UnauthorizedException({
        code: 'INVALID_TOTP_CODE',
        message: 'Invalid two-factor authentication code.',
      });
    }

    await this.consumeTotpReplayGuard(user.id, totpCode);
  }

  private async consumeTotpReplayGuard(userId: string, totpCode: string): Promise<void> {
    const replayKey = `totp:used:${userId}:${totpCode}`;
    const alreadyUsed = await this.redis.get(replayKey);
    if (alreadyUsed) {
      throw new UnauthorizedException({
        code: 'TOTP_CODE_ALREADY_USED',
        message: 'This authenticator code was already used. Wait for the next code.',
      });
    }
    await this.redis.set(replayKey, '1', 60);
  }

  isAdminTwoFactorRequired(): boolean {
    return !(process.env.NODE_ENV === 'development' && process.env.ADMIN_REQUIRE_2FA === 'false');
  }

  async getAdminSetupStatus(): Promise<AdminSetupStatusDto> {
    const adminTwoFactorRequired = this.isAdminTwoFactorRequired();
    const ownerEmails = getConfiguredOwnerAdminEmails();

    if (
      ownerEmails.length === 0 ||
      process.env.NODE_ENV === 'production' ||
      process.env.NODE_ENV === 'staging'
    ) {
      return { setupRequired: false, ownerEmail: null, adminTwoFactorRequired };
    }

    const initializedLogs = await this.prisma.auditLog.findMany({
      where: {
        action: 'ADMIN_OWNER_PASSWORD_INITIALIZED',
        actorEmail: { in: ownerEmails },
      },
      select: { actorEmail: true },
    });
    const initializedSet = new Set(
      initializedLogs.map((l) => (l.actorEmail ?? '').trim().toLowerCase()).filter(Boolean),
    );
    const pendingEmails = ownerEmails.filter((email) => !initializedSet.has(email));

    return {
      setupRequired: pendingEmails.length > 0,
      ownerEmail: pendingEmails[0] ?? null,
      ownerEmails: pendingEmails,
      adminTwoFactorRequired,
    };
  }

  async completeAdminFirstSetup(
    dto: AdminFirstSetupDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<AuthTokenBundle> {
    let authorizedViaProductionSetupKey = false;
    if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
      const configuredSetupKey = process.env.OWNER_ADMIN_SETUP_KEY?.trim();
      const providedSetupKey = dto.setupKey?.trim();
      const hasValidKey =
        Boolean(configuredSetupKey && configuredSetupKey.length >= 16 && providedSetupKey) &&
        timingSafeEqualStrings(sha256Hex(providedSetupKey!), sha256Hex(configuredSetupKey!));
      if (!hasValidKey) {
        throw new ForbiddenException('First-time browser setup is disabled in production.');
      }
      authorizedViaProductionSetupKey = true;
    }

    const targetEmail = dto.email.trim().toLowerCase();
    const ownerEmails = getConfiguredOwnerAdminEmails();
    if (ownerEmails.length === 0 || !ownerEmails.includes(targetEmail)) {
      throw new ForbiddenException({
        code: 'OWNER_ADMIN_MISMATCH',
        message: 'Only the configured owner admin email can initialize Admin Panel access.',
      });
    }

    if (!authorizedViaProductionSetupKey) {
      const alreadyInitialized = await this.prisma.auditLog.findFirst({
        where: {
          action: 'ADMIN_OWNER_PASSWORD_INITIALIZED',
          actorEmail: targetEmail,
        },
        select: { id: true },
      });
      if (alreadyInitialized) {
        throw new ConflictException({
          code: 'ADMIN_ALREADY_INITIALIZED',
          message: 'Owner admin password is already set. Sign in with your password.',
        });
      }
    }

    const passwordHash = await argon2.hash(dto.password, ARGON2_OPTIONS);
    const now = new Date();
    const existing = await this.prisma.user.findFirst({
      where: { email: targetEmail, deletedAt: null },
    });

    const adminUser = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            role: 'ADMIN',
            passwordHash,
            emailVerifiedAt: existing.emailVerifiedAt ?? now,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        })
      : await this.prisma.user.create({
          data: {
            email: targetEmail,
            fullName: 'Sunbun Admin',
            passwordHash,
            role: 'ADMIN',
            emailVerifiedAt: now,
            consentMarketing: false,
            consentDpdpAcceptedAt: now,
          },
        });

    await this.audit.log({
      actorUserId: adminUser.id,
      actorEmail: adminUser.email,
      action: 'ADMIN_OWNER_PASSWORD_INITIALIZED',
      entityType: 'User',
      entityId: adminUser.id,
      ipAddress,
      userAgent,
    });

    return this.createSessionBundle(adminUser, ipAddress, userAgent);
  }
}
