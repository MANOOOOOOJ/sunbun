/**
 * Normalizes managed PostgreSQL connection strings (such as Neon `-pooler` URLs)
 * so Prisma Client runs reliably in serverless environments without prepared-statement
 * or channel-binding handshake failures.
 */
export function normalizePostgresDatabaseUrl(rawUrl: string | undefined): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed || (!trimmed.startsWith('postgresql://') && !trimmed.startsWith('postgres://'))) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.searchParams.has('channel_binding')) {
      parsed.searchParams.delete('channel_binding');
    }
    if (!parsed.searchParams.has('sslmode')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    if (parsed.hostname.includes('-pooler') && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
    }
    if (!parsed.searchParams.has('connect_timeout')) {
      parsed.searchParams.set('connect_timeout', '30');
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', '30');
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}
