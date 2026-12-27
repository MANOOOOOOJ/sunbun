import type { Metadata } from 'next';
import { SUNBUN_BRAND } from '@sunbun/shared';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description:
    'Dermatology-aligned answers about SPF vs PA++++ ratings, dosage, mineral vs chemical filters, shelf life, shipping, returns, and GDPR/DPDP privacy.',
};

const FAQS = [
  {
    q: 'What is the difference between SPF and PA++++ ratings?',
    a: 'SPF (Sun Protection Factor) measures UVB protection against surface burning rays: SPF 15 filters ~93% of UVB, SPF 30 filters ~97%, and SPF 50 blocks ~98% when applied properly. PA++ through PA++++ measures UVA protection (PPD/Persistent Pigment Darkening) against deeper rays that cause collagen breakdown, dark spots, and pass through window glass. Sunbun SPF 50+ formulas carry PA++++ defense.',
  },
  {
    q: 'How much sunscreen should I apply and how often should I reapply?',
    a: 'Use the Two-Finger Rule for your face and neck (~2 mg/cm2 or 1/4 teaspoon), applied 15-20 minutes before stepping outdoors, and roughly 30 ml (1 shot glass) for exposed body areas. Reapply every 2 hours in daylight, or immediately after towel drying and following 40- or 80-minute swimming or sweating intervals.',
  },
  {
    q: 'Should I choose Mineral, Hybrid, or Invisible Chemical Sunbun formulas?',
    a: 'Choose 100% Mineral (Non-Nano Zinc Oxide) formulas like Petal Veil SPF 30, Velvet Cloud SPF 30, or Baby Sky SPF 50 for highly reactive, rosacea-prone, post-treatment, or pediatric (6+ months) skin. Choose Hybrid or Invisible Gel formulas (Cloud Dew SPF 50+, Sky Mist Gel SPF 50, Breeze Matte Stick) for featherlight, undetectable finish on oily skin or deeper skin tones.',
  },
  {
    q: 'Are Sunbun sunscreens oxybenzone-free, octinoxate-free, and cruelty-free?',
    a: 'Yes. Every Sunbun formula excludes oxybenzone, octinoxate, octocrylene, parabens, phthalates, and drying alcohols, and our products are never tested on animals.',
  },
  {
    q: 'Can I reapply sunscreen over makeup without smudging?',
    a: 'Yes. Breeze Matte Pore-Blur Stick SPF 50 is specifically formulated to glide over foundation or bare skin in 3-4 light passes every 2 hours without disturbing base makeup.',
  },
  {
    q: 'What is the shelf life and best storage method for sunscreen?',
    a: 'Store Sunbun tubes below 30 C away from direct sunlight or hot car interiors. Unopened sunscreens stay stable up to their printed batch expiry date (typically 24-30 months), and once opened should be finished within 12 months (12M Period-After-Opening).',
  },
  {
    q: 'How is my payment data protected and what are your shipping & refund rules?',
    a: 'Sunbun follows PCI-DSS SAQ-A: card numbers are entered exclusively on Stripe Hosted Checkout and never touch Sunbun servers. Orders over $50 qualify for free standard shipping ($5.99 flat rate under $50). Pending or Paid pre-shipment orders can be cancelled from My Account with automatic Stripe refund, and unopened products may be returned within 30 days.',
  },
  {
    q: `How do I exercise GDPR / India DPDPA privacy rights with ${SUNBUN_BRAND.name}?`,
    a: `Under GDPR and India DPDP Act 2023, you can export a portable JSON archive of your account data or permanently anonymize and delete your account directly under My Account -> Privacy, or email Data Fiduciary & Grievance Officer ${SUNBUN_BRAND.owner} at ${SUNBUN_BRAND.supportEmail}.`,
  },
];

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <Badge tone="blue">Help Center</Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
          Frequently Asked Questions
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Everything you need to know about Sunbun SPF science, daily application, orders, and data
          privacy.
        </p>
      </div>

      <div className="mt-10 space-y-4">
        {FAQS.map((item) => (
          <GlassCard key={item.q} className="p-6">
            <h2 className="text-base font-bold text-[var(--text-primary)]">{item.q}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{item.a}</p>
          </GlassCard>
        ))}
      </div>

      <div className="mt-10 text-center">
        <Link
          href="/contact"
          className="sunbun-cta-gradient inline-flex rounded-full px-6 py-2.5 text-sm font-semibold"
        >
          Still Have Questions? Contact Sunbun Care
        </Link>
      </div>
    </div>
  );
}
