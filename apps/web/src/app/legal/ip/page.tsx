import type { Metadata } from 'next';
import { SUNBUN_BRAND } from '@sunbun/shared';
import { Award, Copyright, FileCheck2, Lock, Scale, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

export const metadata: Metadata = {
  title: 'Intellectual Property, Trademarks & Legal Rights',
  description:
    'Official brand ownership, trademark, industrial design, copyright, formulation trade-secret, and anti-counterfeiting rights notice for Sunbun.',
};

const IP_PILLARS = [
  {
    icon: Award,
    title: 'Trademarks & Service Marks (Nice Classes 03 & 35)',
    body: `The wordmark "SUNBUN™", slogan "${SUNBUN_BRAND.tagline}™", and the symmetrical Solar Lotus Bunny Crest geometric logo are proprietary brand identifiers owned exclusively by ${SUNBUN_BRAND.owner} (${SUNBUN_BRAND.name}). Any unauthorized use, confusingly similar imitation mark, or counterfeit beauty product violates applicable Trademark law and unfair-competition statutes. Federal/national ® symbols apply only upon formal grant of pending or future trademark certificates (CGPDTM / USPTO / WIPO Madrid).`,
  },
  {
    icon: Scale,
    title: 'Industrial Design & Trade Dress Protection',
    body: `Our distinctive pastel Blush Pink (#FFD1DC) to Serene Sky Blue (#BAE6FD) glassmorphic packaging palette, bespoke bottle geometry, minimalist airless pump proportions, and crest emblem trade dress are protected proprietary design assets prepared for Industrial Design / Design Patent registration.`,
  },
  {
    icon: Lock,
    title: 'Formulation Trade Secrets & Patent Rights Reserved',
    body: `Proprietary broad-spectrum UV-filter dispersions, non-nano zinc suspension stabilization, anti-white-cast emulsion ratios, and barrier complexes (Niacinamide, Ceramide NP, Ectoin, Centella) are maintained as confidential Trade Secrets under supplier NDAs, with all domestic and international patent filing rights expressly reserved to ${SUNBUN_BRAND.owner}.`,
  },
  {
    icon: Copyright,
    title: 'Copyright & Digital Storefront Ownership',
    body: `All custom product studio photography, hero imagery, scalable vector logos, Sun Safety dermatology articles, UI components, API software architecture, and database schemas are protected under copyright (© ${new Date().getFullYear()} ${SUNBUN_BRAND.name} / ${SUNBUN_BRAND.owner}, Indian Copyright Act, 1957 & US Title 17). Reproduction, scraping, mirroring, or commercial redistribution without written license is strictly forbidden.`,
  },
];

export default function IntellectualPropertyPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <Badge tone="pink">Legal &amp; Brand Protection</Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
          Intellectual Property, Trademarks &amp; Design Rights
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-xs leading-relaxed text-[var(--text-muted)]">
          Proprietor &amp; Developer: <strong>{SUNBUN_BRAND.owner}</strong> · Corporate Entity:{' '}
          <strong>{SUNBUN_BRAND.legalEntity}</strong> ({SUNBUN_BRAND.name}&trade;) · Maharashtra
          FDA {SUNBUN_BRAND.fdaForm} · Licence No. <strong>{SUNBUN_BRAND.fdaLicenceNo}</strong>{' '}
          (Valid {SUNBUN_BRAND.fdaValidity}). All Rights Reserved Worldwide.
        </p>
      </div>

      {/* Brand Trademark Specimen Showcase */}
      <GlassCard className="p-8">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2">
          <div className="flex flex-col items-center rounded-3xl border border-[var(--border-pastel)] bg-white p-6 text-center shadow-sm">
            <div className="relative h-48 w-48 overflow-hidden rounded-2xl">
              <Image
                src="/images/sunbun-emblem.jpg"
                alt="Sunbun official geometric Solar Lotus Bunny Crest trademark emblem specimen"
                fill
                sizes="192px"
                className="object-contain"
              />
            </div>
            <p className="mt-3 text-xs font-bold text-[#1E293B]">
              Official Brand Crest Artwork (TM &amp; Design Specimen)
            </p>
            <p className="text-[11px] text-[#475569]">
              Symmetrical Solar Lotus Halo + Interlocking Bunny Silhouette
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--border-pastel)] bg-white p-2 shadow-sm">
                <Image
                  src="/images/sunbun-logo.svg"
                  alt="Sunbun scalable vector mark"
                  width={48}
                  height={48}
                  className="h-12 w-12 object-contain"
                />
              </div>
              <div>
                <Badge tone="blue">Scalable Vector Mark</Badge>
                <p className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                  {SUNBUN_BRAND.name}&trade; Master Device Mark
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              This original geometric emblem and matching scalable SVG artwork combine a multi-petal
              solar corona with an interlocking twin-petal bunny silhouette framed around a
              light-refracting dewdrop core. Designed for lossless embossment on recyclable
              sunscreen tubes, outer cartons, digital favicons, and formal trademark/design-patent
              specimen submissions.
            </p>
            <div className="rounded-2xl border border-[var(--border-pastel)] bg-white/70 p-3 text-[11px] text-[#334155]">
              <strong>Statutory Disclosure:</strong> {SUNBUN_BRAND.name}&trade; claims common-law
              trademark, trade-dress, trade-secret, and copyright ownership immediately upon first
              publication. Government registration symbols (<code>&reg;</code>) and issued patent
              numbers are applied strictly after examination and grant by the competent IP office.
            </div>
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {IP_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <GlassCard key={pillar.title} className="space-y-3 p-6">
              <div className="sunbun-product-halo flex h-10 w-10 items-center justify-center rounded-2xl text-[#1E293B]">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">{pillar.title}</h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">{pillar.body}</p>
            </GlassCard>
          );
        })}
      </div>

      <GlassCard className="space-y-4 p-8 text-xs leading-relaxed text-[var(--text-muted)]">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <ShieldAlert className="h-4 w-4 text-[#D15680]" />
          <h2>Anti-Counterfeiting, Automated Scraping &amp; DMCA Takedown Procedure</h2>
        </div>
        <p>
          Unauthorized resale of diverted goods, counterfeit packaging bearing the{' '}
          {SUNBUN_BRAND.name}&trade; name or crest, hotlinking product photography, automated site
          scraping, or derivative commercial imitation will be pursued through formal cease-and-desist
          and marketplace takedown channels.
        </p>
        <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--border-pastel)] bg-white/75 p-4 text-[#334155]">
          <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2B82C9]" />
          <p>
            To report suspected trademark infringement, counterfeit listings, or submit a formal
            DMCA/Copyright notice (including sworn good-faith statement and claimant authorization),
            contact {SUNBUN_BRAND.owner}&rsquo;s legal compliance desk at{' '}
            <a href={`mailto:${SUNBUN_BRAND.supportEmail}`} className="font-semibold text-[#2B82C9] underline">
              {SUNBUN_BRAND.supportEmail}
            </a>{' '}
            with subject line <code>[IP / Legal Notice]</code>. See also our{' '}
            <Link href="/legal/terms" className="font-semibold text-[#D15680] underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/legal/privacy" className="font-semibold text-[#2B82C9] underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </GlassCard>
    </div>
  );
}
