import type { Metadata } from 'next';
import { SUNBUN_BRAND } from '@sunbun/shared';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export const metadata: Metadata = {
  title: 'Refund & Shipping Policy',
  description:
    'Sunbun shipping tiers, processing windows, self-service cancellations, cosmetic hygiene return rules, and Stripe refund timelines.',
};

export default function RefundShippingPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
      <div>
        <Badge tone="blue">Delivery &amp; Returns</Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">
          Refund &amp; Shipping Policy
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Applies to all orders placed with {SUNBUN_BRAND.name}
        </p>
      </div>

      <GlassCard className="space-y-5 p-8 text-sm leading-relaxed text-[var(--text-muted)]">
        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            1. Processing &amp; Shipping Rates
          </h2>
          <p className="mt-1">
            Orders are packed in protective temperature-shielded mailers and dispatched within{' '}
            <strong>1-2 business days</strong>. Orders totaling <strong>$50.00 USD or more</strong>{' '}
            (after promotional discounts, prior to tax) receive <strong>Free Standard Shipping</strong>.
            Orders under $50.00 carry a flat <strong>$5.99 USD</strong> shipping rate. Standard
            transit typically takes 3-6 business days.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            2. Order Cancellation Before Shipment
          </h2>
          <p className="mt-1">
            Orders in <strong>Pending</strong> or <strong>Paid</strong> status (prior to warehouse
            processing/shipment) may be cancelled directly from{' '}
            <Link href="/account" className="font-semibold text-[#D15680] underline">
              My Account &rarr; Orders
            </Link>
            . Cancelled paid orders trigger an immediate automated Stripe refund and restore
            product stock.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            3. Cosmetic Hygiene Returns &amp; Damaged Items
          </h2>
          <p className="mt-1">
            Because sunscreens are regulated topical skincare cosmetics, we accept returns on{' '}
            <strong>unopened, tamper-sealed products</strong> within <strong>30 days</strong> of
            delivery. If an item arrives damaged in transit, incorrect, or defective, email{' '}
            <a href={`mailto:${SUNBUN_BRAND.supportEmail}`} className="text-[#2B82C9] underline">
              {SUNBUN_BRAND.supportEmail}
            </a>{' '}
            with your order number within 7 days of delivery for a complimentary replacement or full
            refund.
          </p>
        </section>

        <section>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            4. Refund Settlement Timeline
          </h2>
          <p className="mt-1">
            Approved refunds are issued back exclusively to the original Stripe payment method and
            typically appear on card or bank statements within <strong>5-7 business days</strong>.
          </p>
        </section>
      </GlassCard>
    </div>
  );
}
