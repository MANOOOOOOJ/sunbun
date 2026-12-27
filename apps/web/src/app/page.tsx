'use client';

import {
  FloatingProduct,
  LiquidBackground,
  MagneticButton,
  ParallaxSection,
  SpringReveal,
  StatCounter,
  SUNBUN_SPRINGS,
} from '@/components/motion';

import { PaginatedResponse, ProductSummaryDto, SUNBUN_BRAND } from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Droplets,
  Flame,
  Gift,
  Leaf,
  ShieldCheck,
  Sparkles,
  Star,
  SunMedium,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { Badge } from '@/components/ui/Badge';
import { BestsellersCarousel } from '@/components/ui/BestsellersCarousel';
import { CurvedDivider } from '@/components/ui/CurvedDivider';
import { GlassCard } from '@/components/ui/GlassCard';
import { MotionReveal } from '@/components/ui/MotionReveal';
import { SkeletonCard } from '@/components/ui/SkeletonCard';


interface StudioShowcaseItem {
  id: string;
  tabLabel: string;
  title: string;
  badgeLeft: string;
  badgeRight: string;
  textureNote: string;
  imageSrc: string;
  alt: string;
  href: string;
}

const STUDIO_SHOWCASE: StudioShowcaseItem[] = [
  {
    id: 'debut',
    tabLabel: 'SUNBUN Debut',
    title: 'SUNBUN Cloud Dew Debut SPF 50+ · ₹650',
    badgeLeft: 'SUNBUN DEBUT · SPF 50+',
    badgeRight: 'PA++++ · 50g',
    textureNote:
      'Signature blush tube on frosted glass: watery-to-silky protection with zero white cast across Indian skin tones.',
    imageSrc: '/images/sunbun-debut-hero.jpg',
    alt: 'SUNBUN Cloud Dew SPF 50+ PA++++ pink blush tube debut product photo on frosted glass podium',
    href: '/products/cloud-dew-daily-fluid-spf-50',
  },
  {
    id: 'campaign',
    tabLabel: 'Sunbun Edit',
    title: 'Sunbun Cloud Veil Collection',
    badgeLeft: '32+ Indian SPF Formulas',
    badgeRight: 'From ₹349',
    textureNote: 'Air-whipped UVA/UVB protection formulated for bare skin and daily layering.',
    imageSrc: '/images/hero-sunbun.jpg',
    alt: 'Sunbun flagship pink and pastel blue sunscreen collection studio hero composition',
    href: '/shop',
  },
  {
    id: 'cloud-dew',
    tabLabel: 'Cloud Dew 50+',
    title: 'Cloud Dew Daily Fluid SPF 50+',
    badgeLeft: 'SPF 50+ PA++++',
    badgeRight: 'Hybrid Fluid',
    textureNote: 'Serum-light slip with Niacinamide 2% & Hyaluronic Acid — dry touch in 15 seconds.',
    imageSrc: '/images/products/cloud-dew-fluid.jpg',
    alt: 'Sunbun Cloud Dew Daily Fluid SPF 50+ sunscreen bottle in pastel studio light',
    href: '/products/cloud-dew-daily-fluid-spf-50',
  },
  {
    id: 'petal-veil',
    tabLabel: 'Petal Veil 30',
    title: 'Petal Veil Mineral Tint SPF 30',
    badgeLeft: 'SPF 30 PA+++',
    badgeRight: '100% Mineral Zinc',
    textureNote: 'Non-nano zinc oxide neutralizes redness with a breathable satin blush tint.',
    imageSrc: '/images/products/petal-veil-tint.jpg',
    alt: 'Sunbun Petal Veil Mineral Tint SPF 30 sunscreen tube studio portrait',
    href: '/products/petal-veil-mineral-tint-spf-30',
  },
  {
    id: 'sky-mist',
    tabLabel: 'Sky Mist 50',
    title: 'Sky Mist Invisible Gel SPF 50',
    badgeLeft: 'SPF 50 PA++++',
    badgeRight: 'Humidity Proof',
    textureNote: 'Centella & Green Tea hydrogel cools sun-heated skin with zero greasiness.',
    imageSrc: '/images/products/sky-mist-gel.jpg',
    alt: 'Sunbun Sky Mist Invisible Gel SPF 50 pump bottle studio portrait',
    href: '/products/sky-mist-invisible-gel-spf-50',
  },
];

