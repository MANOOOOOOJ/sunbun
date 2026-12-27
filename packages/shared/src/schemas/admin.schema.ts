import { z } from 'zod';
import {
  FORMULATION_TYPES,
  ORDER_STATUSES,
  PA_RATINGS,
  SKIN_TYPES,
  USER_ROLES,
} from '../constants';
import { paginationQuerySchema, safeTextSchema, slugSchema } from './common.schema';
import { couponCodeSchema } from './commerce.schema';

const paEnumValues = ['PA_PLUS_2', 'PA_PLUS_3', 'PA_PLUS_4'] as const;
void PA_RATINGS;

export const adminCreateVariantSchema = z.object({
  sku: z.string().trim().min(2).max(40).toUpperCase(),
  label: safeTextSchema(1, 50),
  sizeMl: z.coerce.number().int().min(1).max(2000),
  priceCents: z.coerce.number().int().min(50).max(5_000_000),
  compareAtPriceCents: z.coerce.number().int().min(50).max(5_000_000).nullable().optional(),
  stock: z.coerce.number().int().min(0).max(100_000),
  isDefault: z.boolean().optional().default(false),
});

export type AdminCreateVariantDto = z.infer<typeof adminCreateVariantSchema>;

export const adminUpdateVariantInventorySchema = z.object({
  stock: z.coerce.number().int().min(0).max(100_000).optional(),
  priceCents: z.coerce.number().int().min(50).max(5_000_000).optional(),
  compareAtPriceCents: z.coerce.number().int().min(50).max(5_000_000).nullable().optional(),
});

export type AdminUpdateVariantInventoryDto = z.infer<typeof adminUpdateVariantInventorySchema>;

export const adminCreateProductSchema = z.object({
  categoryId: z.string().uuid(),
  name: safeTextSchema(2, 140),
  slug: slugSchema,
  subtitle: safeTextSchema(2, 200).nullable().optional(),
  description: safeTextSchema(10, 4000),
  spf: z.coerce.number().int().min(10).max(100),
  paRating: z.enum(paEnumValues),
  skinTypes: z.array(z.enum(SKIN_TYPES)).min(1),
  formulation: z.enum(FORMULATION_TYPES),
  isWaterResistant: z.boolean().default(false),
  waterResistanceMinutes: z.coerce.number().int().min(10).max(240).nullable().optional(),
  keyIngredients: z.array(safeTextSchema(1, 80)).min(1),
  fullIngredients: safeTextSchema(5, 4000),
  howToUse: safeTextSchema(5, 2000),
  badge: safeTextSchema(1, 40).nullable().optional(),
  isFeatured: z.boolean().optional().default(false),
  isBestseller: z.boolean().optional().default(false),
  imageUrls: z.array(z.string().trim().min(1)).default(['/images/products/cloud-dew-fluid.jpg']),
  variants: z.array(adminCreateVariantSchema).min(1),
});

export type AdminCreateProductDto = z.infer<typeof adminCreateProductSchema>;

export const adminUpdateProductSchema = adminCreateProductSchema
  .omit({ variants: true })
  .partial();

export type AdminUpdateProductDto = z.infer<typeof adminUpdateProductSchema>;

export const adminUpdateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  reason: safeTextSchema(3, 300).optional(),
});

export type AdminUpdateOrderStatusDto = z.infer<typeof adminUpdateOrderStatusSchema>;

export const adminUpdateUserSchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  unlockAccount: z.boolean().optional(),
  lockMinutes: z.coerce.number().int().min(1).max(43200).optional(),
});

export type AdminUpdateUserDto = z.infer<typeof adminUpdateUserSchema>;

export const adminCreateCouponSchema = z.object({
  code: couponCodeSchema,
  description: safeTextSchema(2, 200).nullable().optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_CENTS']),
  discountValue: z.coerce.number().int().min(1).max(1_000_000),
  minOrderCents: z.coerce.number().int().min(0).default(0),
  maxDiscountCents: z.coerce.number().int().min(0).nullable().optional(),
  usageLimit: z.coerce.number().int().min(1).nullable().optional(),
  perUserLimit: z.coerce.number().int().min(1).max(100).default(1),
  startsAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(true),
});

export type AdminCreateCouponDto = z.infer<typeof adminCreateCouponSchema>;

export const adminUpdateCouponSchema = adminCreateCouponSchema.partial();

export type AdminUpdateCouponDto = z.infer<typeof adminUpdateCouponSchema>;

export const adminUpdateReviewSchema = z.object({
  isApproved: z.boolean(),
});

export type AdminUpdateReviewDto = z.infer<typeof adminUpdateReviewSchema>;

export const adminCreateBlogPostSchema = z.object({
  title: safeTextSchema(3, 180),
  slug: slugSchema,
  excerpt: safeTextSchema(10, 400),
  contentHtml: z.string().trim().min(10).max(50_000),
  coverImageUrl: z.string().trim().max(500).nullable().optional(),
  authorName: safeTextSchema(2, 80).default('Nisha'),
  tags: z.array(safeTextSchema(1, 40)).default([]),
  readTimeMinutes: z.coerce.number().int().min(1).max(60).default(4),
  isPublished: z.boolean().default(false),
});

export type AdminCreateBlogPostDto = z.infer<typeof adminCreateBlogPostSchema>;

export const adminUpdateBlogPostSchema = adminCreateBlogPostSchema.partial();

export type AdminUpdateBlogPostDto = z.infer<typeof adminUpdateBlogPostSchema>;

export const adminAuditQuerySchema = paginationQuerySchema.extend({
  action: z.string().trim().max(80).optional(),
  entityType: z.string().trim().max(80).optional(),
  actorEmail: z.string().trim().max(120).optional(),
});

export type AdminAuditQueryDto = z.infer<typeof adminAuditQuerySchema>;
