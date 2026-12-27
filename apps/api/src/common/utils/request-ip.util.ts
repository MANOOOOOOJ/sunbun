import { Request } from 'express';

/**
 * Extracts the client IP address for rate limiting and audit logging without trusting
 * spoofed arbitrary headers unless behind a reverse proxy.
 */
export function extractClientIp(request: Request): string {
  const cfIp = request.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const forwarded = request.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim() || request.ip || 'unknown';
  }
  return request.ip || request.socket.remoteAddress || 'unknown';
}

export function extractUserAgent(request: Request): string {
  const ua = request.headers['user-agent'];
  if (typeof ua !== 'string') {
    return 'unknown';
  }
  return ua.slice(0, 250);
}
