import { ApiErrorDetail, ApiErrorResponse, ApiSuccessResponse, SECURITY_CONSTANTS } from '@sunbun/shared';
import { publicEnv } from './env';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];

  constructor(payload: {
    statusCode: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  }) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.statusCode = payload.statusCode;
    this.code = payload.code;
    this.details = payload.details;
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const configured = publicEnv.NEXT_PUBLIC_API_BASE_URL;
    if (
      configured.startsWith('/') ||
      configured.startsWith('http://localhost:') ||
      configured.startsWith('http://127.0.0.1:')
    ) {
      return '/api/v1';
    }
    return configured.replace(/\/+$/, '');
  }
  const internalOrigin = process.env.API_INTERNAL_URL?.trim();
  if (internalOrigin) {
    return `${internalOrigin.replace(/\/+$/, '')}/api/v1`;
  }
  return publicEnv.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, '');
}

// Single-flight refresh mutex prevents parallel 401 retries from triggering refresh token reuse detection
let refreshInFlight: Promise<boolean> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  for (const entry of cookies) {
    const idx = entry.indexOf('=');
    if (idx === -1) continue;
    const key = decodeURIComponent(entry.slice(0, idx));
    if (key === name) {
      return decodeURIComponent(entry.slice(idx + 1));
    }
  }
  return null;
}

function getCsrfCookieName(): string {
  if (typeof window !== 'undefined' && window.location.port === '3200') {
    return 'sunbun_admin_csrf';
  }
  return SECURITY_CONSTANTS.csrfCookieName;
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCookie(getCsrfCookieName());
  if (existing) {
    return existing;
  }
  try {
    const res = await fetch(`${getApiBaseUrl()}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as ApiSuccessResponse<{ csrfToken: string }>;
    return json.data.csrfToken;
  } catch {
    return null;
  }
}

async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const csrfToken = await ensureCsrfToken();
      const headers: Record<string, string> = {};
      if (csrfToken) {
        headers[SECURITY_CONSTANTS.csrfHeaderName] = csrfToken;
      }

      const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let bodyInit: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.body instanceof FormData || typeof options.body === 'string') {
      bodyInit = options.body;
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      bodyInit = JSON.stringify(options.body);
    }
  }

  if (MUTATING_METHODS.has(method) && typeof window !== 'undefined') {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set(SECURITY_CONSTANTS.csrfHeaderName, csrfToken);
    }
  }

  const url = path.startsWith('http')
    ? path
    : `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  let response = await fetch(url, {
    ...options,
    method,
    headers,
    body: bodyInit,
    credentials: 'include',
  });

  if (
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !path.includes('/auth/login') &&
    !path.includes('/auth/refresh') &&
    typeof window !== 'undefined'
  ) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      if (MUTATING_METHODS.has(method)) {
        const nextCsrf = readCookie(getCsrfCookieName());
        if (nextCsrf) {
          headers.set(SECURITY_CONSTANTS.csrfHeaderName, nextCsrf);
        }
      }
      response = await fetch(url, {
        ...options,
        method,
        headers,
        body: bodyInit,
        credentials: 'include',
      });
    }
  }

  const text = await response.text();
  const parsed = text ? (JSON.parse(text) as ApiSuccessResponse<T> | ApiErrorResponse) : null;

  if (!response.ok) {
    const errBody = parsed as ApiErrorResponse | null;
    throw new ApiClientError({
      statusCode: response.status,
      code: errBody?.code ?? 'REQUEST_FAILED',
      message: errBody?.message ?? 'Unable to complete request. Please try again.',
      details: errBody?.details,
    });
  }

  if (!parsed || !('data' in parsed)) {
    return undefined as T;
  }

  return parsed.data;
}

export async function downloadBinaryFile(path: string, fallbackFilename: string): Promise<void> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  let response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (response.status === 401 && typeof window !== 'undefined') {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      response = await fetch(url, { method: 'GET', credentials: 'include' });
    }
  }

  if (!response.ok) {
    throw new ApiClientError({
      statusCode: response.status,
      code: 'EXPORT_FAILED',
      message: 'Unable to download Excel report. Verify permissions or try again.',
    });
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackFilename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
