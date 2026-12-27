import type { Metadata } from 'next';
import { SUNBUN_BRAND } from '@sunbun/shared';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export const metadata: Metadata = {
  title: 'Privacy Policy (GDPR & India DPDP)',
  description:
    'How Sunbun minimizes, encrypts, and protects personal data under EU/UK GDPR and India Digital Personal Data Protection Act (DPDPA 2023).',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
      <div>
        <Badge tone="blue">GDPR &amp; India DPDPA 2023 Compliant</Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">Privacy Policy</h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Effective Date: January 1, 2026 · Data Fiduciary: {SUNBUN_BRAND.name} (Owned by{' '}
          {SUNBUN_BRAND.owner})
        </p>
      </div>

      <GlassCard className="space-y-5 p-8 text-sm leading-relaxed text-[var(--text-muted)]">
        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            1. Data Fiduciary &amp; Grievance Officer
          </h2>
          <p className="mt-1">
            {SUNBUN_BRAND.name} acts as Data Controller / Data Fiduciary. For privacy notices, data
            requests, or grievances under GDPR or India&apos;s Digital Personal Data Protection Act,
            2023 (DPDPA), contact <strong>{SUNBUN_BRAND.owner}</strong> at{' '}
            <a href={`mailto:${SUNBUN_BRAND.supportEmail}`} className="text-[#2B82C9] underline">
              {SUNBUN_BRAND.supportEmail}
            </a>{' '}
            (initial response within 72 business hours).
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            2. Data Minimization &amp; Lawful Basis
          </h2>
          <p className="mt-1">
            We collect only fields strictly required for account authentication (name, email,
            Argon2id password hash or Google OAuth identifier), delivery fulfillment (recipient
            shipping address, optional phone), and optional newsletter updates (collected only via
            explicit opt-in consent).
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            3. Encryption &amp; Payment Isolation (PCI-DSS SAQ-A)
          </h2>
          <p className="mt-1">
            Sensitive user attributes such as phone numbers and TOTP 2FA secrets are encrypted at
            rest using authenticated AES-256-GCM. Authentication cookies use{' '}
            <code>HttpOnly</code>, <code>Secure</code>, and <code>SameSite=Strict</code> flags.
            Payment card details are processed solely on Stripe&apos;s hosted checkout and never touch
            Sunbun servers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            4. Sub-Processors &amp; Essential Cookies
          </h2>
          <p className="mt-1">
            Trusted service providers process limited task data under strict security agreements:
            Stripe (checkout/refunds), Resend/SMTP (transactional order/auth emails), AWS S3 (media
            assets), Cloudflare (CDN/WAF/Turnstile anti-bot checks), and Sentry (redacted server
            error diagnostics with PII scrubbing enabled). Cookie consent controls are managed in
            our Cookie Banner and may be updated anytime.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            5. Retention Schedule &amp; Your Self-Service Rights
          </h2>
          <p className="mt-1">
            Expired refresh sessions and unreferenced guest carts are purged after 30 days; resolved
            support messages after 365 days; order accounting records are retained solely for
            statutory tax compliance. You may inspect, download a portable JSON archive of your
            data, withdraw marketing consent, or permanently delete/anonymize your account anytime
            from{' '}
            <Link href="/account" className="font-semibold text-[#D15680] underline">
              My Account &rarr; Privacy
            </Link>
            .
          </p>
        </section>
      </GlassCard>
    </div>
  );
}
