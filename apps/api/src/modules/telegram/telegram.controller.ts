import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse } from '@sunbun/shared';
import { Request } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Public,
  RateLimit,
  RequireTwoFactor,
  Roles,
} from '../../common/decorators/auth.decorators';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { AuditService } from '../audit/audit.service';
import {
  ConnectivityService,
  ConnectivityStatusSummary,
} from '../connectivity/connectivity.service';
import { IntegrationsStatusDto, TelegramService, TelegramWebhookUpdate } from './telegram.service';

@ApiTags('Webhooks')
@Controller('webhooks/telegram')
export class TelegramWebhookController {
  constructor(private readonly telegramService: TelegramService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  @RateLimit({ keyPrefix: 'webhook:telegram', limit: 60, windowSeconds: 60 })
  @ApiOperation({ summary: 'Secret-token verified Telegram Bot webhook endpoint' })
  async receiveUpdate(
    @Body() body: TelegramWebhookUpdate,
    @Headers('x-telegram-bot-api-secret-token') secretHeader: string | undefined,
  ): Promise<{ ok: true; reply?: string }> {
    return this.telegramService.handleIncomingWebhook(body, secretHeader);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('ADMIN')
@RequireTwoFactor()
@RateLimit({ keyPrefix: 'admin:integrations', limit: 30, windowSeconds: 60 })
@Controller('admin/integrations')
export class AdminIntegrationsController {
  constructor(
    private readonly telegramService: TelegramService,
    private readonly audit: AuditService,
    private readonly connectivity: ConnectivityService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Get active SQL engine, Redis mode, and Telegram webhook status' })
  async getStatus(): Promise<ApiSuccessResponse<IntegrationsStatusDto>> {
    const data = await this.telegramService.getIntegrationsStatus();
    return { success: true, data };
  }

  @Post('telegram/test')
  @ApiOperation({ summary: 'Send a live test notification to Nisha admin Telegram chat' })
  async testTelegram(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ sent: boolean; message: string }>> {
    const sent = await this.telegramService.notifyAdmin(
      `<b>Sunbun Test Alert</b>\nTriggered by <code>${actor.email}</code> at ${new Date().toISOString()}`,
    );

    await this.audit.log({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_TELEGRAM_TEST',
      entityType: 'Integration',
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
      afterState: { sent },
    });

    return {
      success: true,
      data: {
        sent,
        message: sent
          ? 'Test message delivered to configured Telegram admin chat.'
          : 'Telegram bot credentials are not configured in .env yet (add TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID).',
      },
    };
  }

  @Post('telegram/webhook')
  @ApiOperation({ summary: 'Register HTTPS Telegram webhook URL using server secret token' })
  async setTelegramWebhook(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Body() body: { publicBaseUrl?: string },
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ registered: boolean; webhookUrl: string }>> {
    const targetUrl = body.publicBaseUrl?.trim() || process.env.API_URL || '';
    const result = await this.telegramService.registerWebhook(targetUrl);

    await this.audit.log({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_TELEGRAM_WEBHOOK_SET',
      entityType: 'Integration',
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
      afterState: result,
    });

    return { success: true, data: result };
  }

  @Post('webhooks')
  @ApiOperation({ summary: 'Save Discord or Slack/Custom HTTPS webhook URLs cleanly' })
  async saveWebhookIntegrations(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Body() body: { discordWebhookUrl?: string | null; customWebhookUrl?: string | null },
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<ConnectivityStatusSummary>> {
    const data = await this.connectivity.saveWebhookUrlsAsync(body);

    await this.audit.log({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_CONNECTIVITY_WEBHOOKS_UPDATED',
      entityType: 'Integration',
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
      afterState: data as unknown as Record<string, unknown>,
    });

    return { success: true, data };
  }

  @Post('discord/test')
  @ApiOperation({ summary: 'Send a live test Sunbun notification embed to Discord' })
  async testDiscord(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ sent: boolean; message: string }>> {
    const sent = await this.connectivity.sendDiscordEmbed({
      title: 'Sunbun Admin Panel Connected',
      description: `Live test alert triggered by **${actor.email}** from the Sunbun Admin Server.`,
      colorHex: 0x93d5ff,
    });

    await this.audit.log({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_DISCORD_TEST',
      entityType: 'Integration',
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
      afterState: { sent },
    });

    return {
      success: true,
      data: {
        sent,
        message: sent
          ? 'Test embed delivered to your Discord channel.'
          : 'Configure a valid Discord Webhook URL first.',
      },
    };
  }

  @Post('custom/test')
  @ApiOperation({ summary: 'Send a live test JSON event to your Slack / Custom / n8n Webhook URL' })
  async testCustomWebhook(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<{ sent: boolean; message: string }>> {
    const sent = await this.connectivity.sendCustomWebhookEvent(
      'integration.test',
      `Sunbun test alert triggered by ${actor.email}`,
      { actorEmail: actor.email },
    );

    await this.audit.log({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_CUSTOM_WEBHOOK_TEST',
      entityType: 'Integration',
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
      afterState: { sent },
    });

    return {
      success: true,
      data: {
        sent,
        message: sent
          ? 'Test payload delivered to configured Webhook URL.'
          : 'Configure a valid Slack / Custom HTTPS Webhook URL first.',
      },
    };
  }
}
