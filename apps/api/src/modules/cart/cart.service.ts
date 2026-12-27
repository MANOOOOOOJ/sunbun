import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AddToCartDto,
  CartDto,
  CartItemDto,
  COMMERCE_CONSTANTS,
  UpdateCartItemDto,
} from '@sunbun/shared';
import { Prisma } from '@prisma/client';
import { generateOpaqueToken, sha256Hex } from '../../common/crypto/encryption.util';
import { PrismaService } from '../../prisma/prisma.service';
import { calculateOrderTotals } from '../orders/pricing.util';

export interface CartIdentity {
  userId?: string;
  rawGuestToken?: string;
}

const cartInclude = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      variant: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              imageUrls: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  private toCartDto(cart: CartWithItems): CartDto {
    const items: CartItemDto[] = cart.items
      .filter((item) => item.variant.deletedAt === null && item.variant.product.deletedAt === null)
      .map((item) => {
        const unitPriceCents = item.variant.priceCents;
        return {
          id: item.id,
          variantId: item.variantId,
          productId: item.variant.product.id,
          productName: item.variant.product.name,
          productSlug: item.variant.product.slug,
          variantLabel: item.variant.label,
          sizeMl: item.variant.sizeMl,
          sku: item.variant.sku,
          imageUrl: item.variant.product.imageUrls[0] ?? null,
          unitPriceCents,
          quantity: item.quantity,
          lineTotalCents: unitPriceCents * item.quantity,
          availableStock: item.variant.stock,
          inStock: item.variant.stock >= item.quantity && item.variant.stock > 0,
        };
      });

    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
    const totals = calculateOrderTotals(subtotalCents, 0);

    return {
      id: cart.id,
      items,
      itemCount,
      subtotalCents: totals.subtotalCents,
      estimatedShippingCents: totals.shippingCents,
      estimatedTaxCents: totals.taxCents,
      estimatedTotalCents: totals.totalCents,
      freeShippingRemainingCents: totals.freeShippingRemainingCents,
    };
  }

  private async resolveOrCreateCart(
    identity: CartIdentity,
  ): Promise<{ cart: CartWithItems; newGuestToken?: string }> {
    if (identity.userId) {
      let cart = await this.prisma.cart.findUnique({
        where: { userId: identity.userId },
        include: cartInclude,
      });

      if (!cart) {
        cart = await this.prisma.cart.create({
          data: { userId: identity.userId },
          include: cartInclude,
        });
      }
      return { cart };
    }

    if (identity.rawGuestToken) {
      const existing = await this.prisma.cart.findUnique({
        where: { guestTokenHash: sha256Hex(identity.rawGuestToken) },
        include: cartInclude,
      });
      if (existing) {
        return { cart: existing };
      }
    }

    const freshToken = generateOpaqueToken(24);
    const cart = await this.prisma.cart.create({
      data: {
        guestTokenHash: sha256Hex(freshToken),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      include: cartInclude,
    });

    return { cart, newGuestToken: freshToken };
  }

  async getCart(identity: CartIdentity): Promise<{ cart: CartDto; newGuestToken?: string }> {
    const { cart, newGuestToken } = await this.resolveOrCreateCart(identity);
    return { cart: this.toCartDto(cart), newGuestToken };
  }

  async addItem(
    identity: CartIdentity,
    dto: AddToCartDto,
  ): Promise<{ cart: CartDto; newGuestToken?: string }> {
    const variant = await this.prisma.variant.findFirst({
      where: {
        id: dto.variantId,
        deletedAt: null,
        product: { deletedAt: null },
      },
      include: { product: { select: { name: true } } },
    });

    if (!variant) {
      throw new NotFoundException('Product variant not found');
    }

    const { cart, newGuestToken } = await this.resolveOrCreateCart(identity);
    const existingItem = cart.items.find((i) => i.variantId === dto.variantId);
    const desiredQty = (existingItem?.quantity ?? 0) + dto.quantity;

    if (desiredQty > COMMERCE_CONSTANTS.maxCartItemQuantity) {
      throw new BadRequestException(
        `Maximum ${COMMERCE_CONSTANTS.maxCartItemQuantity} units allowed per item`,
      );
    }

    if (desiredQty > variant.stock) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Only ${variant.stock} unit(s) of ${variant.product.name} (${variant.label}) available in stock.`,
      });
    }

    await this.prisma.cartItem.upsert({
      where: {
        cartId_variantId: {
          cartId: cart.id,
          variantId: dto.variantId,
        },
      },
      update: { quantity: desiredQty },
      create: {
        cartId: cart.id,
        variantId: dto.variantId,
        quantity: desiredQty,
      },
    });

    const refreshed = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: cartInclude,
    });

    return { cart: this.toCartDto(refreshed), newGuestToken };
  }

  async updateItem(
    identity: CartIdentity,
    itemId: string,
    dto: UpdateCartItemDto,
  ): Promise<{ cart: CartDto; newGuestToken?: string }> {
    const { cart, newGuestToken } = await this.resolveOrCreateCart(identity);
    const item = cart.items.find((i) => i.id === itemId);

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    if (dto.quantity === 0) {
      await this.prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      if (dto.quantity > item.variant.stock) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: `Only ${item.variant.stock} unit(s) available in stock.`,
        });
      }
      await this.prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity: dto.quantity },
      });
    }

    const refreshed = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: cartInclude,
    });

    return { cart: this.toCartDto(refreshed), newGuestToken };
  }

  async removeItem(
    identity: CartIdentity,
    itemId: string,
  ): Promise<{ cart: CartDto; newGuestToken?: string }> {
    const { cart, newGuestToken } = await this.resolveOrCreateCart(identity);
    const item = cart.items.find((i) => i.id === itemId);

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    await this.prisma.cartItem.delete({ where: { id: item.id } });

    const refreshed = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: cartInclude,
    });

    return { cart: this.toCartDto(refreshed), newGuestToken };
  }

  async clearCart(identity: CartIdentity): Promise<CartDto> {
    const { cart } = await this.resolveOrCreateCart(identity);
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

    const refreshed = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: cartInclude,
    });
    return this.toCartDto(refreshed);
  }

  async mergeGuestCartToUser(userId: string, rawGuestToken?: string): Promise<CartDto> {
    const userCartRes = await this.resolveOrCreateCart({ userId });

    if (!rawGuestToken) {
      return this.toCartDto(userCartRes.cart);
    }

    const guestCart = await this.prisma.cart.findUnique({
      where: { guestTokenHash: sha256Hex(rawGuestToken) },
      include: cartInclude,
    });

    if (!guestCart || guestCart.items.length === 0) {
      return this.toCartDto(userCartRes.cart);
    }

    await this.prisma.$transaction(async (tx) => {
      for (const guestItem of guestCart.items) {
        if (guestItem.variant.deletedAt || guestItem.variant.product.deletedAt) {
          continue;
        }
        const existingUserItem = userCartRes.cart.items.find(
          (i) => i.variantId === guestItem.variantId,
        );
        const combined = Math.min(
          (existingUserItem?.quantity ?? 0) + guestItem.quantity,
          guestItem.variant.stock,
          COMMERCE_CONSTANTS.maxCartItemQuantity,
        );
        if (combined <= 0) {
          continue;
        }

        await tx.cartItem.upsert({
          where: {
            cartId_variantId: {
              cartId: userCartRes.cart.id,
              variantId: guestItem.variantId,
            },
          },
          update: { quantity: combined },
          create: {
            cartId: userCartRes.cart.id,
            variantId: guestItem.variantId,
            quantity: combined,
          },
        });
      }

      await tx.cart.delete({ where: { id: guestCart.id } });
    });

    const refreshed = await this.prisma.cart.findUniqueOrThrow({
      where: { id: userCartRes.cart.id },
      include: cartInclude,
    });
    return this.toCartDto(refreshed);
  }
}
