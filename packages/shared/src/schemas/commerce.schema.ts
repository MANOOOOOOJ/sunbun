import { z } from 'zod';
import { COMMERCE_CONSTANTS } from '../constants';
import { safeTextSchema, uuidSchema } from './common.schema';
import { addressSchema } from './user.schema';

export const addToCartSchema = z.object({
  variantId: uuidSchema,
  quantity: z.coerce
    .number()
    .int()
    .min(1, 'Quantity must be at least 1')
    .max(COMMERCE_CONSTANTS.maxCartItemQuantity, 'Maximum 20 units per item'),
});

export type AddToCartDto = z.infer<typeof addToCartSchema>;

export const updateCartItemSchema = z.object({
  quantity: z.coerce
    .number()
    .int()
    .min(0)
    .max(COMMERCE_CONSTANTS.maxCartItemQuantity, 'Maximum 20 units per item'),
});

export type UpdateCartItemDto = z.infer<typeof updateCartItemSchema>;

export const couponCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, 'Enter a valid coupon code')
  .max(40)
  .regex(/^[A-Z0-9_-]+$/, 'Coupon code may only contain letters, numbers, hyphens, or underscores');

export const validateCouponSchema = z.object({
  code: couponCodeSchema,
});

export type ValidateCouponDto = z.infer<typeof validateCouponSchema>;

export const checkoutAddressSchema = addressSchema.omit({ label: true, isDefault: true }).extend({
  label: z.string().trim().max(40).optional().default('Checkout'),
});

export const createOrderSchema = z
  .object({
    addressId: uuidSchema.optional(),
    shippingAddress: checkoutAddressSchema.optional(),
    couponCode: couponCodeSchema.optional(),
    notes: safeTextSchema(1, 500).optional(),
  })
  .refine((data) => Boolean(data.addressId || data.shippingAddress), {
    message: 'Select a saved shipping address or provide shipping details',
    path: ['addressId'],
  });

export type CreateOrderDto = z.infer<typeof createOrderSchema>;

export const cancelOrderSchema = z.object({
  reason: safeTextSchema(3, 300).optional(),
});

export type CancelOrderDto = z.infer<typeof cancelOrderSchema>;

export const createCheckoutSessionSchema = z.object({
  orderId: uuidSchema,
});

export type CreateCheckoutSessionDto = z.infer<typeof createCheckoutSessionSchema>;
