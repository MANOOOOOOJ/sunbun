import type { Metadata } from 'next';
import { SUNBUN_BRAND } from '@sunbun/shared';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description:
    'Terms & Conditions governing SunBun Skincare Pvt. Ltd. orders, INR pricing, bookings, cosmetic disclosures, privacy, and governing Indian law.',
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div>
        <Badge tone="pink">Legal &amp; Compliance</Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">
          Terms &amp; Conditions
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Last Updated: December 27, 2026 · Operated by {SUNBUN_BRAND.legalEntity} (Founder:{' '}
          {SUNBUN_BRAND.owner}) · FDA Lic. {SUNBUN_BRAND.fdaLicenceNo}
        </p>
      </div>

      <GlassCard className="space-y-6 p-6 text-sm leading-relaxed text-[var(--text-muted)] sm:p-8">
        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            1. Platform Acceptance, Eligibility &amp; Account Security
          </h2>
          <p className="mt-1.5">
            By browsing, creating an account, booking, or placing an order through{' '}
            {SUNBUN_BRAND.name}, you confirm that you are at least 18 years old (or shopping with
            verified parent/guardian consent), will supply accurate Indian or international delivery
            details, and will safeguard your login credentials and authenticator codes.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            2. Pricing in Indian Rupees (INR), Server Validation &amp; Coupons
          </h2>
          <p className="mt-1.5">
            All catalog prices displayed on the storefront are denominated in Indian Rupees (&#8377;)
            inclusive of applicable statutory levies unless otherwise specified. Product pricing,
            promotional markdowns (Daily Deals &amp; Holiday Season drops), coupon eligibility
            (such as <code>SUNBUN15</code>, <code>GLOW20</code>, and <code>FESTIVE25</code>),
            delivery charges, taxes, and real-time stock deductions are authoritatively calculated
            on {SUNBUN_BRAND.name}&apos;s backend server during order placement. We reserve the
            right to cancel any manipulated, automated, or abusive checkout request prior to
            dispatch.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            3. Direct Bookings, Hosted Card Payments &amp; Fulfillment
          </h2>
          <p className="mt-1.5">
            Orders may be placed either through PCI-DSS SAQ-A compliant Stripe hosted checkout or as
            a direct Order Booking routed to the SunBun Operations Console for dispatch confirmation.
            Sensitive payment card credentials never touch {SUNBUN_BRAND.legalEntity} application
            servers. Order dispatches are tracked across pan-India courier and road logistics from{' '}
            {SUNBUN_BRAND.registeredOffice}.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            4. Cosmetic Formulations, FDA Compliance &amp; Dermatological Notice
          </h2>
          <p className="mt-1.5">
            {SUNBUN_BRAND.name} mineral, hybrid, and gel sunscreens are cosmetic topical sun-care
            formulations manufactured under Maharashtra FDA Cosmetics Licence{' '}
            <strong>{SUNBUN_BRAND.fdaLicenceNo}</strong>. SPF/PA education, skin-type guidance, and
            ingredient profiles on this site are informational and do not substitute professional
            medical advice. Please verify complete INCI ingredients on each product page and conduct
            a 24-hour inner-arm patch test before first full-face application.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            5. Intellectual Property, Brand Ownership &amp; Anti-Abuse Policy
          </h2>
          <p className="mt-1.5">
            All {SUNBUN_BRAND.name}&trade; wordmarks, Solar Lotus Bunny crest artwork, product trade
            dress, proprietary formulation documentation, photography, and web software are owned
            exclusively by {SUNBUN_BRAND.legalEntity} ({SUNBUN_BRAND.owner}), with all trademark,
            design, and copyright rights reserved. Automated scraping, brute-force logins,
            counterfeit representation, and unauthorized security scanning are strictly prohibited.
            See our{' '}
            <Link href="/legal/ip" className="font-semibold text-[#D15680] underline">
              IP &amp; Trademarks Notice
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            6. Data Privacy (DPDP Act 2023 &amp; GDPR) &amp; Governing Law
          </h2>
          <p className="mt-1.5">
            Personal data collection, encrypted storage, self-service Excel export, and account
            erasure rights follow India&apos;s Digital Personal Data Protection (DPDP) Act, 2023,
            Consumer Protection (E-Commerce) Rules, 2020, and applicable GDPR standards. These Terms
            are governed by the laws of India, with disputes subject to competent courts in
            Maharashtra, India.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            7. Related Policies &amp; Official Contact
          </h2>
          <p className="mt-1.5">
            Please also review our{' '}
            <Link href="/legal/refund-shipping" className="font-semibold text-[#2B82C9] underline">
              Refund &amp; Shipping Policy
            </Link>{' '}
            and{' '}
            <Link href="/legal/privacy" className="font-semibold text-[#2B82C9] underline">
              Privacy Policy
            </Link>
            . Customer &amp; legal inquiries:{' '}
            <a
              href={`mailto:${SUNBUN_BRAND.supportEmail}`}
              className="font-semibold text-[#2B82C9] underline"
            >
              {SUNBUN_BRAND.supportEmail}
            </a>{' '}
            · {SUNBUN_BRAND.customerCarePhone}.
          </p>
        </section>
      </GlassCard>
    </div>
  );
}
