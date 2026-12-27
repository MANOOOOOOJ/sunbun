import { describe, expect, it } from 'vitest';
import {
  addToCartSchema,
  createOrderSchema,
  registerSchema,
  SECURITY_CONSTANTS,
  SUNBUN_BRAND,
  SUNBUN_PALETTE,
  totpCodeSchema,
} from '../src';

describe('@sunbun/shared constants & schemas', () => {
  it('exposes Light Pink & Light Blue theme palette and Nisha branding', () => {
    expect(SUNBUN_BRAND.name).toBe('Sunbun');
    expect(SUNBUN_BRAND.owner).toBe('Nisha');
    expect(SUNBUN_BRAND.footerCredit).toBe('Developed by Nisha');
    expect(SUNBUN_PALETTE.lightPink).toBe('#FFD1DC');
    expect(SUNBUN_PALETTE.lightBlue).toBe('#BAE6FD');
    expect(SECURITY_CONSTANTS.maxFailedLoginAttempts).toBe(5);
  });

  it('enforces strong password and DPDP/privacy acceptance on registration', () => {
    const valid = registerSchema.safeParse({
      fullName: 'Nisha Rao',
      email: '  NISHA@Example.COM ',
      password: 'SunbunGlow!2026',
      acceptPrivacyPolicy: true,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe('nisha@example.com');
      expect(valid.data.consentMarketing).toBe(false);
    }

    const weakPassword = registerSchema.safeParse({
      fullName: 'Nisha',
      email: 'nisha@example.com',
      password: 'password123',
      acceptPrivacyPolicy: true,
    });
    expect(weakPassword.success).toBe(false);

    const noPrivacy = registerSchema.safeParse({
      fullName: 'Nisha',
      email: 'nisha@example.com',
      password: 'SunbunGlow!2026',
      acceptPrivacyPolicy: false,
    });
    expect(noPrivacy.success).toBe(false);
  });

  it('validates cart quantity limits, order address requirement, and 6-digit TOTP', () => {
    expect(
      addToCartSchema.safeParse({
        variantId: '11111111-1111-4111-8111-111111111111',
        quantity: 21,
      }).success,
    ).toBe(false);

    expect(createOrderSchema.safeParse({}).success).toBe(false);
    expect(
      createOrderSchema.safeParse({
        addressId: '11111111-1111-4111-8111-111111111111',
        couponCode: 'sunbun15',
      }).success,
    ).toBe(true);

    expect(totpCodeSchema.safeParse('123456').success).toBe(true);
    expect(totpCodeSchema.safeParse('12345').success).toBe(false);
    expect(totpCodeSchema.safeParse('abcdef').success).toBe(false);
  });
});
