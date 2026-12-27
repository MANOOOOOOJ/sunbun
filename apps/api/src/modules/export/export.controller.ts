import { BadRequestException, Controller, Get, Optional, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  RateLimit,
  RequireTwoFactor,
  Roles,
} from '../../common/decorators/auth.decorators';
import { extractClientIp, extractUserAgent } from '../../common/utils/request-ip.util';
import { TelegramService } from '../telegram/telegram.service';
import { AdminExportScope, ExportService } from './export.service';

const ALLOWED_SCOPES: ReadonlySet<string> = new Set([
  'all',
  'orders',
  'customers',
  'products',
  'inquiries',
  'newsletter',
  'audit',
]);

@ApiTags('Users')
@ApiBearerAuth()
@RateLimit({ keyPrefix: 'user:export:xlsx', limit: 15, windowSeconds: 60 })
@Controller('users/me')
export class UserExportController {
  constructor(
    private readonly exportService: ExportService,
    @Optional() private readonly telegram?: TelegramService,
  ) {}

  @Get('export.xlsx')
  @ApiOperation({ summary: 'Download GDPR / India DPDP personal data export as Excel (.xlsx)' })
  async downloadMyExcelData(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.exportService.buildUserPersonalDataWorkbook(user.id);
    const dateStamp = new Date().toISOString().slice(0, 10);

    void this.telegram?.notifyPrivacyRequest('Personal Excel (.xlsx) Export', user.email);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="sunbun-my-data-${dateStamp}.xlsx"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('ADMIN')
@RequireTwoFactor()
@RateLimit({ keyPrefix: 'admin:export:xlsx', limit: 20, windowSeconds: 60 })
@Controller('admin/export')
export class AdminExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get('orders/latest')
  @ApiOperation({ summary: 'Get metadata for auto-generated customer booking Excel ledger' })
  async getLatestAutoOrdersMeta() {
    return { success: true, data: await this.exportService.getAutoOrdersLedgerMeta() };
  }

  @Get('orders/latest.xlsx')
  @ApiOperation({ summary: 'Download latest auto-generated Customer Orders & Bookings Excel (.xlsx)' })
  async downloadLatestOrdersExcel(@Res() res: Response): Promise<void> {
    const buffer = await this.exportService.getOrBuildLatestOrdersWorkbookBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="sunbun-orders-bookings-latest.xlsx"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  @Get('excel')
  @ApiOperation({ summary: 'Download Sunbun Admin multi-sheet Excel report (.xlsx)' })
  @ApiQuery({
    name: 'scope',
    required: false,
    enum: ['all', 'orders', 'customers', 'products', 'inquiries', 'newsletter', 'audit'],
  })
  async downloadAdminExcel(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('scope') rawScope: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const scope = (rawScope?.trim().toLowerCase() || 'all') as AdminExportScope;
    if (!ALLOWED_SCOPES.has(scope)) {
      throw new BadRequestException('Unsupported export scope');
    }

    const buffer = await this.exportService.buildAdminReportWorkbook(scope, {
      actor,
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    const dateStamp = new Date().toISOString().slice(0, 10);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="sunbun-admin-${scope}-${dateStamp}.xlsx"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}