const MARQUEE_CLAIMS = [
  "WE'VE GOT YOU COVERED!",
  '32+ INDIAN SPF FORMULAS STARTING ₹349',
  'WATERY TO SILKY MAGIC',
  'BAMBOO CAP · RECYCLED TUBE · REFILLABLE',
  'ROSE & WATERMELON MICROCAPSULES',
  'GLOW INTO SUMMER · 20% OFF CODE: GLOW20 · FESTIVE 25% OFF: FESTIVE25',
  'MAHARASHTRA FDA LIC. GC/2024/25/356789',
];

const DAILY_DEAL_HIGHLIGHTS = [
  {
    name: 'Cloud Dew Daily Fluid SPF 50+ (50g)',
    slug: 'cloud-dew-daily-fluid-spf-50',
    salePrice: '₹650',
    mrp: '₹799',
    tag: 'Save 19%',
  },
  {
    name: 'Sky Mist Invisible Gel SPF 50',
    slug: 'sky-mist-invisible-gel-spf-50',
    salePrice: '₹399',
    mrp: '₹549',
    tag: 'Save 27%',
  },
  {
    name: 'Haldi & Cica Acne-Clear Gel SPF 50',
    slug: 'haldi-cica-acne-clear-gel-spf-50',
    salePrice: '₹499',
    mrp: '₹599',
    tag: 'Flash Drop',
  },
] as const;

const HOLIDAY_OFFER_ITEMS = [
  {
    name: 'Festive Golden Pearl Glow Drops SPF 50+',
    slug: 'festive-golden-pearl-drops-spf-50',
    price: '₹799',
    perk: '+ Complimentary Shimmer Mini',
  },
  {
    name: 'Alpine Snow High-Altitude Shield Balm SPF 50+',
    slug: 'alpine-snow-altitude-balm-spf-50',
    price: '₹849',
    perk: '+ Free Winter Barrier Lip Tint',
  },
  {
    name: 'Aqua Splash Sport Lotion SPF 50+',
    slug: 'aqua-splash-sport-lotion-spf-50',
    price: '₹799',
    perk: '+ Free Travel Linen Pouch',
  },
] as const;

const TRANSFORMATION_RITUAL = [
  {
    step: '01',
    title: 'Cool Aqua Burst',
    description:
      'Breaks into an ultra-light water cushion on contact to calm warm, humid Indian skin.',
  },
  {
    step: '02',
    title: 'Microcapsule Bloom',
    description:
      'Gentle finger-blend warmth activates encapsulated Rose & Watermelon botanical extracts.',
  },
  {
    step: '03',
    title: 'Zero-Cast Silk Dry-Down',
    description:
      'Sets completely sheer in 15 seconds with zero grey cast across Fitzpatrick III–VI tones.',
  },
  {
    step: '04',
    title: 'Bamboo Refill Loop',
    description:
      'Replace only the recycled inner sleeve inside our natural bamboo-capped outer body.',
  },
] as const;

const DAILY_TIMELINE = [
  {
    time: '08:00 AM',
    slot: 'Morning Commute & Makeup Base',
    pick: 'Cloud Dew Daily Fluid SPF 50+ · ₹650',
    href: '/products/cloud-dew-daily-fluid-spf-50',
  },
  {
    time: '12:30 PM',
    slot: 'Desk-to-Sun Over-Makeup Top-Up',
    pick: 'Breeze Matte Pore-Blur Stick SPF 50 · ₹599',
    href: '/products/breeze-matte-pore-blur-stick-spf-50',
  },
  {
    time: '04:00 PM',
    slot: 'Outdoor Run, Pool & Coastal Sun',
    pick: 'Aqua Splash Sport Lotion SPF 50+ · ₹799',
    href: '/products/aqua-splash-sport-lotion-spf-50',
  },
  {
    time: '08:30 PM',
    slot: 'Screen Glow & Indoor HEV Care',
    pick: 'Lotus Dew Blue-Light Fluid SPF 50+ · ₹649',
    href: '/products/lotus-dew-bluelight-fluid-spf-50',
  },
] as const;

const SPF_SHORTCUTS = [
  {
    label: 'SPF 50+',
    subtitle: 'High UV daily & outdoor water shields',
    href: '/shop?spf=50',
    tone: 'pink' as const,
  },
  {
    label: 'SPF 30',
    subtitle: 'Cushiony mineral everyday barrier creams',
    href: '/shop?spf=30',
    tone: 'blue' as const,
  },
  {
    label: 'SPF 15',
    subtitle: 'Soft-tint lip & cheek sheer glow balms',
    href: '/shop?spf=15',
    tone: 'blend' as const,
  },
];

