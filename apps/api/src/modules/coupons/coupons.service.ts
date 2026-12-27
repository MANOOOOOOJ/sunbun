import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CouponValidationDto } from '@sunbun/shared';
import { Coupon, DiscountType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { calculateOrderTotals } from '../orders/pricing.util';

export interface EvaluatedCoupon {
  coupon: Coupon;
  discountCents: number;
}

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluateCoupon(params: {
    code: string;
    subtotalCents: number;
    userId?: string;
  }): Promise<EvaluatedCoupon> {
    const normalizedCode = params.code.trim().toUpperCase();
    const now = new Date();

    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code: normalizedCode,
        isActive: true,
        deletedAt: null,
      },
    });

    if (!coupon) {
      throw new NotFoundException({
        code: 'COUPON_NOT_FOUND',
        message: 'Coupon code is invalid or inactive.',
      });
    }

    if (coupon.startsAt && coupon.startsAt > now) {
      throw new BadRequestException({
        code: 'COUPON_NOT_STARTED',
        message: 'This coupon is not active yet.',
      });
    }

    if (coupon.expiresAt && coupon.expiresAt <= now) {
      throw new BadRequestException({
        code: 'COUPON_EXPIRED',
        message: 'This coupon has expired.',
      });
    }

    if (params.subtotalCents < coupon.minOrderCents) {
      throw new BadRequestException({
        code: 'COUPON_MIN_ORDER',
        message: `Minimum order of $${(coupon.minOrderCents / 100).toFixed(2)} required for ${coupon.code}.`,
      });
    }

    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException({
        code: 'COUPON_USAGE_EXCEEDED',
        message: 'This coupon has reached its maximum redemption limit.',
      });
    }

    if (params.userId) {
      const userRedemptions = await this.prisma.order.count({
        where: {
          userId: params.userId,
          couponId: coupon.id,
          deletedAt: null,
          status: { notIn: ['CANCELLED', 'REFUNDED'] },
        },
      });
      if (userRedemptions >= coupon.perUserLimit) {
        throw new BadRequestException({
          code: 'COUPON_USER_LIMIT_REACHED',
          message: `You have already used ${coupon.code} the maximum number of times.`,
        });
      }
    }

    let discountCents =
      coupon.discountType === DiscountType.PERCENTAGE
        ? Math.floor((params.subtotalCents * coupon.discountValue) / 100)
        : coupon.discountValue;

    if (coupon.maxDiscountCents !== null) {
      discountCents = Math.min(discountCents, coupon.maxDiscountCents);
    }

    discountCents = Math.max(0, Math.min(discountCents, params.subtotalCents));

    return { coupon, discountCents };
  }

  async previewCouponForUser(
    code: string,
    userId: string,
  ): Promise<CouponValidationDto> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            variant: {
              include: { product: { select: { deletedAt: true } } },
            },
          },
        },
      },
    });

    const activeItems = (cart?.items ?? []).filter(
      (i) => i.variant.deletedAt === null && i.variant.product.deletedAt === null,
    );
    const subtotalCents = activeItems.reduce(
      (sum, item) => sum + item.variant.priceCents * item.quantity,
      0,
    );

    if (subtotalCents <= 0) {
      throw new BadRequestException({
        code: 'CART_EMPTY',
        message: 'Add items to your cart before applying a coupon.',
      });
    }

    const { coupon, discountCents } = await this.evaluateCoupon({
      code,
      subtotalCents,
      userId,
    });

    const totals = calculateOrderTotals(subtotalCents, discountCents);

    return {
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountCents: totals.discountCents,
      subtotalCents: totals.subtotalCents,
      shippingCents: totals.shippingCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
    };
  }
}
