/**
 * Parses configured owner administrator emails from OWNER_ADMIN_EMAIL and OWNER_ADMIN_EMAILS.
 * Supports a single email or comma/whitespace-separated allowlist for multi-admin operations.
 */
export function getConfiguredOwnerAdminEmails(): string[] {
  const combined = [process.env.OWNER_ADMIN_EMAIL, process.env.OWNER_ADMIN_EMAILS]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(',');

  const emails = new Set<string>();
  for (const part of combined.split(/[\s,;]+/)) {
    const normalized = part.trim().toLowerCase();
    if (normalized && normalized.includes('@')) {
      emails.add(normalized);
    }
  }
  return Array.from(emails);
}

/**
 * Checks whether the supplied email matches the server's configured owner admin allowlist.
 */
export function isConfiguredOwnerAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return getConfiguredOwnerAdminEmails().includes(normalized);
}
