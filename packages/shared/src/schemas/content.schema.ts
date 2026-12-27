import { z } from 'zod';
import { emailSchema } from './auth.schema';
import { paginationQuerySchema, safeTextSchema } from './common.schema';

export const blogQuerySchema = paginationQuerySchema.extend({
  tag: z.string().trim().max(60).optional(),
  q: z.string().trim().max(100).optional(),
});

export type BlogQueryDto = z.infer<typeof blogQuerySchema>;

export const newsletterSubscribeSchema = z.object({
  email: emailSchema,
  consentSource: z.string().trim().min(1).max(40).optional().default('footer'),
});

export type NewsletterSubscribeDto = z.infer<typeof newsletterSubscribeSchema>;

export const newsletterUnsubscribeSchema = z.object({
  token: z.string().trim().min(16).max(256),
});

export type NewsletterUnsubscribeDto = z.infer<typeof newsletterUnsubscribeSchema>;

export const contactMessageSchema = z.object({
  name: safeTextSchema(2, 100),
  email: emailSchema,
  subject: safeTextSchema(3, 140),
  message: safeTextSchema(10, 3000),
  turnstileToken: z.string().trim().optional(),
});

export type ContactMessageDto = z.infer<typeof contactMessageSchema>;
