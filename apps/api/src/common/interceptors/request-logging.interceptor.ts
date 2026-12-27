import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Request, Response } from 'express';
import crypto from 'node:crypto';
import { Observable, tap } from 'rxjs';
import { sanitizeLogUrl, sanitizeLogValue } from '../security/log-redactor.util';
import { extractClientIp } from '../utils/request-ip.util';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9._-]{8,64}$/;

/**
 * Attaches an X-Request-Id header and logs sanitized request latency without logging
 * cookies, authorization headers, passwords, or payment details.
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();
    const response = http.getResponse<Response>();

    const rawRequestId = request.headers['x-request-id'];
    const requestId =
      typeof rawRequestId === 'string' && SAFE_REQUEST_ID.test(rawRequestId)
        ? rawRequestId
        : crypto.randomUUID();
    request.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);

    const startedAt = Date.now();
    const method = sanitizeLogValue(request.method, 16);
    const safeUrl = sanitizeLogUrl(request.originalUrl || request.url);
    const clientIp = sanitizeLogValue(extractClientIp(request), 64);

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - startedAt;
          this.logger.log(
            `[${requestId}] ${method} ${safeUrl} ${response.statusCode} ${durationMs}ms ip=${clientIp}`,
          );
        },
        error: () => {
          const durationMs = Date.now() - startedAt;
          this.logger.warn(
            `[${requestId}] ${method} ${safeUrl} ERR ${durationMs}ms ip=${clientIp}`,
          );
        },
      }),
    );
  }
}
