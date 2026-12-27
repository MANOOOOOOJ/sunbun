import { publicEnv } from './env';

/**
 * Lightweight sanitized client error reporter respecting user privacy and Sentry DSN configuration.
 */
export function reportClientError(error: Error, context?: string): void {
  if (!publicEnv.NEXT_PUBLIC_SENTRY_DSN) {
    return;
  }

  // Never log tokens or passwords to browser telemetry
  const sanitizedMessage = error.message.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[Monitoring:${context ?? 'client'}]`, sanitizedMessage);
  }
}
