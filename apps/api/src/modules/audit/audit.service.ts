import { Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { sanitizeLogValue } from '../../common/security/log-redactor.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ConnectivityService } from '../connectivity/connectivity.service';

const MASS_DELETE_ACTIONS = new Set([
  'ADMIN_PRODUCT_DELETE',
  'ADMIN_COUPON_DELETE',
  'ADMIN_BLOG_DELETE',
  'USER_ACCOUNT_DELETE',
]);
const MASS_DELETE_WINDOW_MS = 5 * 60 * 1000;
const MASS_DELETE_THRESHOLD = 3;

export interface AuditEntryInput {
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'totpSecret',
  'totpSecretEncrypted',
  'refreshToken',
  'refreshTokenHash',
  'accessToken',
  'csrfToken',
  'mfaToken',
]);

function sanitizeAuditSnapshot(
  data?: Record<string, unknown> | null,
): Prisma.InputJsonValue | undefined {
  if (!data) {
    return undefined;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (REDACTED_KEYS.has(key)) {
      clean[key] = '[REDACTED]';
    } else {
      clean[key] = value;
    }
  }
  return clean as Prisma.InputJsonValue;
}

/**
 * Persists immutable audit trail records for security events and administrative mutations.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private recentDeleteTimestamps: number[] = [];

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly connectivity?: ConnectivityService,
  ) {}

  async log(entry: AuditEntryInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorUserId: entry.actorUserId ?? null,
          actorEmail: entry.actorEmail ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          ipAddress: entry.ipAddress ?? null,
          userAgent: entry.userAgent ?? null,
          beforeState: sanitizeAuditSnapshot(entry.beforeState),
          afterState: sanitizeAuditSnapshot(entry.afterState),
        },
      });

      if (MASS_DELETE_ACTIONS.has(entry.action)) {
        this.detectMassDeletePattern(entry);
      }
    } catch (error) {
      // Never leak audit failure details to client; log server-side for alerting
      this.logger.error(
        `Failed to record audit log (${sanitizeLogValue(entry.action, 64)}): ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  private detectMassDeletePattern(entry: AuditEntryInput): void {
    const now = Date.now();
    this.recentDeleteTimestamps = this.recentDeleteTimestamps.filter(
      (ts) => now - ts <= MASS_DELETE_WINDOW_MS,
    );
    this.recentDeleteTimestamps.push(now);

    if (this.recentDeleteTimestamps.length >= MASS_DELETE_THRESHOLD) {
      const count = this.recentDeleteTimestamps.length;
      const safeActor = sanitizeLogValue(entry.actorEmail ?? 'unknown', 80);
      const safeIp = sanitizeLogValue(entry.ipAddress ?? 'unknown', 48);
      this.logger.warn(
        `[SECURITY ALERT] Mass-delete threshold reached (${count} deletions in 5m) by ${safeActor} ip=${safeIp}`,
      );
      void this.connectivity
        ?.sendCustomWebhookEvent(
          'security.mass_delete',
          `SECURITY ALERT: ${count} deletions within 5 minutes triggered by ${safeActor}`,
          { actor: safeActor, ipAddress: safeIp, latestAction: entry.action },
        )
        .catch(() => undefined);
    }
  }
}
