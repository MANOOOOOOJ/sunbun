import { z } from 'zod';
import { FORMULATION_TYPES, SKIN_TYPES } from '../constants';
import { paginationQuerySchema, safeTextSchema } from './common.schema';

const optionalBooleanParam = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((val) => (typeof val === 'boolean' ? val : val === 'true'))
  .optional();

export const PRODUCT_SORT_OPTIONS = [
  'featured',
  'bestsellers',
  'price_asc',
  'price_desc',
  'rating_desc',
  'newest',
] as const;

export type ProductSortOption = (typeof PRODUCT_SORT_OPTIONS)[number];

export const productQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(120).optional(),
  spf: z.coerce
    .number()
    .int()
    .refine((v) => v === 15 || v === 30 || v === 50, 'SPF filter must be 15, 30, or 50')
    .optional(),
  skinType: z.enum(SKIN_TYPES).optional(),
  formulation: z.enum(FORMULATION_TYPES).optional(),
  waterResistant: optionalBooleanParam,
  featured: optionalBooleanParam,
  bestseller: optionalBooleanParam,
  inStock: optionalBooleanParam,
  minPriceCents: z.coerce.number().int().min(0).max(1_000_000).optional(),
  maxPriceCents: z.coerce.number().int().min(0).max(1_000_000).optional(),
  sort: z.enum(PRODUCT_SORT_OPTIONS).default('featured'),
});

export type ProductQueryDto = z.infer<typeof productQuerySchema>;

export const createReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be 1 to 5 stars').max(5),
  title: safeTextSchema(3, 120),
  comment: safeTextSchema(10, 1500),
  turnstileToken: z.string().trim().optional(),
});

export type CreateReviewDto = z.infer<typeof createReviewSchema>;
