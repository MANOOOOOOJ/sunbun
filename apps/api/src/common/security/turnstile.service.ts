import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { sanitizeLogValue } from './log-redactor.util';

interface TurnstileVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

/**
 * Verifies Cloudflare Turnstile bot-protection tokens on sensitive public endpoints
 * (register, login, forgot password, contact, reviews).
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private warnedFallback = false;

  async verifyToken(token: string | undefined, remoteIp: string): Promise<void> {
    const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
    const nodeEnv = process.env.NODE_ENV ?? 'development';

    if (!secret) {
      if (nodeEnv === 'production' || nodeEnv === 'staging') {
        if (process.env.TURNSTILE_ALLOW_RATE_LIMIT_FALLBACK === 'true') {
          if (!this.warnedFallback) {
            this.warnedFallback = true;
            this.logger.warn(
              'TURNSTILE_SECRET_KEY not configured; falling back to Redis rate-limiting, CSRF, and account lockout guards.',
            );
          }
          return;
        }
        throw new BadRequestException({
          code: 'BOT_PROTECTION_MISCONFIGURED',
          message: 'Bot verification service unavailable.',
        });
      }
      // In local development/test without Turnstile keys, allow testing cleanly.
      return;
    }

    if (!token) {
      throw new BadRequestException({
        code: 'TURNSTILE_TOKEN_REQUIRED',
        message: 'Please complete the bot verification challenge.',
      });
    }

    try {
      const body = new URLSearchParams({
        secret,
        response: token,
        remoteip: remoteIp,
      });

      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!response.ok) {
        throw new Error(`Turnstile HTTP ${response.status}`);
      }

      const data = (await response.json()) as TurnstileVerifyResponse;
      if (!data.success) {
        this.logger.warn(`Turnstile rejected request from ${sanitizeLogValue(remoteIp, 64)}`);
        throw new BadRequestException({
          code: 'TURNSTILE_VERIFICATION_FAILED',
          message: 'Bot verification failed. Please retry.',
        });
      }
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error(
        `Turnstile verification error: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      throw new BadRequestException({
        code: 'TURNSTILE_UNAVAILABLE',
        message: 'Unable to verify request challenge.',
      });
    }
  }
}
