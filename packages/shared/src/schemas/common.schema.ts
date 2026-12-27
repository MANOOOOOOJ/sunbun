import { z } from 'zod';
import { SECURITY_CONSTANTS } from '../constants';

/**
 * Shared Zod schemas used for request validation across both frontend forms
 * and NestJS API endpoints.
 */

export const uuidSchema = z.string().uuid('Invalid UUID identifier');

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SECURITY_CONSTANTS.maxPageSize)
    .default(SECURITY_CONSTANTS.defaultPageSize),
});

export type PaginationQueryDto = z.infer<typeof paginationQuerySchema>;

/**
 * Safe plain-text input schema stripping leading/trailing whitespace and rejecting
 * null-byte payloads. HTML sanitization happens separately via DOMPurify on rich fields.
 */
export const safeTextSchema = (min = 1, max = 500) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((val) => !val.includes('\0'), 'Invalid null byte character');
