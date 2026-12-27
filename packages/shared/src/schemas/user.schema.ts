import { z } from 'zod';
import { passwordPolicySchema } from './auth.schema';

/**
 * Shared User Profile, Address, and GDPR/India DPDP Privacy Zod schemas.
 */

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Enter a valid phone number');

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: phoneSchema.nullable().optional(),
  consentMarketing: z.boolean().optional(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: passwordPolicySchema,
});

export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export const addressSchema = z.object({
  label: z.string().trim().min(1, 'Address label is required').max(40),
  recipientName: z.string().trim().min(2, 'Recipient name is required').max(100),
  line1: z.string().trim().min(3, 'Address line 1 is required').max(180),
  line2: z.string().trim().max(180).nullable().optional(),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State/Province is required').max(80),
  postalCode: z.string().trim().min(3, 'Postal code is required').max(20),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use a 2-letter ISO country code (e.g. IN, US)'),
  phone: phoneSchema.nullable().optional(),
  isDefault: z.boolean().optional().default(false),
});

export type AddressDto = z.infer<typeof addressSchema>;

export const updateAddressSchema = addressSchema.partial();

export type UpdateAddressDto = z.infer<typeof updateAddressSchema>;

export const deleteAccountSchema = z.object({
  password: z.string().max(128).optional(),
  confirmText: z.literal('DELETE MY ACCOUNT', {
    error: 'Type DELETE MY ACCOUNT to confirm permanent account deletion',
  }),
});

export type DeleteAccountDto = z.infer<typeof deleteAccountSchema>;
