import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AdminAnalyticsDto,
  AdminAuditLogDto,
  AdminAuditQueryDto,
  AdminBlogPostDto,
  AdminCouponDto,
  AdminCreateBlogPostDto,
  AdminCreateCouponDto,
  AdminCreateProductDto,
  AdminCreateVariantDto,
  AdminReviewDto,
  AdminUpdateBlogPostDto,
  AdminUpdateCouponDto,
  AdminUpdateOrderStatusDto,
  AdminUpdateProductDto,
  AdminUpdateReviewDto,
  AdminUpdateUserDto,
  AdminUpdateVariantInventoryDto,
  AdminUserSummaryDto,
  OrderDto,
  PaginatedResponse,
  PaginationQueryDto,
  ProductDetailDto,
} from '@sunbun/shared';
import { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { sanitizePlainText, sanitizeRichHtml } from '../../common/security/sanitize.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConnectivityService } from '../connectivity/connectivity.service';
import { PaymentsService } from '../payments/payments.service';
import { ProductsService } from '../products/products.service';

export interface AdminRequestMeta {
  actor: AuthenticatedPrincipal;
  ipAddress: string;
  userAgent: string;
}

const REVENUE_STATUSES: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly productsService: ProductsService,
    private readonly paymentsService: PaymentsService,
    @Optional() private readonly connectivity?: ConnectivityService,
  ) {}

  async getAnalytics(): Promise<AdminAnalyticsDto> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      revenueAgg,
      revenue30Agg,
      orderStatusGroups,
      totalCustomers,
      activeProducts,
      lowStockVariants,
      topOrderItems,
    ] = await Promise.all([
      this.prisma.order.aggregate({
        where: { deletedAt: null, status: { in: REVENUE_STATUSES } },
        _sum: { totalCents: true },
      }),
      this.prisma.order.aggregate({
        where: {
          deletedAt: null,
          status: { in: REVENUE_STATUSES },
          createdAt: { gte: thirtyDaysAgo },
        },
        _sum: { totalCents: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { id: true },
      }),
      this.prisma.user.count({ where: { deletedAt: null, role: 'CUSTOMER' } }),
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.variant.findMany({
        where: { deletedAt: null, stock: { lte: 15 }, product: { deletedAt: null } },
        include: { product: { select: { name: true } } },
        orderBy: { stock: 'asc' },
        take: 15,
      }),
      this.prisma.orderItem.groupBy({
        by: ['productId', 'productNameSnapshot'],
        where: { order: { deletedAt: null, status: { in: REVENUE_STATUSES } } },
        _sum: { quantity: true, totalPriceCents: true },
        orderBy: { _sum: { totalPriceCents: 'desc' } },
        take: 5,
      }),
    ]);

    const ordersByStatus: Record<string, number> = {};
    let totalOrders = 0;
    for (const grp of orderStatusGroups) {
      ordersByStatus[grp.status] = grp._count.id;
      totalOrders += grp._count.id;
    }

    return {
      totalRevenueCents: revenueAgg._sum.totalCents ?? 0,
      revenueLast30DaysCents: revenue30Agg._sum.totalCents ?? 0,
      totalOrders,
      ordersByStatus,
      totalCustomers,
      activeProducts,
      lowStockVariants: lowStockVariants.map((v) => ({
        id: v.id,
        sku: v.sku,
        label: v.label,
        stock: v.stock,
        productName: v.product.name,
      })),
      topProducts: topOrderItems.map((row) => ({
        productId: row.productId,
        productName: row.productNameSnapshot,
        unitsSold: row._sum.quantity ?? 0,
        revenueCents: row._sum.totalPriceCents ?? 0,
      })),
    };
  }

  async listProducts(query: PaginationQueryDto): Promise<PaginatedResponse<ProductDetailDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.ProductWhereInput = { deletedAt: null };
    const [total, items] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          variants: { where: { deletedAt: null }, orderBy: { sizeMl: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: items.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        subtitle: p.subtitle,
        description: p.description,
        spf: p.spf,
        paRating: p.paRating,
        skinTypes: p.skinTypes,
        formulation: p.formulation,
        isWaterResistant: p.isWaterResistant,
        waterResistanceMinutes: p.waterResistanceMinutes,
        keyIngredients: p.keyIngredients,
        fullIngredients: p.fullIngredients,
        howToUse: p.howToUse,
        badge: p.badge,
        isFeatured: p.isFeatured,
        isBestseller: p.isBestseller,
        averageRating: Number(p.averageRating),
        reviewCount: p.reviewCount,
        imageUrls: p.imageUrls,
        category: p.category,
        minPriceCents: p.variants[0]?.priceCents ?? 0,
        inStock: p.variants.some((v) => v.stock > 0),
        variants: p.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          label: v.label,
          sizeMl: v.sizeMl,
          priceCents: v.priceCents,
          compareAtPriceCents: v.compareAtPriceCents,
          stock: v.stock,
          inStock: v.stock > 0,
          isDefault: v.isDefault,
        })),
      })),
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

  async createProduct(dto: AdminCreateProductDto, meta: AdminRequestMeta): Promise<ProductDetailDto> {
    const existingSlug = await this.prisma.product.findUnique({
      where: { slug: dto.slug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new ConflictException('A product with this slug already exists');
    }

    const created = await this.prisma.product.create({
      data: {
        categoryId: dto.categoryId,
        name: sanitizePlainText(dto.name),
        slug: dto.slug,
        subtitle: dto.subtitle ? sanitizePlainText(dto.subtitle) : null,
        description: sanitizePlainText(dto.description),
        spf: dto.spf,
        paRating: dto.paRating,
        skinTypes: dto.skinTypes,
        formulation: dto.formulation,
        isWaterResistant: dto.isWaterResistant,
        waterResistanceMinutes: dto.waterResistanceMinutes ?? null,
        keyIngredients: dto.keyIngredients.map((i) => sanitizePlainText(i)),
        fullIngredients: sanitizePlainText(dto.fullIngredients),
        howToUse: sanitizePlainText(dto.howToUse),
        badge: dto.badge ? sanitizePlainText(dto.badge) : null,
        isFeatured: dto.isFeatured,
        isBestseller: dto.isBestseller,
        imageUrls: dto.imageUrls,
        variants: {
          create: dto.variants.map((v) => ({
            sku: v.sku,
            label: sanitizePlainText(v.label),
            sizeMl: v.sizeMl,
            priceCents: v.priceCents,
            compareAtPriceCents: v.compareAtPriceCents ?? null,
            stock: v.stock,
            isDefault: v.isDefault,
          })),
        },
      },
    });

    await this.productsService.invalidateCatalogCache();
    void this.connectivity
      ?.notifyCatalogUpdated('Created', created.name, created.slug)
      .catch(() => undefined);
    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_PRODUCT_CREATE',
      entityType: 'Product',
      entityId: created.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      afterState: { slug: created.slug, name: created.name },
    });

    return this.productsService.getProductBySlugOrId(created.id);
  }

  async updateProduct(
    productId: string,
    dto: AdminUpdateProductDto,
    meta: AdminRequestMeta,
  ): Promise<ProductDetailDto> {
    const before = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
    });
    if (!before) {
      throw new NotFoundException('Product not found');
    }

    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: {
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.name !== undefined ? { name: sanitizePlainText(dto.name) } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.subtitle !== undefined
          ? { subtitle: dto.subtitle ? sanitizePlainText(dto.subtitle) : null }
          : {}),
        ...(dto.description !== undefined
          ? { description: sanitizePlainText(dto.description) }
          : {}),
        ...(dto.spf !== undefined ? { spf: dto.spf } : {}),
        ...(dto.paRating !== undefined ? { paRating: dto.paRating } : {}),
        ...(dto.skinTypes !== undefined ? { skinTypes: dto.skinTypes } : {}),
        ...(dto.formulation !== undefined ? { formulation: dto.formulation } : {}),
        ...(dto.isWaterResistant !== undefined ? { isWaterResistant: dto.isWaterResistant } : {}),
        ...(dto.waterResistanceMinutes !== undefined
          ? { waterResistanceMinutes: dto.waterResistanceMinutes }
          : {}),
        ...(dto.keyIngredients !== undefined
          ? { keyIngredients: dto.keyIngredients.map((i) => sanitizePlainText(i)) }
          : {}),
        ...(dto.fullIngredients !== undefined
          ? { fullIngredients: sanitizePlainText(dto.fullIngredients) }
          : {}),
        ...(dto.howToUse !== undefined ? { howToUse: sanitizePlainText(dto.howToUse) } : {}),
        ...(dto.badge !== undefined
          ? { badge: dto.badge ? sanitizePlainText(dto.badge) : null }
          : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.isBestseller !== undefined ? { isBestseller: dto.isBestseller } : {}),
        ...(dto.imageUrls !== undefined ? { imageUrls: dto.imageUrls } : {}),
      },
    });

    await this.productsService.invalidateCatalogCache();
    void this.connectivity
      ?.notifyCatalogUpdated('Updated', updated.name, updated.slug)
      .catch(() => undefined);
    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_PRODUCT_UPDATE',
      entityType: 'Product',
      entityId: productId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { name: before.name, spf: before.spf, isFeatured: before.isFeatured },
      afterState: { name: updated.name, spf: updated.spf, isFeatured: updated.isFeatured },
    });

    return this.productsService.getProductBySlugOrId(productId);
  }

  async deleteProduct(productId: string, meta: AdminRequestMeta): Promise<{ deleted: true }> {
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.product.update({ where: { id: productId }, data: { deletedAt: now } }),
      this.prisma.variant.updateMany({ where: { productId }, data: { deletedAt: now } }),
    ]);

    await this.productsService.invalidateCatalogCache();
    void this.connectivity
      ?.notifyCatalogUpdated('Removed', existing.name, existing.slug)
      .catch(() => undefined);
    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_PRODUCT_DELETE',
      entityType: 'Product',
      entityId: productId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { name: existing.name, slug: existing.slug },
    });

    return { deleted: true };
  }

  async createVariant(
    productId: string,
    dto: AdminCreateVariantDto,
    meta: AdminRequestMeta,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const variant = await this.prisma.variant.create({
      data: {
        productId,
        sku: dto.sku,
        label: sanitizePlainText(dto.label),
        sizeMl: dto.sizeMl,
        priceCents: dto.priceCents,
        compareAtPriceCents: dto.compareAtPriceCents ?? null,
        stock: dto.stock,
        isDefault: dto.isDefault,
      },
    });

    await this.productsService.invalidateCatalogCache();
    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_VARIANT_CREATE',
      entityType: 'Variant',
      entityId: variant.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      afterState: { sku: variant.sku, stock: variant.stock, priceCents: variant.priceCents },
    });

    return variant;
  }

  async updateVariantInventory(
    variantId: string,
    dto: AdminUpdateVariantInventoryDto,
    meta: AdminRequestMeta,
  ) {
    const before = await this.prisma.variant.findFirst({
      where: { id: variantId, deletedAt: null },
    });
    if (!before) {
      throw new NotFoundException('Variant not found');
    }

    const updated = await this.prisma.variant.update({
      where: { id: variantId },
      data: {
        ...(dto.stock !== undefined ? { stock: dto.stock } : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.compareAtPriceCents !== undefined
          ? { compareAtPriceCents: dto.compareAtPriceCents }
          : {}),
      },
    });

    await this.productsService.invalidateCatalogCache();
    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_INVENTORY_UPDATE',
      entityType: 'Variant',
      entityId: variantId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { stock: before.stock, priceCents: before.priceCents },
      afterState: { stock: updated.stock, priceCents: updated.priceCents },
    });

    return updated;
  }

  async listOrders(
    query: PaginationQueryDto & { status?: OrderStatus },
  ): Promise<PaginatedResponse<OrderDto>> {
    const where: Prisma.OrderWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
    };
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
      items: orders.map((order) => ({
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
        paymentStatus: order.payments[0]?.status ?? null,
        cancelledAt: order.cancelledAt?.toISOString() ?? null,
        cancelReason: order.cancelReason,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          variantId: i.variantId,
          productName: i.productNameSnapshot,
          variantLabel: i.variantLabelSnapshot,
          sku: i.skuSnapshot,
          unitPriceCents: i.unitPriceCents,
          quantity: i.quantity,
          totalPriceCents: i.totalPriceCents,
        })),
      })),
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

  async updateOrderStatus(
    orderId: string,
    dto: AdminUpdateOrderStatusDto,
    meta: AdminRequestMeta,
  ): Promise<{ id: string; status: OrderStatus }> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { items: true, payments: { orderBy: { createdAt: 'desc' } } },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const nextStatus = dto.status as OrderStatus;
    const isReversing =
      (nextStatus === OrderStatus.CANCELLED || nextStatus === OrderStatus.REFUNDED) &&
      order.status !== OrderStatus.CANCELLED &&
      order.status !== OrderStatus.REFUNDED;

    if (isReversing) {
      const succeededPayment = order.payments.find(
        (p) => p.status === PaymentStatus.SUCCEEDED && p.providerPaymentIntentId,
      );
      if (nextStatus === OrderStatus.REFUNDED && succeededPayment?.providerPaymentIntentId) {
        await this.paymentsService.refundPaymentIntent(
          succeededPayment.providerPaymentIntentId,
          succeededPayment.amountCents,
        );
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: nextStatus,
            cancelledAt: new Date(),
            cancelReason: dto.reason ? sanitizePlainText(dto.reason) : 'Updated by Admin',
          },
        });
        if (nextStatus === OrderStatus.REFUNDED && succeededPayment) {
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
      });
    } else {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { status: nextStatus },
      });
    }

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_ORDER_STATUS_UPDATE',
      entityType: 'Order',
      entityId: order.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { status: order.status },
      afterState: { status: nextStatus, reason: dto.reason ?? null },
    });

    return { id: order.id, status: nextStatus };
  }

  async listUsers(query: PaginationQueryDto): Promise<PaginatedResponse<AdminUserSummaryDto>> {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    const skip = (query.page - 1) * query.limit;

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          emailVerifiedAt: true,
          totpEnabled: true,
          failedLoginAttempts: true,
          lockedUntil: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        emailVerified: Boolean(u.emailVerifiedAt),
        totpEnabled: u.totpEnabled,
        failedLoginAttempts: u.failedLoginAttempts,
        lockedUntil: u.lockedUntil?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
      })),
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

  async updateUser(
    targetUserId: string,
    dto: AdminUpdateUserDto,
    meta: AdminRequestMeta,
  ): Promise<AdminUserSummaryDto> {
    if (targetUserId === meta.actor.id && (dto.role === 'CUSTOMER' || dto.lockMinutes)) {
      throw new ForbiddenException('Administrators cannot demote or lock their own account');
    }

    const before = await this.prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
    });
    if (!before) {
      throw new NotFoundException('User not found');
    }

    const lockedUntil = dto.unlockAccount
      ? null
      : dto.lockMinutes
        ? new Date(Date.now() + dto.lockMinutes * 60 * 1000)
        : undefined;

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.unlockAccount ? { failedLoginAttempts: 0 } : {}),
        ...(lockedUntil !== undefined ? { lockedUntil } : {}),
      },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_USER_UPDATE',
      entityType: 'User',
      entityId: targetUserId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { role: before.role, lockedUntil: before.lockedUntil },
      afterState: { role: updated.role, lockedUntil: updated.lockedUntil },
    });

    return {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      role: updated.role,
      emailVerified: Boolean(updated.emailVerifiedAt),
      totpEnabled: updated.totpEnabled,
      failedLoginAttempts: updated.failedLoginAttempts,
      lockedUntil: updated.lockedUntil?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async listCoupons(): Promise<AdminCouponDto[]> {
    const coupons = await this.prisma.coupon.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    return coupons.map((c) => ({
      id: c.id,
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderCents: c.minOrderCents,
      maxDiscountCents: c.maxDiscountCents,
      usageLimit: c.usageLimit,
      perUserLimit: c.perUserLimit,
      usedCount: c.usedCount,
      isActive: c.isActive,
      startsAt: c.startsAt?.toISOString() ?? null,
      expiresAt: c.expiresAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async createCoupon(dto: AdminCreateCouponDto, meta: AdminRequestMeta): Promise<AdminCouponDto> {
    if (dto.discountType === 'PERCENTAGE' && dto.discountValue > 90) {
      throw new BadRequestException('Percentage coupons cannot exceed 90%');
    }

    const created = await this.prisma.coupon.create({
      data: {
        code: dto.code,
        description: dto.description ? sanitizePlainText(dto.description) : null,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        minOrderCents: dto.minOrderCents,
        maxDiscountCents: dto.maxDiscountCents ?? null,
        usageLimit: dto.usageLimit ?? null,
        perUserLimit: dto.perUserLimit,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        isActive: dto.isActive,
      },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_COUPON_CREATE',
      entityType: 'Coupon',
      entityId: created.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      afterState: { code: created.code, discountType: created.discountType },
    });

    return {
      id: created.id,
      code: created.code,
      description: created.description,
      discountType: created.discountType,
      discountValue: created.discountValue,
      minOrderCents: created.minOrderCents,
      maxDiscountCents: created.maxDiscountCents,
      usageLimit: created.usageLimit,
      perUserLimit: created.perUserLimit,
      usedCount: created.usedCount,
      isActive: created.isActive,
      startsAt: created.startsAt?.toISOString() ?? null,
      expiresAt: created.expiresAt?.toISOString() ?? null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateCoupon(
    couponId: string,
    dto: AdminUpdateCouponDto,
    meta: AdminRequestMeta,
  ): Promise<AdminCouponDto> {
    const before = await this.prisma.coupon.findFirst({
      where: { id: couponId, deletedAt: null },
    });
    if (!before) {
      throw new NotFoundException('Coupon not found');
    }

    const updated = await this.prisma.coupon.update({
      where: { id: couponId },
      data: {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ? sanitizePlainText(dto.description) : null }
          : {}),
        ...(dto.discountType !== undefined ? { discountType: dto.discountType } : {}),
        ...(dto.discountValue !== undefined ? { discountValue: dto.discountValue } : {}),
        ...(dto.minOrderCents !== undefined ? { minOrderCents: dto.minOrderCents } : {}),
        ...(dto.maxDiscountCents !== undefined ? { maxDiscountCents: dto.maxDiscountCents } : {}),
        ...(dto.usageLimit !== undefined ? { usageLimit: dto.usageLimit } : {}),
        ...(dto.perUserLimit !== undefined ? { perUserLimit: dto.perUserLimit } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_COUPON_UPDATE',
      entityType: 'Coupon',
      entityId: couponId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { isActive: before.isActive },
      afterState: { isActive: updated.isActive },
    });

    return {
      id: updated.id,
      code: updated.code,
      description: updated.description,
      discountType: updated.discountType,
      discountValue: updated.discountValue,
      minOrderCents: updated.minOrderCents,
      maxDiscountCents: updated.maxDiscountCents,
      usageLimit: updated.usageLimit,
      perUserLimit: updated.perUserLimit,
      usedCount: updated.usedCount,
      isActive: updated.isActive,
      startsAt: updated.startsAt?.toISOString() ?? null,
      expiresAt: updated.expiresAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async deleteCoupon(couponId: string, meta: AdminRequestMeta): Promise<{ deleted: true }> {
    const existing = await this.prisma.coupon.findFirst({
      where: { id: couponId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Coupon not found');
    }

    await this.prisma.coupon.update({
      where: { id: couponId },
      data: { deletedAt: new Date(), isActive: false },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_COUPON_DELETE',
      entityType: 'Coupon',
      entityId: couponId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { code: existing.code },
    });

    return { deleted: true };
  }

  async listReviews(query: PaginationQueryDto): Promise<PaginatedResponse<AdminReviewDto>> {
    const where: Prisma.ReviewWhereInput = { deletedAt: null };
    const skip = (query.page - 1) * query.limit;

    const [total, reviews] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        include: {
          user: { select: { fullName: true } },
          product: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: reviews.map((r) => ({
        id: r.id,
        productId: r.productId,
        productName: r.product.name,
        authorName: r.user.fullName,
        rating: r.rating,
        title: r.title,
        comment: r.commentSanitized,
        isVerifiedPurchase: r.isVerifiedPurchase,
        isApproved: r.isApproved,
        createdAt: r.createdAt.toISOString(),
      })),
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

  async updateReviewApproval(
    reviewId: string,
    dto: AdminUpdateReviewDto,
    meta: AdminRequestMeta,
  ): Promise<{ id: string; isApproved: boolean }> {
    const existing = await this.prisma.review.findFirst({
      where: { id: reviewId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Review not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.review.update({
        where: { id: reviewId },
        data: { isApproved: dto.isApproved },
      });

      const stats = await tx.review.aggregate({
        where: { productId: existing.productId, isApproved: true, deletedAt: null },
        _avg: { rating: true },
        _count: { id: true },
      });

      await tx.product.update({
        where: { id: existing.productId },
        data: {
          averageRating: Number((stats._avg.rating ?? 0).toFixed(2)),
          reviewCount: stats._count.id,
        },
      });
    });

    await this.productsService.invalidateCatalogCache();
    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_REVIEW_MODERATION',
      entityType: 'Review',
      entityId: reviewId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { isApproved: existing.isApproved },
      afterState: { isApproved: dto.isApproved },
    });

    return { id: reviewId, isApproved: dto.isApproved };
  }

  async listBlogPosts(query: PaginationQueryDto): Promise<PaginatedResponse<AdminBlogPostDto>> {
    const where: Prisma.BlogPostWhereInput = { deletedAt: null };
    const skip = (query.page - 1) * query.limit;

    const [total, posts] = await Promise.all([
      this.prisma.blogPost.count({ where }),
      this.prisma.blogPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: posts.map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt,
        contentHtml: p.contentHtml,
        coverImageUrl: p.coverImageUrl,
        authorName: p.authorName,
        tags: p.tags,
        readTimeMinutes: p.readTimeMinutes,
        isPublished: p.isPublished,
        publishedAt: p.publishedAt?.toISOString() ?? null,
        createdAt: p.createdAt.toISOString(),
      })),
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

  async createBlogPost(dto: AdminCreateBlogPostDto, meta: AdminRequestMeta): Promise<AdminBlogPostDto> {
    const created = await this.prisma.blogPost.create({
      data: {
        title: sanitizePlainText(dto.title),
        slug: dto.slug,
        excerpt: sanitizePlainText(dto.excerpt),
        contentHtml: sanitizeRichHtml(dto.contentHtml),
        coverImageUrl: dto.coverImageUrl ?? null,
        authorName: sanitizePlainText(dto.authorName),
        tags: dto.tags.map((t) => sanitizePlainText(t)),
        readTimeMinutes: dto.readTimeMinutes,
        isPublished: dto.isPublished,
        publishedAt: dto.isPublished ? new Date() : null,
      },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_BLOG_CREATE',
      entityType: 'BlogPost',
      entityId: created.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      afterState: { slug: created.slug, isPublished: created.isPublished },
    });

    return {
      id: created.id,
      title: created.title,
      slug: created.slug,
      excerpt: created.excerpt,
      contentHtml: created.contentHtml,
      coverImageUrl: created.coverImageUrl,
      authorName: created.authorName,
      tags: created.tags,
      readTimeMinutes: created.readTimeMinutes,
      isPublished: created.isPublished,
      publishedAt: created.publishedAt?.toISOString() ?? null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateBlogPost(
    postId: string,
    dto: AdminUpdateBlogPostDto,
    meta: AdminRequestMeta,
  ): Promise<AdminBlogPostDto> {
    const before = await this.prisma.blogPost.findFirst({
      where: { id: postId, deletedAt: null },
    });
    if (!before) {
      throw new NotFoundException('Blog post not found');
    }

    const updated = await this.prisma.blogPost.update({
      where: { id: postId },
      data: {
        ...(dto.title !== undefined ? { title: sanitizePlainText(dto.title) } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.excerpt !== undefined ? { excerpt: sanitizePlainText(dto.excerpt) } : {}),
        ...(dto.contentHtml !== undefined
          ? { contentHtml: sanitizeRichHtml(dto.contentHtml) }
          : {}),
        ...(dto.coverImageUrl !== undefined ? { coverImageUrl: dto.coverImageUrl } : {}),
        ...(dto.authorName !== undefined ? { authorName: sanitizePlainText(dto.authorName) } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags.map((t) => sanitizePlainText(t)) } : {}),
        ...(dto.readTimeMinutes !== undefined ? { readTimeMinutes: dto.readTimeMinutes } : {}),
        ...(dto.isPublished !== undefined
          ? {
              isPublished: dto.isPublished,
              publishedAt: dto.isPublished ? (before.publishedAt ?? new Date()) : null,
            }
          : {}),
      },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_BLOG_UPDATE',
      entityType: 'BlogPost',
      entityId: postId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { isPublished: before.isPublished },
      afterState: { isPublished: updated.isPublished },
    });

    return {
      id: updated.id,
      title: updated.title,
      slug: updated.slug,
      excerpt: updated.excerpt,
      contentHtml: updated.contentHtml,
      coverImageUrl: updated.coverImageUrl,
      authorName: updated.authorName,
      tags: updated.tags,
      readTimeMinutes: updated.readTimeMinutes,
      isPublished: updated.isPublished,
      publishedAt: updated.publishedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async deleteBlogPost(postId: string, meta: AdminRequestMeta): Promise<{ deleted: true }> {
    const existing = await this.prisma.blogPost.findFirst({
      where: { id: postId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Blog post not found');
    }

    await this.prisma.blogPost.update({
      where: { id: postId },
      data: { deletedAt: new Date(), isPublished: false },
    });

    await this.audit.log({
      actorUserId: meta.actor.id,
      actorEmail: meta.actor.email,
      action: 'ADMIN_BLOG_DELETE',
      entityType: 'BlogPost',
      entityId: postId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      beforeState: { slug: existing.slug },
    });

    return { deleted: true };
  }

  async listAuditLogs(query: AdminAuditQueryDto): Promise<PaginatedResponse<AdminAuditLogDto>> {
    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.actorEmail
        ? { actorEmail: { contains: query.actorEmail, mode: 'insensitive' } }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [total, logs] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: logs.map((l) => ({
        id: l.id,
        actorUserId: l.actorUserId,
        actorEmail: l.actorEmail,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        ipAddress: l.ipAddress,
        userAgent: l.userAgent,
        beforeState: l.beforeState,
        afterState: l.afterState,
        createdAt: l.createdAt.toISOString(),
      })),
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
}
