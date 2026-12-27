import { z } from 'zod';

/**
 * Shared Authentication & 2FA Zod schemas validated identically in Next.js forms
 * and NestJS request pipes.
 */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254);

export const passwordPolicySchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter a valid 6-digit authenticator code');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: emailSchema,
  password: passwordPolicySchema,
  acceptPrivacyPolicy: z.literal(true, {
    error: 'You must accept the Privacy Policy and Terms to create an account',
  }),
  consentMarketing: z.boolean().optional().default(false),
  turnstileToken: z.string().trim().optional(),
});

export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
  totpCode: totpCodeSchema.optional(),
  turnstileToken: z.string().trim().optional(),
});

export type LoginDto = z.infer<typeof loginSchema>;

export const mfaChallengeSchema = z.object({
  mfaToken: z.string().min(16).max(512),
  totpCode: totpCodeSchema,
});

export type MfaChallengeDto = z.infer<typeof mfaChallengeSchema>;

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16).max(256),
});

export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export type ResendVerificationDto = z.infer<typeof resendVerificationSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  turnstileToken: z.string().trim().optional(),
});

export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: passwordPolicySchema,
});

export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export const enableTotpSchema = z.object({
  totpCode: totpCodeSchema,
});

export type EnableTotpDto = z.infer<typeof enableTotpSchema>;

export const disableTotpSchema = z.object({
  password: z.string().min(1, 'Current password is required').max(128),
  totpCode: totpCodeSchema,
});

export type DisableTotpDto = z.infer<typeof disableTotpSchema>;

export const adminFirstSetupSchema = z.object({
  email: emailSchema,
  password: passwordPolicySchema,
  setupKey: z.string().trim().min(12).max(128).optional(),
});

export type AdminFirstSetupDto = z.infer<typeof adminFirstSetupSchema>;

export interface AdminSetupStatusDto {
  setupRequired: boolean;
  ownerEmail: string | null;
  ownerEmails?: string[];
  adminTwoFactorRequired: boolean;
}
