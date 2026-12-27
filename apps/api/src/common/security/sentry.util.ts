import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { redactSensitiveObject, sanitizeLogUrl } from './log-redactor.util';

const logger = new Logger('Sentry');
let initialized = false;

/**
 * Initializes Sentry error monitoring when SENTRY_DSN is configured,
 * scrubbing cookies, Authorization headers, and PII before transmission.
 */
export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || initialized) {
    return;
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    beforeSend(event) {
      if (event.user) {
        delete event.user.email;
        delete event.user.ip_address;
      }
      if (event.request) {
        if (event.request.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.cookie;
          delete event.request.headers['x-csrf-token'];
        }
        if (event.request.url) {
          event.request.url = sanitizeLogUrl(event.request.url);
        }
        if (event.request.data) {
          event.request.data = redactSensitiveObject(event.request.data);
        }
      }
      return event;
    },
  });

  initialized = true;
  logger.log('Sentry monitoring initialized with PII scrubbing');
}

export function captureServerException(
  error: unknown,
  context?: { path?: string; method?: string; requestId?: string },
): void {
  if (!initialized) {
    return;
  }
  Sentry.withScope((scope) => {
    if (context?.requestId) scope.setTag('requestId', context.requestId);
    if (context?.method) scope.setTag('method', context.method);
    if (context?.path) scope.setTag('path', sanitizeLogUrl(context.path));
    Sentry.captureException(error);
  });
}