const SKIN_TYPE_FILTERS = [
  { label: 'Oily & Shine-Prone', href: '/shop?skinType=OILY', tag: 'Zero-Cast Gels' },
  { label: 'Dry & Barrier Care', href: '/shop?skinType=DRY', tag: 'Ceramide + Squalane' },
  { label: 'Sensitive & Reactive', href: '/shop?skinType=SENSITIVE', tag: '100% Mineral Zinc' },
  { label: 'Acne-Prone', href: '/shop?skinType=ACNE_PRONE', tag: 'Non-Comedogenic' },
];

const INGREDIENTS = [
  {
    name: 'Niacinamide 2%',
    benefit: 'Visibly evens post-sun dullness and supports healthy skin barrier resilience.',
  },
  {
    name: 'Non-Nano Zinc Oxide',
    benefit: 'Broad-spectrum mineral reflection calm enough for delicate & baby skin.',
  },
  {
    name: 'Centella & Green Tea',
    benefit: 'Soothes UV-induced heat stress while defending against oxidative daytime dullness.',
  },
  {
    name: 'Sodium Hyaluronate',
    benefit: 'Binds featherlight moisture so dry spots stay supple under high-protection filters.',
  },
];

const COMMUNITY_REVIEWS = [
  {
    author: 'Aarohi M.',
    product: 'Cloud Dew Daily Fluid SPF 50+',
    quote:
      'Finally an SPF 50+ that feels like a silky mist. Sits invisibly under tinted moisturizer with zero pilling.',
  },
  {
    author: 'Elena K.',
    product: 'Petal Veil Mineral Tint SPF 30',
    quote:
      'The sheer rosy-peach finish cancels redness on sensitive mornings and never stings around my eyes.',
  },
  {
    author: 'Rhea S.',
    product: 'Sky Mist Invisible Gel SPF 50',
    quote:
      'Humid weather holy grail. Cools on contact and leaves a soft velvet finish all afternoon.',
  },
];

const HERO_MOOD_BY_ID: Record<string, 'pink' | 'sky' | 'lavender' | 'aqua'> = {
  debut: 'pink',
  campaign: 'lavender',
  'cloud-dew': 'sky',
  'petal-veil': 'pink',
  'sky-mist': 'aqua',
};

