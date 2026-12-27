import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiErrorDetail, ApiErrorResponse } from '@sunbun/shared';
import { sanitizeLogUrl } from '../security/log-redactor.util';
import { captureServerException } from '../security/sentry.util';

/**
 * Global exception filter enforcing consistent JSON error envelopes,
 * redacting URL tokens, reporting 5xx exceptions to Sentry, and omitting
 * stack traces in production.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();

    const nodeEnv = process.env.NODE_ENV ?? 'development';
    const isStrictEnv = nodeEnv === 'production' || nodeEnv === 'staging';
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let code = status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR';
    let message =
      status >= 500 ? 'An unexpected error occurred. Please try again later.' : 'Request failed';
    let details: ApiErrorDetail[] | undefined;

    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const body = exceptionResponse as Record<string, unknown>;
        if (typeof body.code === 'string') {
          code = body.code;
        }
        if (typeof body.message === 'string') {
          message = body.message;
        } else if (Array.isArray(body.message)) {
          message = 'Validation failed';
          details = body.message.map((msg) => ({ message: String(msg) }));
        }
        if (Array.isArray(body.details)) {
          details = body.details as ApiErrorDetail[];
        }
      }
    }

    const safePath = sanitizeLogUrl(request.url);

    if (status >= 500) {
      this.logger.error(
        `[${request.requestId ?? '-'}] ${request.method} ${safePath} -> ${status}`,
        !isStrictEnv && exception instanceof Error ? exception.stack : undefined,
      );
      captureServerException(exception, {
        path: safePath,
        method: request.method,
        requestId: request.requestId,
      });
      if (isStrictEnv) {
        message = 'An unexpected error occurred. Please try again later.';
        details = undefined;
      }
    }

    const payload: ApiErrorResponse = {
      success: false,
      statusCode: status,
      code,
      message,
      ...(details ? { details } : {}),
      timestamp: new Date().toISOString(),
      path: safePath,
      ...(request.requestId ? { requestId: request.requestId } : {}),
    };

    response.status(status).json(payload);
  }
}
