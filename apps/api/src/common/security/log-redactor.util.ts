const SENSITIVE_KEY_PATTERN =
  /(password|pass|token|secret|authorization|cookie|csrf|totp|card|cvv|cvc|pan|iban|signature|key)/i;

const OAUTH_QUERY_PARAMS = /^(?:code|state)$/i;

/**
 * Strips CR/LF/tabs/control chars to prevent CRLF log injection from user-controlled values.
 */
export function sanitizeLogValue(input: unknown, maxLen = 160): string {
  const raw = input === null || input === undefined ? '' : String(input);
  let out = '';
  let lastSpace = false;
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127 || code === 0x2028 || code === 0x2029) {
      if (!lastSpace && out.length > 0) {
        out += ' ';
        lastSpace = true;
      }
      continue;
    }
    out += ch;
    lastSpace = ch === ' ';
  }
  const cleaned = out.trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}...` : cleaned;
}

/**
 * Redacts sensitive query parameters and strips control characters before logging URLs.
 */
export function sanitizeLogUrl(rawUrl: string): string {
  return sanitizeLogValue(rawUrl, 400).replace(
    /([?&])([a-zA-Z0-9._-]+)=([^&\s]+)/g,
    (full, sep, name) => {
      if (SENSITIVE_KEY_PATTERN.test(name) || OAUTH_QUERY_PARAMS.test(name)) {
        return `${sep}${name}=[REDACTED]`;
      }
      return full;
    },
  );
}

/**
 * Recursively clones and redacts sensitive fields so secrets, JWTs, or card values
 * never reach centralized logs or error telemetry.
 */
export function redactSensitiveObject(input: unknown, depth = 0): unknown {
  if (depth > 5 || input === null || input === undefined) {
    return input;
  }
  if (typeof input === 'string') {
    return input.length > 500 ? `${input.slice(0, 500)}...[TRUNCATED]` : input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveObject(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveObject(value, depth + 1);
      }
    }
    return out;
  }
  return input;
}
