import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface RetentionCleanupReport {
  deletedExpiredSessions: number;
  deletedExpiredGuestCarts: number;
  deletedOldContactMessages: number;
  executedAt: string;
}

/**
 * Enforces GDPR & India DPDP data retention limits by purging stale sessions,
 * expired anonymous guest carts, and resolved support messages past retention window.
 */
@Injectable()
export class RetentionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async runRetentionCleanup(actor?: { id: string; email: string }): Promise<RetentionCleanupReport> {
    const now = new Date();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

    const [sessions, carts, contacts] = await this.prisma.$transaction([
      this.prisma.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: thirtyDaysAgo } },
            { revokedAt: { lt: thirtyDaysAgo } },
          ],
        },
      }),
      this.prisma.cart.deleteMany({
        where: {
          userId: null,
          expiresAt: { lt: now },
        },
      }),
      this.prisma.contactMessage.deleteMany({
        where: {
          status: 'RESOLVED',
          createdAt: { lt: oneYearAgo },
        },
      }),
    ]);

    const report: RetentionCleanupReport = {
      deletedExpiredSessions: sessions.count,
      deletedExpiredGuestCarts: carts.count,
      deletedOldContactMessages: contacts.count,
      executedAt: now.toISOString(),
    };

    await this.audit.log({
      actorUserId: actor?.id ?? null,
      actorEmail: actor?.email ?? 'system',
      action: 'DATA_RETENTION_CLEANUP',
      entityType: 'System',
      afterState: report as unknown as Record<string, unknown>,
    });

    return report;
  }
}
