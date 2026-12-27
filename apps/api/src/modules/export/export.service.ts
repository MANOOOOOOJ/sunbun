import { Injectable, Logger } from '@nestjs/common';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { buildExcelWorkbookBuffer, ExcelSheetInput } from './xlsx-builder.util';

export type AdminExportScope =
  | 'all'
  | 'orders'
  | 'customers'
  | 'products'
  | 'inquiries'
  | 'newsletter'
  | 'audit';

export interface AutoOrdersExcelMeta {
  available: boolean;
  updatedAt: string | null;
  orderCount: number;
  latestOrderNumber: string | null;
  fileName: string;
}

function resolveExportsDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'sunbun-exports');
  }
  const cwd = process.cwd();
  return cwd.endsWith(`${path.sep}apps${path.sep}api`) || cwd.endsWith('/apps/api')
    ? path.resolve(cwd, 'exports')
    : path.resolve(cwd, 'apps/api/exports');
}

function formatShippingAddress(snapshot: unknown): string {
  if (!snapshot || typeof snapshot !== 'object') {
    return '';
  }
  const s = snapshot as Record<string, unknown>;
  return [s.recipientName, s.line1, s.city, s.state, s.postalCode, s.countryCode]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(', ');
}

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);
  private readonly exportsDir = resolveExportsDir();
  private readonly autoWorkbookFileName = 'sunbun-orders-bookings-latest.xlsx';

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly audit: AuditService,
  ) {}

  async buildUserPersonalDataWorkbook(userId: string): Promise<Buffer> {
    const data = await this.usersService.exportMyData(userId);
    const profile = data.profile as Record<string, unknown>;
    const addresses = (data.addresses as Array<Record<string, unknown>>) ?? [];
    const orders = (data.orders as Array<Record<string, unknown>>) ?? [];
    const reviews = (data.reviews as Array<Record<string, unknown>>) ?? [];

    const sheets: ExcelSheetInput[] = [
      {
        name: 'Profile & Privacy',
        headers: [
          'User ID',
          'Email',
          'Full Name',
          'Phone',
          'Role',
          'Email Verified',
          '2FA Enabled',
          'Marketing Consent',
          'DPDP Consent Timestamp',
          'Exported At',
        ],
        rows: [
          [
            String(profile.id ?? ''),
            String(profile.email ?? ''),
            String(profile.fullName ?? ''),
            String(profile.phone ?? ''),
            String(profile.role ?? ''),
            Boolean(profile.emailVerified),
            Boolean(profile.totpEnabled),
            Boolean(profile.consentMarketing),
            String(profile.consentDpdpAcceptedAt ?? ''),
            String(data.exportedAt ?? new Date().toISOString()),
          ],
        ],
      },
      {
        name: 'Saved Addresses',
        headers: ['Label', 'Recipient', 'Line 1', 'City', 'State', 'Postal Code', 'Country', 'Phone'],
        rows: addresses.map((a) => [
          String(a.label ?? ''),
          String(a.recipientName ?? ''),
          String(a.line1 ?? ''),
          String(a.city ?? ''),
          String(a.state ?? ''),
          String(a.postalCode ?? ''),
          String(a.countryCode ?? ''),
          String(a.phone ?? ''),
        ]),
      },
      {
        name: 'Orders',
        headers: [
          'Order Number',
          'Status',
          'Subtotal (Amount)',
          'Discount (Amount)',
          'Shipping (Amount)',
          'Tax (Amount)',
          'Total (Amount)',
          'Coupon',
          'Created At',
        ],
        rows: orders.map((o) => [
          String(o.orderNumber ?? ''),
          String(o.status ?? ''),
          Number(o.subtotalCents ?? 0) / 100,
          Number(o.discountCents ?? 0) / 100,
          Number(o.shippingCents ?? 0) / 100,
          Number(o.taxCents ?? 0) / 100,
          Number(o.totalCents ?? 0) / 100,
          String(o.couponCode ?? ''),
          String(o.createdAt ?? ''),
        ]),
      },
      {
        name: 'Product Reviews',
        headers: ['Product ID', 'Rating', 'Title', 'Comment', 'Verified Purchase', 'Created At'],
        rows: reviews.map((r) => [
          String(r.productId ?? ''),
          Number(r.rating ?? 0),
          String(r.title ?? ''),
          String(r.commentSanitized ?? ''),
          Boolean(r.isVerifiedPurchase),
          String(r.createdAt ?? ''),
        ]),
      },
    ];

    return buildExcelWorkbookBuffer(sheets);
  }

  private async buildOrdersBookingSheet(): Promise<{
    sheet: ExcelSheetInput;
    orderCount: number;
    latestOrderNumber: string | null;
  }> {
    const orders = await this.prisma.order.findMany({
      where: { deletedAt: null },
      include: {
        user: { select: { email: true, fullName: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    const sheet: ExcelSheetInput = {
      name: 'Orders & Bookings',
      headers: [
        'Order Number',
        'Status',
        'Customer Name',
        'Customer Email',
        'Items Ordered',
        'Shipping Address',
        'Notes',
        'Currency',
        'Subtotal (Amount)',
        'Discount (Amount)',
        'Shipping (Amount)',
        'Tax (Amount)',
        'Total (Amount)',
        'Coupon',
        'Ordered At',
      ],
      rows: orders.map((o) => [
        o.orderNumber,
        o.status,
        o.user.fullName,
        o.user.email,
        (o.items ?? [])
          .map((item) => `${item.quantity}x ${item.productNameSnapshot} (${item.variantLabelSnapshot})`)
          .join(' | '),
        formatShippingAddress(o.shippingAddressSnapshot),
        o.notes ?? '',
        o.currency.toUpperCase(),
        o.subtotalCents / 100,
        o.discountCents / 100,
        o.shippingCents / 100,
        o.taxCents / 100,
        o.totalCents / 100,
        o.couponCode ?? '',
        o.createdAt.toISOString(),
      ]),
    };

    return {
      sheet,
      orderCount: orders.length,
      latestOrderNumber: orders[0]?.orderNumber ?? null,
    };
  }

  /**
   * Automatically regenerates the live Orders & Bookings Excel ledger on disk after every booking.
   */
  async refreshAutoOrdersWorkbook(): Promise<AutoOrdersExcelMeta> {
    const { sheet, orderCount, latestOrderNumber } = await this.buildOrdersBookingSheet();
    const buffer = buildExcelWorkbookBuffer([sheet]);
    const updatedAt = new Date().toISOString();

    const meta: AutoOrdersExcelMeta = {
      available: true,
      updatedAt,
      orderCount,
      latestOrderNumber,
      fileName: this.autoWorkbookFileName,
    };

    try {
      fs.mkdirSync(this.exportsDir, { recursive: true });
      fs.writeFileSync(path.join(this.exportsDir, this.autoWorkbookFileName), buffer);
      fs.writeFileSync(
        path.join(this.exportsDir, 'orders-latest-meta.json'),
        JSON.stringify(meta, null, 2),
        'utf8',
      );
    } catch {
      // Ephemeral/read-only filesystems generate fresh buffers dynamically from DB
    }
    this.logger.log(`Auto-generated Excel booking sheet (${orderCount} orders -> ${this.autoWorkbookFileName})`);
    return meta;
  }

  async getAutoOrdersLedgerMeta(): Promise<AutoOrdersExcelMeta> {
    try {
      const [orderCount, latest] = await Promise.all([
        this.prisma.order.count({ where: { deletedAt: null } }),
        this.prisma.order.findFirst({
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          select: { orderNumber: true, createdAt: true },
        }),
      ]);
      return {
        available: true,
        updatedAt: latest?.createdAt ? latest.createdAt.toISOString() : new Date().toISOString(),
        orderCount,
        latestOrderNumber: latest?.orderNumber ?? null,
        fileName: this.autoWorkbookFileName,
      };
    } catch {
      return {
        available: false,
        updatedAt: null,
        orderCount: 0,
        latestOrderNumber: null,
        fileName: this.autoWorkbookFileName,
      };
    }
  }

  async getOrBuildLatestOrdersWorkbookBuffer(): Promise<Buffer> {
    const { sheet, orderCount, latestOrderNumber } = await this.buildOrdersBookingSheet();
    const buffer = buildExcelWorkbookBuffer([sheet]);
    try {
      fs.mkdirSync(this.exportsDir, { recursive: true });
      fs.writeFileSync(path.join(this.exportsDir, this.autoWorkbookFileName), buffer);
      fs.writeFileSync(
        path.join(this.exportsDir, 'orders-latest-meta.json'),
        JSON.stringify(
          {
            available: true,
            updatedAt: new Date().toISOString(),
            orderCount,
            latestOrderNumber,
            fileName: this.autoWorkbookFileName,
          } satisfies AutoOrdersExcelMeta,
          null,
          2,
        ),
        'utf8',
      );
    } catch {
      // Safe best-effort local disk cache update
    }
    return buffer;
  }

  async buildAdminReportWorkbook(
    scope: AdminExportScope,
    meta: { actor: AuthenticatedPrincipal; ipAddress: string; userAgent: string },
  ): Promise<Buffer> {
    const includeAll = scope === 'all';
    const sheets: ExcelSheetInput[] = [];

    if (includeAll || scope === 'orders') {
      const { sheet } = await this.buildOrdersBookingSheet();
      sheets.push(sheet);
    }

    if (includeAll || scope === 'customers') {
      const users = await this.prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });
      sheets.push({
        name: 'Customers & Accounts',
        headers: [
          'User ID',
          'Email',
          'Full Name',
          'Role',
          'Verified',
          '2FA Enabled',
          'Marketing Consent',
          'Failed Logins',
          'Created At',
        ],
        rows: users.map((u) => [
          u.id,
          u.email,
          u.fullName,
          u.role,
          Boolean(u.emailVerifiedAt),
          u.totpEnabled,
          u.consentMarketing,
          u.failedLoginAttempts,
          u.createdAt.toISOString(),
        ]),
      });
    }

    if (includeAll || scope === 'products') {
      const products = await this.prisma.product.findMany({
        where: { deletedAt: null },
        include: {
          category: { select: { name: true } },
          variants: { where: { deletedAt: null } },
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      const productRows: Array<Array<string | number | boolean | null>> = [];
      for (const p of products) {
        for (const v of p.variants) {
          productRows.push([
            p.name,
            p.category.name,
            p.spf,
            p.paRating,
            p.formulation,
            v.sku,
            v.label,
            v.sizeMl,
            v.priceCents / 100,
            v.stock,
          ]);
        }
      }
      sheets.push({
        name: 'Products & Inventory',
        headers: [
          'Product',
          'Category',
          'SPF',
          'PA Rating',
          'Formulation',
          'SKU',
          'Variant',
          'Size (ml)',
          'Price (Amount)',
          'Stock Units',
        ],
        rows: productRows,
      });
    }

    if (includeAll || scope === 'inquiries') {
      const messages = await this.prisma.contactMessage.findMany({
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });
      sheets.push({
        name: 'Contact & Data Requests',
        headers: ['ID', 'Name', 'Email', 'Subject', 'Message', 'Status', 'Created At'],
        rows: messages.map((m) => [
          m.id,
          m.name,
          m.email,
          m.subject,
          m.messageSanitized,
          m.status,
          m.createdAt.toISOString(),
        ]),
      });
    }

    if (includeAll || scope === 'newsletter') {
      const subs = await this.prisma.newsletter.findMany({
        orderBy: { subscribedAt: 'desc' },
        take: 1000,
      });
      sheets.push({
        name: 'Newsletter Subscribers',
        headers: ['Email', 'Status', 'Consent Source', 'Subscribed At'],
        rows: subs.map((s) => [s.email, s.status, s.consentSource, s.subscribedAt.toISOString()]),
      });
    }

    if (includeAll || scope === 'audit') {
      const logs = await this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });
      sheets.push({
        name: 'Security & Audit Logs',
        headers: ['Action', 'Actor Email', 'Entity Type', 'Entity ID', 'IP Address', 'Created At'],
        rows: logs.map((l) => [
          l.action,
          l.actorEmail ?? '',
          l.entityType,
          l.entityId ?? '',
          l.ipAddress ?? '',
          l.createdAt.toISOString(),
        ]),
      });
    }

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_EXCEL_EXPORT',
      entityType: 'ExportReport',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      afterState: { scope, sheetCount: sheets.length },
    });

    return buildExcelWorkbookBuffer(sheets);
  }
}
