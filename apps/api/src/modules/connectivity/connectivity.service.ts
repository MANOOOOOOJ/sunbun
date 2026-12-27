import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RedisService } from '../../redis/redis.service';

const REDIS_WEBHOOK_SETTINGS_KEY = 'sunbun:integrations:webhooks';

export interface ConnectivityStatusSummary {
  discord: {
    configured: boolean;
    source: 'env' | 'admin' | 'none';
    maskedUrl: string | null;
  };
  customWebhook: {
    configured: boolean;
    source: 'env' | 'admin' | 'none';
    maskedUrl: string | null;
    hmacEnabled: boolean;
  };
}

interface StoredIntegrationSettings {
  discordWebhookUrl?: string;
  customWebhookUrl?: string;
}

const PRIVATE_IP_OR_LOCAL_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /\.local$/i,
  /\.internal$/i,
];

function resolveIntegrationsFile(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'sunbun-data', 'integrations.json');
  }
  const cwd = process.cwd();
  return cwd.endsWith(`${path.sep}apps${path.sep}api`) || cwd.endsWith('/apps/api')
    ? path.resolve(cwd, 'data/integrations.json')
    : path.resolve(cwd, 'apps/api/data/integrations.json');
}

function maskUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const tail = parsed.pathname.length > 8 ? `...${parsed.pathname.slice(-6)}` : '';
    return `${parsed.origin}${tail}`;
  } catch {
    return '***';
  }
}

/**
 * Provides multi-channel connectivity for Sunbun Operations:
 * Discord Rich Webhooks, Slack / Zapier / n8n / Custom HMAC-signed Webhooks,
 * with strict SSRF validation blocking internal/metadata network addresses.
 */
@Injectable()
export class ConnectivityService {
  private readonly logger = new Logger(ConnectivityService.name);
  private readonly settingsPath = resolveIntegrationsFile();

  constructor(@Optional() private readonly redis?: RedisService) {}

  private readStoredSettings(): StoredIntegrationSettings {
    try {
      if (!fs.existsSync(this.settingsPath)) {
        return {};
      }
      const raw = fs.readFileSync(this.settingsPath, 'utf8');
      return JSON.parse(raw) as StoredIntegrationSettings;
    } catch {
      return {};
    }
  }

  private writeStoredSettings(next: StoredIntegrationSettings): void {
    try {
      fs.mkdirSync(path.dirname(this.settingsPath), { recursive: true });
      fs.writeFileSync(this.settingsPath, JSON.stringify(next, null, 2), 'utf8');
    } catch {
      // Ephemeral filesystem write may be restricted; Redis handles multi-instance persistence
    }
  }

  private async readSyncedSettings(): Promise<StoredIntegrationSettings> {
    const local = this.readStoredSettings();
    if (!this.redis) {
      return local;
    }
    try {
      const remoteRaw = await this.redis.get(REDIS_WEBHOOK_SETTINGS_KEY);
      if (remoteRaw) {
        const parsed = JSON.parse(remoteRaw) as StoredIntegrationSettings;
        return { ...local, ...parsed };
      }
    } catch {
      // Ignore Redis transient read failures cleanly
    }
    return local;
  }

  private assertSafeWebhookUrl(rawUrl: string, kind: 'discord' | 'custom'): string {
    const trimmed = rawUrl.trim();
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException('Invalid webhook URL format.');
    }

    if (parsed.protocol !== 'https:') {
      throw new BadRequestException('Webhook URL must use HTTPS.');
    }

    const host = parsed.hostname.toLowerCase();
    if (PRIVATE_IP_OR_LOCAL_PATTERNS.some((re) => re.test(host))) {
      throw new BadRequestException('Private/local network webhook hosts are blocked (SSRF policy).');
    }

    if (kind === 'discord') {
      const allowedDiscordHosts = new Set([
        'discord.com',
        'discordapp.com',
        'ptb.discord.com',
        'canary.discord.com',
      ]);
      if (!allowedDiscordHosts.has(host) || !parsed.pathname.startsWith('/api/webhooks/')) {
        throw new BadRequestException(
          'Discord webhook must start with https://discord.com/api/webhooks/...',
        );
      }
    }

