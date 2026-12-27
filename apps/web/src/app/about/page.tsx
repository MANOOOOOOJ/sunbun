import type { Metadata } from 'next';
import { SUNBUN_BRAND } from '@sunbun/shared';
import { CheckCircle2, Droplets, HeartHandshake, Leaf, ShieldCheck, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export const metadata: Metadata = {
  title: 'About Sunbun',
  description:
    'Learn how Nisha founded Sunbun to craft broad-spectrum, zero-cast, reef-conscious daily sunscreens backed by honest ingredient science.',
};

const PILLARS = [
  {
    icon: Sparkles,
    title: 'Watery-to-Silky & Floral Microcapsules',
    body: 'Starts as a cooling watery gel and transforms into a weightless silky lotion on application, while touch-activated microcapsules release fresh Rose & Watermelon floral notes with body warmth.',
  },
  {
    icon: Droplets,
    title: 'Eco-Friendly Bamboo Lid & Refills',
    body: 'Reclaimed recycled plastic tubes topped with a sustainable bamboo cap, packaged in biodegradable boxes & labels with refill cartridges to cut single-use packaging waste over time.',
  },
  {
    icon: Leaf,
    title: '4 Ps, Warehouse & Distribution Excellence',
    body: 'Stored in our clean, temperature-controlled private warehouse and shipped via dependable road logistics across wholesalers, pharmacies, supermarkets, cosmetic stores, and online channels.',
  },
];

const QUALITY_STANDARDS = [
  `Manufactured under Maharashtra FDA Form 25 Licence ${SUNBUN_BRAND.fdaLicenceNo} (Valid ${SUNBUN_BRAND.fdaValidity})`,
  `Tagline "${SUNBUN_BRAND.campaignTagline}" · Broad-spectrum SPF 50+ PA+++ & botanical Rose + Watermelon extracts`,
  `Brand Ambassador ${SUNBUN_BRAND.brandAmbassador} & "${SUNBUN_BRAND.campaignName}" launch offer (20% off via ${SUNBUN_BRAND.campaignPromoCode} + SunBun Loyalty Points)`,
  'Future roadmap: tinted sunscreens, portable SPF sticks, lip balms with SPF, and after-sun skincare',
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <Badge tone="pink">Our Story &amp; Standards</Badge>
        <h1 className="mt-3 text-4xl font-bold text-[var(--text-primary)] sm:text-5xl">
          Sun Care Worth Looking Forward To
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-muted)]">
          Founded by <strong>{SUNBUN_BRAND.owner}</strong> ({SUNBUN_BRAND.legalEntity}),{' '}
          <strong>{SUNBUN_BRAND.name}</strong> was created because everyday sunscreen is essential
          yet too often treated as ordinary and overlooked — we designed SunBun to make daily UV
          protection uplifting, sustainable, and effortless.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <GlassCard key={pillar.title} className="p-6">
              <div className="sunbun-product-halo flex h-11 w-11 items-center justify-center rounded-2xl text-[#1E293B]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{pillar.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{pillar.body}</p>
            </GlassCard>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <GlassCard className="p-7">
          <div className="flex items-center gap-2 text-sm font-bold text-[#2B82C9]">
            <ShieldCheck className="h-5 w-5" /> Formulation &amp; Safety Promise
          </div>
          <ul className="mt-4 space-y-3 text-sm text-[var(--text-muted)]">
            {QUALITY_STANDARDS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D15680]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </GlassCard>

        <GlassCard className="flex flex-col justify-between p-7">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#D15680]">
              <HeartHandshake className="h-5 w-5" /> Company &amp; Customer Care
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
              <strong>Legal Entity:</strong> {SUNBUN_BRAND.legalEntity} ({SUNBUN_BRAND.madeIn})
              <br />
              <strong>Founder &amp; Developer:</strong> {SUNBUN_BRAND.owner}
              <br />
              <strong>Registered Office:</strong> {SUNBUN_BRAND.registeredOffice}
              <br />
              <strong>Manufacturing Unit:</strong> {SUNBUN_BRAND.manufacturingUnit}
              <br />
              <strong>Cosmetic Licence:</strong> {SUNBUN_BRAND.fdaForm} · Lic.{' '}
              {SUNBUN_BRAND.fdaLicenceNo}
              <br />
              <strong>Customer Care:</strong> {SUNBUN_BRAND.customerCarePhone} ·{' '}
              {SUNBUN_BRAND.companyEmail} ({SUNBUN_BRAND.supportEmail})
            </p>
            <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
              Channel of Distribution: SunBun Manufacturer &rarr; Wholesalers &amp; Retailers
              (Pharmacies, Supermarkets, Cosmetic Stores &amp; Online Storefront) &rarr; Consumers,
              backed by trained beauty advisors, complimentary trial samples, and temperature-controlled
              private warehousing.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/shop"
              className="sunbun-cta-gradient inline-flex rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              Shop Sunscreens
            </Link>
            <Link
              href="/sun-safety"
              className="sunbun-glass inline-flex rounded-full px-6 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
            >
              Read Sun Safety Science
            </Link>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
