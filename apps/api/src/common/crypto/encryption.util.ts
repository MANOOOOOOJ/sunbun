import crypto from 'node:crypto';

const VERSION_PREFIX = 'v1';

/**
 * Parses a 32-byte (64-hex-char) AES-256-GCM encryption key from environment configuration.
 * Throws if absent or malformed so sensitive fields are never written unencrypted by accident.
 */
function parseKey(hexKey: string): Buffer {
  if (!/^[0-9a-fA-F]{64}$/.test(hexKey) || hexKey.includes('CHANGE_ME')) {
    throw new Error('DATA_ENCRYPTION_KEY must be a valid 64-character hex key (32 bytes)');
  }
  return Buffer.from(hexKey, 'hex');
}

/**
 * Encrypts sensitive PII or TOTP secrets at rest using AES-256-GCM with a fresh 96-bit IV.
 */
export function encryptSensitiveField(plaintext: string, hexKey: string): string {
  const key = parseKey(hexKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${VERSION_PREFIX}:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a value previously produced by encryptSensitiveField.
 */
export function decryptSensitiveField(payload: string, hexKey: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error('Unsupported encrypted payload format');
  }

  const [, ivB64, tagB64, dataB64] = parts as [string, string, string, string];
  const key = parseKey(hexKey);
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(dataB64, 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Hashes opaque tokens (refresh tokens, reset tokens, verification tokens) with SHA-256
 * before persisting them to PostgreSQL.
 */
export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Generates a cryptographically strong URL-safe random token.
 */
export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

/**
 * Constant-time string comparison preventing timing side-channel leaks.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