    return parsed.toString();
  }

  private getDiscordWebhookUrl(): { url: string | null; source: 'env' | 'admin' | 'none' } {
    const stored = this.readStoredSettings().discordWebhookUrl?.trim();
    if (stored) {
      return { url: stored, source: 'admin' };
    }
    const envVal = process.env.DISCORD_WEBHOOK_URL?.trim();
    if (envVal && !envVal.includes('CHANGE_ME')) {
      return { url: envVal, source: 'env' };
    }
    return { url: null, source: 'none' };
  }

  private getCustomWebhookUrl(): { url: string | null; source: 'env' | 'admin' | 'none' } {
    const stored = this.readStoredSettings().customWebhookUrl?.trim();
    if (stored) {
      return { url: stored, source: 'admin' };
    }
    const envVal = process.env.CUSTOM_WEBHOOK_URL?.trim();
    if (envVal && !envVal.includes('CHANGE_ME')) {
      return { url: envVal, source: 'env' };
    }
    return { url: null, source: 'none' };
  }

  getStatus(): ConnectivityStatusSummary {
    const discord = this.getDiscordWebhookUrl();
    const custom = this.getCustomWebhookUrl();
    const secret = process.env.CUSTOM_WEBHOOK_SECRET?.trim();

    return {
      discord: {
        configured: Boolean(discord.url),
        source: discord.source,
        maskedUrl: maskUrl(discord.url),
      },
      customWebhook: {
        configured: Boolean(custom.url),
        source: custom.source,
        maskedUrl: maskUrl(custom.url),
        hmacEnabled: Boolean(secret && !secret.includes('CHANGE_ME')),
      },
    };
  }

  saveWebhookUrls(input: {
    discordWebhookUrl?: string | null;
    customWebhookUrl?: string | null;
  }): ConnectivityStatusSummary {
    const current = this.readStoredSettings();

    if (input.discordWebhookUrl !== undefined) {
      if (!input.discordWebhookUrl || !input.discordWebhookUrl.trim()) {
        delete current.discordWebhookUrl;
      } else {
        current.discordWebhookUrl = this.assertSafeWebhookUrl(input.discordWebhookUrl, 'discord');
      }
    }

    if (input.customWebhookUrl !== undefined) {
      if (!input.customWebhookUrl || !input.customWebhookUrl.trim()) {
        delete current.customWebhookUrl;
      } else {
        current.customWebhookUrl = this.assertSafeWebhookUrl(input.customWebhookUrl, 'custom');
      }
    }

    this.writeStoredSettings(current);
    return this.getStatus();
  }

  async getStatusAsync(): Promise<ConnectivityStatusSummary> {
    const stored = await this.readSyncedSettings();
    const envDiscord = process.env.DISCORD_WEBHOOK_URL?.trim();
    const discordUrl =
      stored.discordWebhookUrl?.trim() ||
      (envDiscord && !envDiscord.includes('CHANGE_ME') ? envDiscord : null);
    const discordSource: 'env' | 'admin' | 'none' = stored.discordWebhookUrl?.trim()
      ? 'admin'
      : discordUrl
        ? 'env'
        : 'none';

    const envCustom = process.env.CUSTOM_WEBHOOK_URL?.trim();
    const customUrl =
      stored.customWebhookUrl?.trim() ||
      (envCustom && !envCustom.includes('CHANGE_ME') ? envCustom : null);
    const customSource: 'env' | 'admin' | 'none' = stored.customWebhookUrl?.trim()
      ? 'admin'
      : customUrl
        ? 'env'
        : 'none';
    const secret = process.env.CUSTOM_WEBHOOK_SECRET?.trim();

    return {
      discord: {
        configured: Boolean(discordUrl),
        source: discordSource,
        maskedUrl: maskUrl(discordUrl),
      },
      customWebhook: {
        configured: Boolean(customUrl),
        source: customSource,
        maskedUrl: maskUrl(customUrl),
        hmacEnabled: Boolean(secret && !secret.includes('CHANGE_ME')),
      },
    };
  }

  async saveWebhookUrlsAsync(input: {
    discordWebhookUrl?: string | null;
    customWebhookUrl?: string | null;
  }): Promise<ConnectivityStatusSummary> {
    const current = await this.readSyncedSettings();

    if (input.discordWebhookUrl !== undefined) {
      if (!input.discordWebhookUrl || !input.discordWebhookUrl.trim()) {
        delete current.discordWebhookUrl;
      } else {
        current.discordWebhookUrl = this.assertSafeWebhookUrl(input.discordWebhookUrl, 'discord');
      }
    }

    if (input.customWebhookUrl !== undefined) {
      if (!input.customWebhookUrl || !input.customWebhookUrl.trim()) {
        delete current.customWebhookUrl;
      } else {
        current.customWebhookUrl = this.assertSafeWebhookUrl(input.customWebhookUrl, 'custom');
      }
    }

    this.writeStoredSettings(current);
    if (this.redis) {
      await this.redis.set(REDIS_WEBHOOK_SETTINGS_KEY, JSON.stringify(current), 60 * 60 * 24 * 365);
    }
    return this.getStatusAsync();
  }

  async sendDiscordEmbed(params: {
    title: string;
    description: string;
    colorHex?: number;
    fields?: Array<{ name: string; value: string; inline?: boolean }>;
  }): Promise<boolean> {
    const stored = await this.readSyncedSettings();
    const envDiscord = process.env.DISCORD_WEBHOOK_URL?.trim();
    const url =
      stored.discordWebhookUrl?.trim() ||
      (envDiscord && !envDiscord.includes('CHANGE_ME') ? envDiscord : null);
    if (!url) {
      return false;
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Sunbun Studio Operations',
          embeds: [
            {
              title: params.title,
              description: params.description,
              color: params.colorHex ?? 0xff9ebb,
              fields: (params.fields ?? []).slice(0, 12),
              footer: { text: 'Sunbun™ Commerce · Developed by Nisha' },
              timestamp: new Date().toISOString(),
            },
          ],
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        this.logger.warn(`Discord webhook returned HTTP ${res.status}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.warn(
        `Discord delivery failed cleanly: ${error instanceof Error ? error.message : 'network error'}`,
      );
      return false;
    }
  }

  async sendCustomWebhookEvent(
    event: string,
    summaryText: string,
    data: Record<string, unknown>,
  ): Promise<boolean> {
    const stored = await this.readSyncedSettings();
    const envCustom = process.env.CUSTOM_WEBHOOK_URL?.trim();
    const url =
      stored.customWebhookUrl?.trim() ||
      (envCustom && !envCustom.includes('CHANGE_ME') ? envCustom : null);
    if (!url) {
      return false;
    }

    const bodyStr = JSON.stringify({
      event,
      brand: 'Sunbun',
      timestamp: new Date().toISOString(),
      text: summaryText, // Compatible natively with Slack Incoming Webhooks
      data,
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Sunbun-Event': event,
    };

    const secret = process.env.CUSTOM_WEBHOOK_SECRET?.trim();
    if (secret && !secret.includes('CHANGE_ME')) {
      const sig = crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');
      headers['X-Sunbun-Signature'] = `sha256=${sig}`;
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: bodyStr,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        this.logger.warn(`Custom/Slack webhook returned HTTP ${res.status}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.warn(
        `Custom webhook delivery failed cleanly: ${error instanceof Error ? error.message : 'network error'}`,
      );
      return false;
    }
  }

  async notifyOrderBooked(details: {
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    totalCents: number;
    currency: string;
    status: string;
    itemsSummary: string;
    shippingCity?: string;
    excelFileName?: string;
  }): Promise<void> {
    const symbol = details.currency.toLowerCase() === 'inr' ? '₹' : '$';
    const totalStr =
      details.currency.toLowerCase() === 'inr'
        ? `${symbol}${Math.round(details.totalCents / 100)} INR`
        : `${symbol}${(details.totalCents / 100).toFixed(2)} ${details.currency.toUpperCase()}`;
    await Promise.all([
      this.sendDiscordEmbed({
        title: `New Booking / Order: ${details.orderNumber}`,
        description: `Customer booking synced to Admin Panel & Excel ledger.`,
        colorHex: 0x93d5ff,
        fields: [
          { name: 'Customer', value: `${details.customerName} (${details.customerEmail})`, inline: true },
          { name: 'Total', value: totalStr, inline: true },
          { name: 'Status', value: details.status, inline: true },
          { name: 'Items Ordered', value: details.itemsSummary || 'Sunbun Order', inline: false },
          ...(details.shippingCity
            ? [{ name: 'Destination', value: details.shippingCity, inline: true }]
            : []),
          ...(details.excelFileName
            ? [{ name: 'Auto Excel', value: details.excelFileName, inline: true }]
            : []),
        ],
      }),
      this.sendCustomWebhookEvent(
        'order.booked',
        `New Sunbun booking ${details.orderNumber} from ${details.customerName} (${totalStr})`,
        details,
      ),
    ]);
  }

  async notifyCatalogUpdated(action: string, productName: string, slug: string): Promise<void> {
    await Promise.all([
      this.sendDiscordEmbed({
        title: `Storefront Catalog ${action}`,
        description: `**${productName}** (\`/${slug}\`) updated cleanly in shared database.`,
        colorHex: 0xffd1dc,
      }),
      this.sendCustomWebhookEvent(
        'catalog.updated',
        `Sunbun catalog ${action}: ${productName} (/${slug})`,
        { action, productName, slug },
      ),
    ]);
  }

  async notifyContactInquiry(name: string, subject: string): Promise<void> {
    await Promise.all([
      this.sendDiscordEmbed({
        title: 'New Customer Inquiry',
        description: `From **${name}**: ${subject}`,
        colorHex: 0xffb6c8,
      }),
      this.sendCustomWebhookEvent('contact.submitted', `Sunbun inquiry from ${name}: ${subject}`, {
        name,
        subject,
      }),
    ]);
  }

  async notifyNewsletterSubscribed(email: string, consentSource: string): Promise<void> {
    const [local = '', domain = ''] = email.split('@');
    const maskedEmail = domain ? `${local.slice(0, 2)}***@${domain}` : '***';
    await Promise.all([
      this.sendDiscordEmbed({
        title: 'New Glow List Subscriber',
        description: `New newsletter signup via **${consentSource}** (${maskedEmail}).`,
        colorHex: 0xbae6fd,
      }),
      this.sendCustomWebhookEvent(
        'newsletter.subscribed',
        `New Sunbun subscriber via ${consentSource}`,
        { consentSource },
      ),
    ]);
  }

  async notifySecurityEvent(title: string, summary: string): Promise<void> {
    await Promise.all([
      this.sendDiscordEmbed({
        title: `Security Alert: ${title}`,
        description: summary,
        colorHex: 0xf43f5e,
      }),
      this.sendCustomWebhookEvent('security.alert', `${title}: ${summary}`, { title }),
    ]);
  }
}