export default function HomePage() {
  const [selectedHeroIdx, setSelectedHeroIdx] = useState(0);
  const activeShowcase = STUDIO_SHOWCASE[selectedHeroIdx] ?? STUDIO_SHOWCASE[0]!;
  const activeHeroMood = HERO_MOOD_BY_ID[activeShowcase.id] ?? 'pink';

  const { data, isLoading } = useQuery<PaginatedResponse<ProductSummaryDto>>({
    queryKey: ['products', 'home-bestsellers'],
    queryFn: () =>
      apiRequest<PaginatedResponse<ProductSummaryDto>>('/products?sort=bestsellers&limit=12'),
    retry: false,
  });

  const bestsellers = data?.items ?? [];

  return (
    <MotionConfig reducedMotion="user">
      <div>
        {/* Editorial Studio Hero */}
        <LiquidBackground variant="hero" mood={activeHeroMood} enableCursorGlow>
          <section className="relative px-4 pt-10 pb-16 sm:px-6 lg:px-8 lg:pt-14 lg:pb-20">
            <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <motion.div
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={SUNBUN_SPRINGS.gentle}
                >
                  <Badge tone="blend">
                    {SUNBUN_BRAND.campaignTagline} · SPF 15–50+ · {SUNBUN_BRAND.madeIn}
                  </Badge>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SUNBUN_SPRINGS.gentle, delay: 0.06 }}
                  className="mt-5 text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-6xl"
                >
                  {SUNBUN_BRAND.tagline},{' '}
                  <span className="bg-gradient-to-r from-[#D15680] to-[#2B82C9] bg-clip-text text-transparent">
                    weightlessly.
                  </span>
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SUNBUN_SPRINGS.gentle, delay: 0.12 }}
                  className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg"
                >
                  Introducing SunBun&apos;s watery-to-silky formula infused with soothing Rose &amp;
                  Watermelon botanical extracts and touch-activated floral microcapsules — wrapped in
                  our eco-friendly bamboo-cap recycled tube.{' '}
                  <strong className="text-[#D15680]">
                    {SUNBUN_BRAND.campaignName}: 20% off with {SUNBUN_BRAND.campaignPromoCode}.
                  </strong>
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SUNBUN_SPRINGS.gentle, delay: 0.18 }}
                  className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4"
                >
                  <MagneticButton>
                    <Link
                      href="/shop"
                      className="sunbun-cta-gradient inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold shadow-sm sm:w-auto"
                    >
                      Shop Sunscreens <ArrowRight className="h-4 w-4" />
                    </Link>
                  </MagneticButton>
                  <MagneticButton>
                    <Link
                      href="/deals"
                      className="sunbun-glass inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-[#D15680] transition hover:bg-[#FFD1DC]/35 sm:w-auto"
                    >
                      <Flame className="h-4 w-4" /> Daily Deals &amp; Holiday
                    </Link>
                  </MagneticButton>
                </motion.div>

                <motion.dl
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SUNBUN_SPRINGS.gentle, delay: 0.24 }}
                  className="mt-10 grid max-w-xl grid-cols-2 gap-4 border-t border-[var(--border-pastel)] pt-6 sm:grid-cols-4"
                >
                  <div>
                    <dt className="text-[11px] font-medium text-[var(--text-muted)]">Formulas</dt>
                    <dd className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                      <StatCounter value={32} from={12} suffix="+" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-[var(--text-muted)]">Finish</dt>
                    <dd className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                      <StatCounter value={0} from={0} suffix="% Cast" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-[var(--text-muted)]">Dry Down</dt>
                    <dd className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                      <StatCounter value={15} from={4} suffix=" sec" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-[var(--text-muted)]">Water Shield</dt>
                    <dd className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                      <StatCounter value={80} from={20} suffix=" min" />
                    </dd>
                  </div>
                </motion.dl>
              </div>

              <ParallaxSection offset={16} className="lg:col-span-6">
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...SUNBUN_SPRINGS.showcase, delay: 0.1 }}
                >
                  <GlassCard className="relative overflow-hidden p-5 shadow-[0_24px_60px_rgba(255,158,187,0.22),0_12px_30px_rgba(147,213,255,0.2)] sm:p-6">
                    <div
                      className="flex flex-wrap gap-1.5 pb-4"
                      role="tablist"
                      aria-label="Featured studio textures"
                    >
                      {STUDIO_SHOWCASE.map((item, idx) => {
                        const active = idx === selectedHeroIdx;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelectedHeroIdx(idx)}
                            className={`relative cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'text-[#1E293B]'
                                : 'bg-white/65 text-[var(--text-muted)] hover:bg-white/90'
                            }`}
                          >
                            {active ? (
                              <motion.span
                                layoutId="hero-showcase-tab-pill"
                                transition={SUNBUN_SPRINGS.tactile}
                                className="absolute inset-0 rounded-full bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] shadow-sm"
                              />
                            ) : null}
                            <span className="relative z-10">{item.tabLabel}</span>
                          </button>
                        );
                      })}
                    </div>

                    <FloatingProduct
                      floatDistance={7}
                      rotateAmplitude={1.25}
                      duration={5.6}
                      pointerDepth={9}
                    >
                      <Link
                        href={activeShowcase.href}
                        className="group relative block overflow-hidden rounded-[26px] bg-gradient-to-br from-[#FFF1F5] to-[#E0F2FE]"
                      >
                        <div className="relative aspect-[5/4] w-full overflow-hidden">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={activeShowcase.id}
                              initial={{ opacity: 0, scale: 0.94, rotate: -2.2, y: 12 }}
                              animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, rotate: 2.2, y: -10 }}
                              transition={SUNBUN_SPRINGS.showcase}
                              className="relative h-full w-full"
                            >
                              <Image
                                src={activeShowcase.imageSrc}
                                alt={activeShowcase.alt}
                                fill
                                priority
                                sizes="(max-width: 1024px) 100vw, 560px"
                                className="object-cover transition duration-700 group-hover:scale-[1.04]"
                              />
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/15 via-transparent to-[#BAE6FD]/20 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                              />
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#1E293B]/60 via-[#1E293B]/20 to-transparent"
                              />
                            </motion.div>
                          </AnimatePresence>

                          <div className="pointer-events-none absolute top-3.5 left-3.5 flex flex-wrap gap-2">
                            <Badge tone="pink">{activeShowcase.badgeLeft}</Badge>
                            <Badge tone="blue">{activeShowcase.badgeRight}</Badge>
                          </div>

                          <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-4 text-white">
                            <motion.div
                              key={`caption-${activeShowcase.id}`}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={SUNBUN_SPRINGS.gentle}
                            >
                              <p className="text-sm font-bold sm:text-base">{activeShowcase.title}</p>
                              <p className="mt-0.5 line-clamp-2 text-xs text-white/90">
                                {activeShowcase.textureNote}
                              </p>
                            </motion.div>
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#1E293B] shadow-md transition-transform group-hover:translate-x-0.5 group-hover:scale-105">
                              <ArrowRight className="h-4 w-4" />
                            </span>
                          </div>
                        </div>
                      </Link>
                    </FloatingProduct>
                  </GlassCard>
                </motion.div>
              </ParallaxSection>
            </div>
          </section>
        </LiquidBackground>

        {/* Continuous Clinical Claims Ribbon */}
        <div
          aria-label="Sunbun formulation highlights"
          className="overflow-hidden border-y border-[var(--border-pastel)] bg-white/55 py-3 backdrop-blur-md"
        >
          <div className="sunbun-marquee-track text-xs font-semibold tracking-wider text-[var(--text-primary)]">
            {[...MARQUEE_CLAIMS, ...MARQUEE_CLAIMS].map((claim, idx) => (
              <span key={`${claim}-${idx}`} className="mx-6 inline-flex items-center gap-6">
                <span>{claim}</span>
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#3B9AE1]" />
              </span>
            ))}
          </div>
        </div>

        <CurvedDivider variant="blue" />

        {/* Big Editorial Sale Banner + Daily Deals & Holiday Season Spotlight */}
        <section className="mx-auto max-w-7xl space-y-6 px-4 pt-12 pb-8 sm:px-6 lg:px-8">
          <SpringReveal>
            <LiquidBackground
              variant="banner"
              mood="pink"
              enableCursorGlow
              className="sunbun-glass rounded-[2rem] border border-[var(--border-pastel)] shadow-md"
            >
              <div className="relative min-h-[270px] w-full overflow-hidden sm:min-h-[340px]">
                <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                  <ParallaxSection offset={16} className="h-full w-full">
                    <Image
                      src="/images/sunbun-holiday-sale-banner.jpg"
                      alt="Sunbun Festive and Daily Glow Sale banner featuring pink tubes, bamboo sun stick, and glow serums"
                      fill
                      sizes="(max-width: 1280px) 100vw, 1240px"
                      className="scale-110 object-cover object-right lg:object-center"
                    />
                  </ParallaxSection>
                </div>
                <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-white/95 via-white/80 to-transparent sm:via-white/55 dark:from-slate-900/95 dark:via-slate-900/80 dark:to-transparent" />

                <div className="relative z-10 flex h-full max-w-xl flex-col justify-center p-6 sm:p-10">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="pink">FESTIVE &amp; DAILY GLOW SALE</Badge>
                    <Badge tone="blue">32+ Indian SPF Formulas · From ₹349</Badge>
                  </div>
                  <h2 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
                    Celebrate Glowing Skin Under Every Sky
                  </h2>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
                    Save up to 25% across India-formulated mineral fluids, cooling gels, sticks,
                    and festive gift drops. Free sample sachets + Pan-India shipping above ₹499.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold">
                    <span className="rounded-full bg-[#FFD1DC]/80 px-3 py-1 text-[#9D174D]">
                      SUNBUN15 · 15% Off ₹499+
                    </span>
                    <span className="rounded-full bg-[#BAE6FD]/80 px-3 py-1 text-[#1E3A8A]">
                      GLOW20 · 20% Off ₹999+
                    </span>
                    <span className="rounded-full bg-white/90 px-3 py-1 text-[#1E293B] shadow-xs">
                      FESTIVE25 · 25% Off ₹1,299+
                    </span>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <MagneticButton>
                      <Link
                        href="/deals"
                        className="sunbun-cta-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold shadow-sm"
                      >
                        <Flame className="h-3.5 w-3.5" /> Shop Daily Deals
                      </Link>
                    </MagneticButton>
                    <MagneticButton>
                      <Link
                        href="/deals#holiday-season"
                        className="sunbun-glass inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-[#1E3A8A] transition hover:bg-[#BAE6FD]/45"
                      >
                        <Gift className="h-3.5 w-3.5" /> Open Festive Season
                      </Link>
                    </MagneticButton>
                  </div>
                </div>
              </div>
            </LiquidBackground>
          </SpringReveal>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <GlassCard className="flex h-full flex-col justify-between bg-gradient-to-br from-[#FFD1DC]/55 via-white/85 to-[#FFE4EC]/50 p-6 transition hover:-translate-y-0.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="pink">
                    <Flame className="mr-1 inline h-3.5 w-3.5" /> Daily Deals
                  </Badge>
                  <span className="text-xs font-bold text-[#D15680]">Live Flash Drops</span>
                </div>
                <h3 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
                  Today&apos;s 24-Hour Glow Markdowns
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  Inside today&apos;s rotation — pair with code{' '}
                  <strong>{SUNBUN_BRAND.campaignPromoCode}</strong> for an extra 20% off orders ₹999+:
                </p>
                <div className="mt-4 space-y-2">
                  {DAILY_DEAL_HIGHLIGHTS.map((deal) => (
                    <Link
                      key={deal.slug}
                      href={`/products/${deal.slug}`}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#FFD1DC] bg-white/80 px-3.5 py-2.5 text-xs transition hover:border-[#D15680] hover:bg-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--text-primary)]">
                          {deal.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#D15680]">{deal.tag}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="font-bold text-[#1E293B]">{deal.salePrice}</span>{' '}
                        <span className="text-[11px] line-through text-[var(--text-muted)]">
                          {deal.mrp}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
              <Link
                href="/deals"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#9D174D] hover:underline"
              >
                Explore all 32+ formulas in Daily Deals <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </GlassCard>

            <GlassCard className="flex h-full flex-col justify-between bg-gradient-to-br from-[#BAE6FD]/55 via-white/85 to-[#E0F2FE]/60 p-6 transition hover:-translate-y-0.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="blue">
                    <Gift className="mr-1 inline h-3.5 w-3.5" /> Holiday Season
                  </Badge>
                  <span className="text-xs font-bold text-[#2B82C9]">Code: FESTIVE25</span>
                </div>
                <h3 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
                  What&apos;s Inside Our Festive Sun Edits
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  Curated holiday travel &amp; celebration exclusives bundled with complimentary
                  pouches and 25% savings above ₹1,299:
                </p>
                <div className="mt-4 space-y-2">
                  {HOLIDAY_OFFER_ITEMS.map((item) => (
                    <Link
                      key={item.slug}
                      href={`/products/${item.slug}`}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#BAE6FD] bg-white/80 px-3.5 py-2.5 text-xs transition hover:border-[#2B82C9] hover:bg-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#2B82C9]">{item.perk}</p>
                      </div>
                      <span className="shrink-0 font-bold text-[#1E293B]">{item.price}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <Link
                href="/deals#holiday-season"
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] hover:underline"
              >
                Open Holiday Season Vault &amp; Gifts <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </GlassCard>
          </div>
        </section>

        {/* Bestsellers Carousel */}
        <section className="bg-[#E0F2FE]/30 px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            {isLoading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : bestsellers.length > 0 ? (
              <BestsellersCarousel products={bestsellers} />
            ) : (
              <GlassCard className="flex flex-col items-center justify-between gap-4 p-8 text-center sm:flex-row sm:text-left">
                <div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)]">
                    Explore All 8 Sunbun Formulas
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Browse our full SPF 15–50+ catalog with live filters by skin type &amp; finish.
                  </p>
                </div>
                <Link
                  href="/shop"
                  className="sunbun-cta-gradient shrink-0 rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Open Shop
                </Link>
              </GlassCard>
            )}
          </div>
        </section>

        <CurvedDivider variant="canvas" />

        {/* Shop by SPF & Skin Type */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <MotionReveal>
            <div className="text-center">
              <Badge tone="pink">Personalized Protection</Badge>
              <h2 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">
                Shop by SPF &amp; Skin Type
              </h2>
            </div>
          </MotionReveal>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {SPF_SHORTCUTS.map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ ...SUNBUN_SPRINGS.gentle, delay: idx * 0.08 }}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.985 }}
              >
                <Link href={item.href}>
                  <GlassCard className="flex h-full items-center justify-between p-6 transition">
                    <div>
                      <Badge tone={item.tone}>{item.label}</Badge>
                      <p className="mt-3 text-sm font-medium text-[var(--text-muted)]">
                        {item.subtitle}
                      </p>
                    </div>
                    <ArrowRight className="h-5 w-5 text-[#2B82C9]" />
                  </GlassCard>
                </Link>
              </motion.div>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SKIN_TYPE_FILTERS.map((skin, idx) => (
              <motion.div
                key={skin.label}
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ ...SUNBUN_SPRINGS.gentle, delay: idx * 0.06 }}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.985 }}
              >
                <Link href={skin.href}>
                  <GlassCard className="p-5 transition hover:border-[#3B9AE1]">
                    <p className="text-xs font-semibold text-[#D15680]">{skin.tag}</p>
                    <p className="mt-1 text-base font-bold text-[var(--text-primary)]">{skin.label}</p>
                  </GlassCard>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        <CurvedDivider variant="pink" />

        {/* Ingredient Highlights */}
        <section className="bg-[#FFD1DC]/20 px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <MotionReveal>
              <div className="max-w-2xl">
                <Badge tone="blue">Skin-First Chemistry</Badge>
                <h2 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">
                  Thoughtful Ingredients Inside Every Drop
                </h2>
              </div>
            </MotionReveal>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {INGREDIENTS.map((ing, idx) => (
                <MotionReveal key={ing.name} delay={idx * 0.07}>
                  <GlassCard className="h-full p-6 transition hover:-translate-y-1">
                    <div className="sunbun-product-halo flex h-11 w-11 items-center justify-center rounded-2xl text-[#1E293B]">
                      {idx % 2 === 0 ? (
                        <Droplets className="h-5 w-5" />
                      ) : (
                        <Sparkles className="h-5 w-5" />
                      )}
                    </div>
                    <h3 className="mt-4 text-base font-bold text-[var(--text-primary)]">
                      {ing.name}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                      {ing.benefit}
                    </p>
                  </GlassCard>
                </MotionReveal>
              ))}
            </div>
          </div>
        </section>

        <CurvedDivider variant="canvas" />

        {/* Signature USP, Shraddha Kapoor Campaign & Competitor Matrix */}
        <section className="mx-auto max-w-7xl space-y-10 px-4 py-16 sm:px-6 lg:px-8">
          <MotionReveal>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <GlassCard className="p-6">
                <Badge tone="pink">Water-to-Milk Innovation</Badge>
                <h2 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                  Temperature-Activated &amp; Silky Finish
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  Starts as a cooling watery gel and transforms into a weightless, non-greasy
                  silky lotion while touch-activated microcapsules release fresh Rose &amp;
                  Watermelon floral notes with body warmth.
                </p>
              </GlassCard>

              <GlassCard className="p-6">
                <Badge tone="blue">Eco-Conscious Design USP</Badge>
                <h2 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                  Bamboo Lid, Recycled Tube &amp; Refills
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  Crafted from reclaimed plastic waste streams, sealed with an eco-friendly bamboo
                  cap, boxed in biodegradable cartons &amp; labels, and paired with refill
                  cartridges to minimize single-use waste.
                </p>
              </GlassCard>

              <GlassCard className="bg-gradient-to-br from-[#FFD1DC]/45 to-[#BAE6FD]/45 p-6">
                <Badge tone="blend">Brand Ambassador · {SUNBUN_BRAND.campaignName}</Badge>
                <h2 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                  Featuring {SUNBUN_BRAND.brandAmbassador}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  Representing SunBun&apos;s cheerful, fresh, and youthful spirit — turning daily
                  SPF into something uplifting. Claim 20% off first orders with{' '}
                  <strong>{SUNBUN_BRAND.campaignPromoCode}</strong>, complimentary sample sachets,
                  and earn SunBun Loyalty Points on every purchase.
                </p>
              </GlassCard>
            </div>
          </MotionReveal>

          {/* 4-Step Watery-to-Silky Transformation Ritual */}
          <MotionReveal>
            <GlassCard className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Badge tone="pink">Sensory Engineering</Badge>
                  <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                    The 4-Step Watery-to-Silky SunBun Ritual
                  </h2>
                </div>
                <Link href="/about" className="text-xs font-semibold text-[#2B82C9] hover:underline">
                  Company profile &amp; Maharashtra FDA licence &rarr;
                </Link>
              </div>
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {TRANSFORMATION_RITUAL.map((step) => (
                  <div
                    key={step.step}
                    className="rounded-3xl border border-[var(--border-pastel)] bg-white/75 p-5 shadow-xs transition hover:-translate-y-0.5"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#FFD1DC] to-[#BAE6FD] text-xs font-bold text-[#1E293B]">
                      {step.step}
                    </span>
                    <h3 className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                      {step.description}
                    </p>
                  </div>
                ))}
              </div>
            </GlassCard>
          </MotionReveal>

          {/* Clean Standards + All-Day Indian Sun Protection Routine */}
          <MotionReveal delay={0.05}>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="flex flex-col justify-between bg-gradient-to-br from-[#FFD1DC]/35 via-white/85 to-[#BAE6FD]/35 p-6 lg:col-span-5">
                <div>
                  <Badge tone="blue">Clinical &amp; Eco Standards</Badge>
                  <h2 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
                    Built Without Shortcuts or Cast
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    Every batch is manufactured in India under Maharashtra FDA Form 25 cosmetic
                    licensing ({SUNBUN_BRAND.fdaLicenceNo}) and dermatologically tested across Indian
                    humidity, monsoon, and altitude profiles.
                  </p>
                  <ul className="mt-5 space-y-2.5 text-xs text-[var(--text-primary)]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D15680]" />
                      <span>
                        Zero white or grey cast validated on Fitzpatrick III–VI skin tones
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2B82C9]" />
                      <span>
                        Oxybenzone-free, Octinoxate-free, paraben-free &amp; 100% cruelty-free
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Leaf className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                      <span>
                        Refillable PCR tube architecture crowned with a reusable natural bamboo lid
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D15680]" />
                      <span>
                        Full 32-SKU collection starting at ₹349 with clear INCI disclosure
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/shop"
                    className="sunbun-cta-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold shadow-xs"
                  >
                    Browse All 32+ Formulas <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href="/blog"
                    className="text-xs font-semibold text-[#2B82C9] hover:underline self-center"
                  >
                    Read Sun Safety Guide
                  </Link>
                </div>
              </GlassCard>

              <GlassCard className="p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge tone="blend">All-Day Indian Sun Clock</Badge>
                    <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                      Sunrise to Starlight UV Pairing
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-[#D15680]">
                    Prices in INR · Zero White Cast
                  </span>
                </div>
                <div className="mt-5 space-y-3">
                  {DAILY_TIMELINE.map((slot) => (
                    <Link
                      key={slot.time}
                      href={slot.href}
                      className="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border-pastel)] bg-white/75 px-4 py-3 transition hover:border-[#2B82C9] hover:bg-white sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3">
                        <span className="rounded-xl bg-[#E0F2FE] px-2.5 py-1 text-xs font-bold text-[#1E3A8A]">
                          {slot.time}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-muted)]">
                          {slot.slot}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                        {slot.pick} <ArrowRight className="h-3.5 w-3.5 text-[#D15680]" />
                      </span>
                    </Link>
                  ))}
                </div>
              </GlassCard>
            </div>
          </MotionReveal>
        </section>

        {/* Reviews & Trust */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <MotionReveal>
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <Badge tone="blend">Glow Community</Badge>
                <h2 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">
                  Loved Across Morning Routines
                </h2>
              </div>
              <Link
                href="/shop"
                className="text-sm font-semibold text-[#2B82C9] hover:underline"
              >
                Read formula reviews &rarr;
              </Link>
            </div>
          </MotionReveal>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {COMMUNITY_REVIEWS.map((rev, idx) => (
              <MotionReveal key={rev.author} delay={idx * 0.07}>
                <GlassCard className="flex h-full flex-col justify-between p-6">
                  <div>
                    <div className="flex gap-1 text-[#D15680]" aria-label="5 out of 5 stars">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-[#FF9EBB]" />
                      ))}
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-[var(--text-primary)]">
                      &ldquo;{rev.quote}&rdquo;
                    </p>
                  </div>
                  <div className="mt-5 border-t border-[var(--border-pastel)] pt-3">
                    <p className="text-xs font-bold text-[var(--text-primary)]">{rev.author}</p>
                    <p className="text-xs text-[var(--text-muted)]">{rev.product}</p>
                  </div>
                </GlassCard>
              </MotionReveal>
            ))}
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            <GlassCard className="flex items-center gap-4 p-5">
              <SunMedium className="h-7 w-7 shrink-0 text-[#D15680]" />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">Broad-Spectrum PA++++</p>
                <p className="text-xs text-[var(--text-muted)]">UVA + UVB protection in every tube</p>
              </div>
            </GlassCard>
            <GlassCard className="flex items-center gap-4 p-5">
              <Sparkles className="h-7 w-7 shrink-0 text-[#2B82C9]" />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">Reef &amp; Barrier Kind</p>
                <p className="text-xs text-[var(--text-muted)]">Fragrance-light, cruelty-free formulas</p>
              </div>
            </GlassCard>
            <GlassCard className="flex items-center gap-4 p-5">
              <ShieldCheck className="h-7 w-7 shrink-0 text-[#D15680]" />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Pan-India Free Shipping · ₹499+
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Cards, UPI &amp; secure Stripe checkout with easy returns
                </p>
              </div>
            </GlassCard>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
