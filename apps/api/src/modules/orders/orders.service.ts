import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  CancelOrderDto,
  CreateOrderDto,
  OrderDto,
  PaginatedResponse,
  PaginationQueryDto,
} from '@sunbun/shared';
import { Order, OrderItem, OrderStatus, Payment, PaymentStatus, Prisma } from '@prisma/client';
import crypto from 'node:crypto';
import { sanitizePlainText } from '../../common/security/sanitize.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CouponsService } from '../coupons/coupons.service';
import { EmailService } from '../email/email.service';
import { ExportService } from '../export/export.service';
import { PaymentsService } from '../payments/payments.service';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { TelegramService } from '../telegram/telegram.service';
import { calculateOrderTotals } from './pricing.util';

type OrderWithRelations = Order & {
  items: OrderItem[];
  payments: Payment[];
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
    private readonly paymentsService: PaymentsService,
    private readonly emailService: EmailService,
    private readonly audit: AuditService,
    @Optional() private readonly telegram?: TelegramService,
    @Optional() private readonly connectivity?: ConnectivityService,
    @Optional() private readonly exportService?: ExportService,
  ) {}

  private toOrderDto(order: OrderWithRelations): OrderDto {
    const latestPayment = order.payments[0];
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      currency: order.currency,
      subtotalCents: order.subtotalCents,
      discountCents: order.discountCents,
      shippingCents: order.shippingCents,
      taxCents: order.taxCents,
      totalCents: order.totalCents,
      couponCode: order.couponCode,
      shippingAddress: order.shippingAddressSnapshot as Record<string, unknown>,
      notes: order.notes,
      paymentStatus: latestPayment?.status ?? null,
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      cancelReason: order.cancelReason,
      createdAt: order.createdAt.toISOString(),
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productNameSnapshot,
        variantLabel: item.variantLabelSnapshot,
        sku: item.skuSnapshot,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        totalPriceCents: item.totalPriceCents,
      })),
    };
  }

  private generateOrderNumber(): string {
    const year = new Date().getUTCFullYear();
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `SB-${year}-${suffix}`;
  }

  async createOrder(
    userId: string,
    dto: CreateOrderDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<OrderDto> {
    let shippingSnapshot: Prisma.InputJsonValue;

    if (dto.addressId) {
      const address = await this.prisma.address.findFirst({
        where: { id: dto.addressId, userId, deletedAt: null },
      });
      if (!address) {
        throw new NotFoundException('Shipping address not found');
      }
      shippingSnapshot = {
        label: address.label,
        recipientName: address.recipientName,
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        countryCode: address.countryCode,
      };
    } else if (dto.shippingAddress) {
      shippingSnapshot = {
        label: sanitizePlainText(dto.shippingAddress.label),
        recipientName: sanitizePlainText(dto.shippingAddress.recipientName),
        line1: sanitizePlainText(dto.shippingAddress.line1),
        line2: dto.shippingAddress.line2 ? sanitizePlainText(dto.shippingAddress.line2) : null,
        city: sanitizePlainText(dto.shippingAddress.city),
        state: sanitizePlainText(dto.shippingAddress.state),
        postalCode: sanitizePlainText(dto.shippingAddress.postalCode),
        countryCode: dto.shippingAddress.countryCode,
      };
    } else {
      throw new BadRequestException('Shipping address is required');
    }

    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: { select: { id: true, name: true, deletedAt: true } },
              },
            },
          },
        },
      },
    });

    const activeItems = (cart?.items ?? []).filter(
      (i) => i.variant.deletedAt === null && i.variant.product.deletedAt === null,
    );

    if (activeItems.length === 0) {
      throw new BadRequestException({
        code: 'CART_EMPTY',
        message: 'Your cart is empty.',
      });
    }

    // Server-side subtotal computation strictly from Variant records
    const subtotalCents = activeItems.reduce(
      (sum, item) => sum + item.variant.priceCents * item.quantity,
      0,
    );

    const evaluatedCoupon = dto.couponCode
      ? await this.couponsService.evaluateCoupon({
          code: dto.couponCode,
          subtotalCents,
          userId,
        })
      : null;

    const totals = calculateOrderTotals(subtotalCents, evaluatedCoupon?.discountCents ?? 0);
    const currency = (process.env.PAYMENT_CURRENCY || 'usd').toLowerCase();
    const cleanNotes = dto.notes ? sanitizePlainText(dto.notes) : null;

    const created = await this.prisma.$transaction(async (tx) => {
      // Atomically reserve inventory for every item
      for (const item of activeItems) {
        const reserved = await tx.variant.updateMany({
          where: {
            id: item.variantId,
            deletedAt: null,
            stock: { gte: item.quantity },
          },
          data: {
            stock: { decrement: item.quantity },
          },
        });

        if (reserved.count !== 1) {
          throw new ConflictException({
            code: 'INSUFFICIENT_STOCK',
            message: `Insufficient stock for ${item.variant.product.name} (${item.variant.label}).`,
          });
        }
      }

      // Atomically enforce coupon global & per-user limits inside transaction
      if (evaluatedCoupon) {
        const coupon = evaluatedCoupon.coupon;
        const userCount = await tx.order.count({
          where: {
            userId,
            couponId: coupon.id,
            deletedAt: null,
            status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
          },
        });
        if (userCount >= coupon.perUserLimit) {
          throw new BadRequestException('Coupon usage limit reached for your account');
        }

        const couponUpdated = await tx.coupon.updateMany({
          where: {
            id: coupon.id,
            isActive: true,
            deletedAt: null,
            ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}),
          },
          data: { usedCount: { increment: 1 } },
        });
        if (couponUpdated.count !== 1) {
          throw new ConflictException('Coupon usage limit exceeded');
        }
      }

      const order = await tx.order.create({
        data: {
          orderNumber: this.generateOrderNumber(),
          userId,
          status: OrderStatus.PENDING,
          currency,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          shippingCents: totals.shippingCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          couponId: evaluatedCoupon?.coupon.id ?? null,
          couponCode: evaluatedCoupon?.coupon.code ?? null,
          shippingAddressSnapshot: shippingSnapshot,
          notes: cleanNotes,
          items: {
            create: activeItems.map((item) => ({
              productId: item.variant.product.id,
              variantId: item.variantId,
              productNameSnapshot: item.variant.product.name,
              variantLabelSnapshot: item.variant.label,
              skuSnapshot: item.variant.sku,
              unitPriceCents: item.variant.priceCents,
              quantity: item.quantity,
              totalPriceCents: item.variant.priceCents * item.quantity,
            })),
          },
        },
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (cart) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      }

      return order;
    });

    await this.audit.log({
      actorUserId: userId,
      action: 'ORDER_CREATED',
      entityType: 'Order',
      entityId: created.id,
      ipAddress,
      userAgent,
      afterState: {
        orderNumber: created.orderNumber,
        totalCents: created.totalCents,
        couponCode: created.couponCode,
      },
    });

    const syncNotifications = (async () => {
      try {
        const meta = await this.exportService?.refreshAutoOrdersWorkbook();
        const customer = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { fullName: true, email: true },
        });
        const itemsSummary = (created.items ?? [])
          .map((item) => `${item.quantity}x ${item.productNameSnapshot} (${item.variantLabelSnapshot})`)
          .join(', ');
        const shippingCity =
          typeof shippingSnapshot === 'object' && shippingSnapshot && 'city' in shippingSnapshot
            ? String((shippingSnapshot as Record<string, unknown>).city ?? '')
            : '';

        await Promise.allSettled([
          this.telegram?.notifyOrderCreated(created.orderNumber, created.totalCents),
          this.connectivity?.notifyOrderBooked({
            orderNumber: created.orderNumber,
            customerName: customer?.fullName ?? 'Customer',
            customerEmail: customer?.email ?? 'N/A',
            totalCents: created.totalCents,
            currency: created.currency,
            status: created.status,
            itemsSummary,
            shippingCity,
            excelFileName: meta?.fileName,
          }),
        ]);
      } catch {
        // Non-blocking alert & Excel ledger refresh
      }
    })();

    await Promise.race([
      syncNotifications,
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);

    return this.toOrderDto(created);
  }

  async listOrders(
    userId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<OrderDto>> {
    const where: Prisma.OrderWhereInput = { userId, deletedAt: null };
    const skip = (query.page - 1) * query.limit;

    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: orders.map((order) => this.toOrderDto(order)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async getOrderById(userId: string, orderId: string): Promise<OrderDto> {
    // Strict IDOR protection: enforce userId ownership
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId, deletedAt: null },
      include: {
        items: true,
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.toOrderDto(order);
  }

  async cancelOrder(
    userId: string,
    orderId: string,
    dto: CancelOrderDto,
    ipAddress: string,
    userAgent: string,
  ): Promise<OrderDto> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId, deletedAt: null },
      include: {
        items: true,
        payments: { orderBy: { createdAt: 'desc' } },
        user: { select: { email: true, fullName: true } },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.PENDING && order.status !== OrderStatus.PAID) {
      throw new BadRequestException({
        code: 'ORDER_CANNOT_BE_CANCELLED',
        message: `Orders in ${order.status.toLowerCase()} status cannot be cancelled directly.`,
      });
    }

    const succeededPayment = order.payments.find(
      (p) => p.status === PaymentStatus.SUCCEEDED && p.providerPaymentIntentId,
    );

    let refunded = false;
    if (order.status === OrderStatus.PAID && succeededPayment?.providerPaymentIntentId) {
      await this.paymentsService.refundPaymentIntent(
        succeededPayment.providerPaymentIntentId,
        succeededPayment.amountCents,
      );
      refunded = true;
    }

    const cleanReason = dto.reason ? sanitizePlainText(dto.reason) : 'Cancelled by customer';
    const nextStatus = refunded ? OrderStatus.REFUNDED : OrderStatus.CANCELLED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const savedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          cancelledAt: new Date(),
          cancelReason: cleanReason,
        },
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });

      if (refunded && succeededPayment) {
        await tx.payment.update({
          where: { id: succeededPayment.id },
          data: { status: PaymentStatus.REFUNDED, refundedAt: new Date() },
        });
      }

      for (const item of order.items) {
        await tx.variant.update({
          where: { id: item.variantId },
          data: { stock: { increment: item.quantity } },
        });
      }

      if (order.couponId) {
        await tx.coupon.updateMany({
          where: { id: order.couponId, usedCount: { gt: 0 } },
          data: { usedCount: { decrement: 1 } },
        });
      }

      return savedOrder;
    });

    await this.audit.log({
      actorUserId: userId,
      actorEmail: order.user.email,
      action: refunded ? 'ORDER_CANCELLED_AND_REFUNDED' : 'ORDER_CANCELLED',
      entityType: 'Order',
      entityId: order.id,
      ipAddress,
      userAgent,
      afterState: { status: nextStatus, reason: cleanReason },
    });

    await this.emailService
      .sendOrderCancellationEmail({
        to: order.user.email,
        fullName: order.user.fullName,
        orderNumber: order.orderNumber,
        refunded,
      })
      .catch(() => undefined);

    return this.toOrderDto(updated);
  }
}
