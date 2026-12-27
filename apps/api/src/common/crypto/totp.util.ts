import crypto from 'node:crypto';
import { timingSafeEqualStrings } from './encryption.util';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

/**
 * Encodes raw bytes into unpadded RFC 4648 Base32 for authenticator apps (Google Authenticator, 1Password, etc.).
 */
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31] ?? '';
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31] ?? '';
  }

  return output;
}

/**
 * Decodes an RFC 4648 Base32 secret into raw bytes.
 */
export function base32Decode(encoded: string): Buffer {
  const clean = encoded.toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in TOTP secret');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates a fresh 160-bit (20-byte) Base32 TOTP secret.
 */
export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

/**
 * Builds an otpauth:// URI suitable for QR code rendering.
 */
export function buildOtpAuthUrl(issuer: string, accountEmail: string, base32Secret: string): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  const params = new URLSearchParams({
    secret: base32Secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/**
 * Computes a 6-digit RFC 6238 TOTP code for a given counter step.
 */
export function computeTotpForCounter(base32Secret: string, counter: number): string {
  const key = base32Decode(base32Secret);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

/**
 * Verifies a 6-digit TOTP code across a ±1 step (30s) clock drift window in constant time.
 */
export function verifyTotpToken(
  base32Secret: string,
  submittedCode: string,
  windowSteps = 1,
  nowMs = Date.now(),
): boolean {
  if (!/^\d{6}$/.test(submittedCode)) {
    return false;
  }

  const currentCounter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  let matched = false;

  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const candidate = computeTotpForCounter(base32Secret, currentCounter + offset);
    if (timingSafeEqualStrings(candidate, submittedCode)) {
      matched = true;
    }
  }

  return matched;
}
