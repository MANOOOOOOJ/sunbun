import { BadRequestException, Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { timingSafeEqualStrings } from '../../common/crypto/encryption.util';
import { PrismaService } from '../../prisma/prisma.service';
import { sanitizeLogValue } from '../../common/security/log-redactor.util';
import { RedisService } from '../../redis/redis.service';
import {
  ConnectivityService,
  ConnectivityStatusSummary,
} from '../connectivity/connectivity.service';
import { AutoOrdersExcelMeta, ExportService } from '../export/export.service';

export interface TelegramWebhookUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    chat?: { id?: number | string; type?: string; username?: string };
    from?: { id?: number | string; username?: string; first_name?: string };
  };
}

export interface IntegrationsStatusDto {
  databaseEngine: 'postgresql' | 'mysql' | 'sqlite-local' | 'offline';
  redisStatus: 'up' | 'down' | 'memory-fallback';
  telegram: {
    botConfigured: boolean;
    adminChatConfigured: boolean;
    webhookSecretConfigured: boolean;
    chatIdMasked: string | null;
  };
  discord?: ConnectivityStatusSummary['discord'];
  customWebhook?: ConnectivityStatusSummary['customWebhook'];
  autoOrdersExcel?: AutoOrdersExcelMeta;
}

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @Optional() private readonly connectivity?: ConnectivityService,
    @Optional() private readonly exportService?: ExportService,
  ) {}

  private getBotToken(): string | null {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    return token && !token.includes('CHANGE_ME') ? token : null;
  }

  private getAdminChatId(): string | null {
    const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    return chatId && !chatId.includes('CHANGE_ME') ? chatId : null;
  }

  private getWebhookSecret(): string | null {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN?.trim();
    return secret && !secret.includes('CHANGE_ME') ? secret : null;
  }

  async getIntegrationsStatus(): Promise<IntegrationsStatusDto> {
    const token = this.getBotToken();
    const chatId = this.getAdminChatId();
    const webhookSecret = this.getWebhookSecret();
    const redisStatus = await this.redis.getHealthStatus();

    const chatIdMasked = chatId ? `${chatId.slice(0, 2)}***${chatId.slice(-2)}` : null;

    const connectivityStatus = this.connectivity
      ? await this.connectivity.getStatusAsync()
      : undefined;
    const autoOrdersExcel = this.exportService
      ? await this.exportService.getAutoOrdersLedgerMeta()
      : undefined;

    return {
      databaseEngine: this.prisma.getDatabaseEngine(),
      redisStatus,
      telegram: {
        botConfigured: Boolean(token),
        adminChatConfigured: Boolean(chatId),
        webhookSecretConfigured: Boolean(webhookSecret),
        chatIdMasked,
      },
      ...(connectivityStatus ? { ...connectivityStatus } : {}),
      ...(autoOrdersExcel ? { autoOrdersExcel } : {}),
    };
  }

  async sendMessage(chatId: string, text: string): Promise<boolean> {
    const token = this.getBotToken();
    if (!token) {
      this.logger.debug('Telegram notification skipped (TELEGRAM_BOT_TOKEN not configured)');
      return false;
    }

    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(4500),
      });

      if (!res.ok) {
        this.logger.warn(`Telegram Bot API returned HTTP ${res.status}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.warn(
        `Telegram delivery failed cleanly: ${error instanceof Error ? error.message : 'network error'}`,
      );
      return false;
    }
  }

  async notifyAdmin(text: string): Promise<boolean> {
    const chatId = this.getAdminChatId();
    if (!chatId) {
      return false;
    }
    return this.sendMessage(chatId, text);
  }

  async notifyOrderCreated(orderNumber: string, totalCents: number): Promise<void> {
    await this.notifyAdmin(
      `<b>Sunbun New Order</b>\nOrder: <code>${orderNumber}</code>\nTotal: $${(totalCents / 100).toFixed(2)}\nStatus: PENDING`,
    );
  }

  async notifyPaymentSucceeded(orderNumber: string, totalCents: number): Promise<void> {
    await this.notifyAdmin(
      `<b>Sunbun Payment Confirmed</b>\nOrder: <code>${orderNumber}</code>\nAmount: $${(totalCents / 100).toFixed(2)}`,
    );
  }

  async notifyContactInquiry(name: string, subject: string): Promise<void> {
    await this.notifyAdmin(
      `<b>Sunbun Contact Inquiry</b>\nFrom: ${name.replace(/[<>&]/g, '')}\nSubject: ${subject.replace(/[<>&]/g, '')}`,
    );
  }

  async notifyPrivacyRequest(actionLabel: string, email: string): Promise<void> {
    const maskedEmail = email.replace(/(^.).*(@.*$)/, '$1***$2');
    await this.notifyAdmin(
      `<b>Sunbun GDPR/DPDP Event</b>\nAction: ${actionLabel}\nAccount: <code>${maskedEmail}</code>`,
    );
  }

  async registerWebhook(
    publicBaseUrl: string,
  ): Promise<{ registered: boolean; webhookUrl: string }> {
    const token = this.getBotToken();
    const secret = this.getWebhookSecret();
    if (!token) {
      throw new BadRequestException('TELEGRAM_BOT_TOKEN is not configured in server environment');
    }
    if (!secret) {
      throw new BadRequestException(
        'TELEGRAM_WEBHOOK_SECRET_TOKEN is required to authenticate incoming Telegram updates',
      );
    }

    const base = publicBaseUrl.replace(/\/+$/, '');
    if (!base.startsWith('https://')) {
      throw new BadRequestException('Telegram webhooks require an HTTPS public base URL');
    }
    const webhookUrl = `${base}/api/v1/webhooks/telegram`;

    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secret,
        allowed_updates: ['message'],
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      throw new BadRequestException(`Telegram setWebhook failed with status ${res.status}`);
    }
    return { registered: true, webhookUrl };
  }

  async handleIncomingWebhook(
    update: TelegramWebhookUpdate,
    headerSecret: string | undefined,
  ): Promise<{ ok: true; reply?: string }> {
    const configuredSecret = this.getWebhookSecret();
    if (!configuredSecret) {
      throw new UnauthorizedException({
        code: 'TELEGRAM_WEBHOOK_UNCONFIGURED',
        message: 'Telegram webhook secret is not configured.',
      });
    }

    if (!headerSecret || !timingSafeEqualStrings(headerSecret, configuredSecret)) {
      throw new UnauthorizedException({
        code: 'TELEGRAM_SECRET_INVALID',
        message: 'Invalid Telegram webhook secret token.',
      });
    }

    const msg = update.message;
    const chatId = msg?.chat?.id !== undefined ? String(msg.chat.id) : null;
    const adminChatId = this.getAdminChatId();
    if (!msg?.text || !chatId) {
      return { ok: true };
    }

    // Strict sender authorization: only respond to configured admin chat ID
    if (!adminChatId || !timingSafeEqualStrings(chatId, adminChatId)) {
      this.logger.warn(`Blocked unauthorized Telegram command from chatId ${sanitizeLogValue(chatId, 40)}`);
      return { ok: true };
    }

    const command = msg.text.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
    let reply: string;

    if (command === '/status') {
      const status = await this.getIntegrationsStatus();
      reply =
        `<b>Sunbun API Status</b>\n` +
        `Engine: <code>${status.databaseEngine}</code>\n` +
        `Redis: <code>${status.redisStatus}</code>\n` +
        `Uptime: ${Math.floor(process.uptime())}s`;
    } else if (command === '/stats') {
      const [ordersCount, customersCount, revenue] = await Promise.all([
        this.prisma.order.count({ where: { deletedAt: null } }),
        this.prisma.user.count({ where: { deletedAt: null, role: 'CUSTOMER' } }),
        this.prisma.order.aggregate({
          where: {
            deletedAt: null,
            status: {
              in: [
                OrderStatus.PAID,
                OrderStatus.PROCESSING,
                OrderStatus.SHIPPED,
                OrderStatus.DELIVERED,
              ],
            },
          },
          _sum: { totalCents: true },
        }),
      ]);
      reply =
        `<b>Sunbun Live Store Stats</b>\n` +
        `Customers: ${customersCount}\n` +
        `Orders: ${ordersCount}\n` +
        `Confirmed Revenue: $${((revenue._sum.totalCents ?? 0) / 100).toFixed(2)}`;
    } else if (command === '/orders') {
      const latest = await this.prisma.order.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
      });
      reply =
        latest.length === 0
          ? '<b>Recent Orders:</b> None yet.'
          : `<b>Recent Orders</b>\n` +
            latest
              .map(
                (o) =>
                  `• <code>${o.orderNumber}</code> — ${o.status} ($${(o.totalCents / 100).toFixed(2)})`,
              )
              .join('\n');
    } else if (command === '/stock') {
      const lowStock = await this.prisma.variant.findMany({
        where: { deletedAt: null, stock: { lte: 25 } },
        include: { product: { select: { name: true } } },
        orderBy: { stock: 'asc' },
        take: 8,
      });
      reply =
        lowStock.length === 0
          ? '<b>Inventory Alert:</b> All Sunbun variants have > 25 units in stock.'
          : `<b>Low Stock Variants</b>\n` +
            lowStock.map((v) => `• ${v.product.name} (${v.sku}): ${v.stock} left`).join('\n');
    } else {
      reply =
        `<b>Sunbun Operations Bot</b>\n` + `Commands: /status · /stats · /orders · /stock · /help`;
    }

    await this.sendMessage(chatId, reply);
    return { ok: true, reply };
  }
}
