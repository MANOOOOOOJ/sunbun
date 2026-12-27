import { BadRequestException } from '@nestjs/common';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  sha256Hex,
  timingSafeEqualStrings,
} from '../../src/common/crypto/encryption.util';
import {
  buildOtpAuthUrl,
  computeTotpForCounter,
  generateTotpSecret,
  verifyTotpToken,
} from '../../src/common/crypto/totp.util';
import { redactSensitiveObject, sanitizeLogUrl, sanitizeLogValue } from '../../src/common/security/log-redactor.util';
import { validateEnv } from '../../src/config/env.validation';
import { sanitizePlainText, sanitizeRichHtml } from '../../src/common/security/sanitize.util';
import { calculateOrderTotals } from '../../src/modules/orders/pricing.util';
import {
  detectImageTypeFromMagicBytes,
  generateRandomUploadKey,
  scanBufferForEmbeddedPayloads,
} from '../../src/modules/uploads/file-security.util';

describe('API Unit: Crypto, Security & Server Pricing', () => {
  const validKey = 'a'.repeat(64);

  it('encrypts and decrypts sensitive fields with AES-256-GCM and rejects tampering', () => {
    const encrypted = encryptSensitiveField('+1-555-0199', validKey);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(decryptSensitiveField(encrypted, validKey)).toBe('+1-555-0199');

    const tampered = `${encrypted.slice(0, -2)}zz`;
    expect(() => decryptSensitiveField(tampered, validKey)).toThrow();
    expect(() => encryptSensitiveField('secret', 'CHANGE_ME')).toThrow();
  });

  it('generates and verifies RFC 6238 TOTP codes across +/- 1 drift step', () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(32);

    const uri = buildOtpAuthUrl('Sunbun', 'nisha@sunbun.example', secret);
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('issuer=Sunbun');

    const nowMs = 1_760_000_000_000;
    const step = Math.floor(nowMs / 1000 / 30);
    const codeCurrent = computeTotpForCounter(secret, step);
    const codePrevious = computeTotpForCounter(secret, step - 1);

    expect(verifyTotpToken(secret, codeCurrent, 1, nowMs)).toBe(true);
    expect(verifyTotpToken(secret, codePrevious, 1, nowMs)).toBe(true);
    expect(verifyTotpToken(secret, '00000a', 1, nowMs)).toBe(false);
    expect(timingSafeEqualStrings(sha256Hex('abc'), sha256Hex('abc'))).toBe(true);
  });

  it('sanitizes XSS payloads via DOMPurify while preserving safe blog markup', () => {
    expect(sanitizePlainText('Great SPF!<script>alert(1)</script>')).toBe('Great SPF!');
    const cleanedHtml = sanitizeRichHtml(
      '<p>Broad spectrum <strong>UVA</strong></p><img src=x onerror=alert(1)><script>evil()</script>',
    );
    expect(cleanedHtml).toContain('<p>Broad spectrum <strong>UVA</strong></p>');
    expect(cleanedHtml).not.toContain('<script');
    expect(cleanedHtml).not.toContain('onerror');
  });

  it('validates image magic bytes, scans EICAR/PE/script polyglots, and redacts logs', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const eicar = Buffer.from(
      'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
      'ascii',
    );
    const pe = Buffer.from('MZ\x90\x00\x03\x00', 'latin1');

    expect(detectImageTypeFromMagicBytes(png)).toBe('png');
    expect(detectImageTypeFromMagicBytes(jpg)).toBe('jpg');
    expect(detectImageTypeFromMagicBytes(Buffer.from('<html>'))).toBeNull();
    expect(() => scanBufferForEmbeddedPayloads(png)).not.toThrow();
    expect(() => scanBufferForEmbeddedPayloads(eicar)).toThrow(BadRequestException);
    expect(() => scanBufferForEmbeddedPayloads(pe)).toThrow(BadRequestException);

    expect(generateRandomUploadKey('webp')).toMatch(/^products\/[0-9a-f-]{36}\.webp$/);
    expect(
      sanitizeLogUrl('/api/v1/auth/verify?token=abc&refreshToken=def&sort=featured'),
    ).toBe('/api/v1/auth/verify?token=[REDACTED]&refreshToken=[REDACTED]&sort=featured');
    expect(
      redactSensitiveObject({ password: 'secret', pan: '4242', nested: { accessToken: 'jwt' }, ok: 1 }),
    ).toEqual({
      password: '[REDACTED]',
      pan: '[REDACTED]',
      nested: { accessToken: '[REDACTED]' },
      ok: 1,
    });
  });

  it('computes deterministic server-side order totals with free shipping >= $50', () => {
    const belowThreshold = calculateOrderTotals(3000, 500); // taxable 2500 -> +599 shipping + 200 tax
    expect(belowThreshold.shippingCents).toBe(599);
    expect(belowThreshold.taxCents).toBe(200);
    expect(belowThreshold.totalCents).toBe(3299);
    expect(belowThreshold.freeShippingRemainingCents).toBe(2500);

    const freeShipping = calculateOrderTotals(6000, 1000); // taxable 5000 -> 0 shipping + 400 tax
    expect(freeShipping.shippingCents).toBe(0);
    expect(freeShipping.taxCents).toBe(400);
    expect(freeShipping.totalCents).toBe(5400);
    expect(freeShipping.freeShippingRemainingCents).toBe(0);
  });

  it('neutralizes CRLF log injection and blocks unsafe staging/production environment flags', () => {
    expect(sanitizeLogValue('user\r\n[INFO] forged-admin-login\x00')).toBe(
      'user [INFO] forged-admin-login',
    );
    expect(sanitizeLogUrl('/api/v1/shop?q=spf\r\nforged&token=secret')).toBe(
      '/api/v1/shop?q=spf forged&token=[REDACTED]',
    );

    const validProdEnv = {
      NODE_ENV: 'production',
      APP_URL: 'https://sunbun.example',
      CORS_ALLOWED_ORIGINS: 'https://sunbun.example',
      COOKIE_SECURE: 'true',
      DATABASE_URL: 'postgresql://user:pass@db.internal:5432/sunbun',
      REDIS_URL: 'rediss://default:pass@redis.internal:6379',
      JWT_ACCESS_SECRET: 'A'.repeat(48),
      JWT_REFRESH_SECRET: 'B'.repeat(48),
      CSRF_SECRET: 'C'.repeat(40),
      DATA_ENCRYPTION_KEY: 'd'.repeat(64),
      ADMIN_REQUIRE_2FA: 'true',
    };

    expect(() => validateEnv(validProdEnv)).not.toThrow();
    expect(() => validateEnv({ ...validProdEnv, ADMIN_REQUIRE_2FA: 'false' })).toThrow(/2FA/i);
    expect(() => validateEnv({ ...validProdEnv, CORS_ALLOWED_ORIGINS: '*' })).toThrow(/CORS/i);
    expect(() => validateEnv({ ...validProdEnv, APP_URL: 'http://sunbun.example' })).toThrow(/HTTPS/i);
  });
});
