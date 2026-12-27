'use client';

import { PaginatedResponse, ProductSummaryDto, SUNBUN_BRAND } from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Copy,
  Flame,
  Gift,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type MouseEvent } from 'react';
import {
  FloatingProduct,
  LiquidBackground,
  ParallaxSection,
  SpringReveal,
  useCartAnimation,
} from '@/components/motion';
import { useCart } from '@/hooks/use-cart';
import { apiRequest } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { CurvedDivider } from '@/components/ui/CurvedDivider';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProductCard } from '@/components/ui/ProductCard';
import { SkeletonCard } from '@/components/ui/SkeletonCard';

interface HolidayBundleCard {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  productSlug: string;
  imageSrc: string;
  dealPriceCents: number;
  mrpCents: number;
  promoCode: string;
  savingsBadge: string;
  whatsInside: string[];
}

const DAILY_HIGHLIGHT_OFFERS = [
  {
    slug: 'cloud-dew-daily-fluid-spf-50',
    title: 'Cloud Dew Daily Fluid SPF 50+ (50g)',
    dealPriceCents: 65000,
    mrpCents: 79900,
    leftCount: 18,
    bonus: 'Free Rose-Watermelon Pocket Sachet + 2x Glow Points',
  },
  {
    slug: 'sky-mist-invisible-gel-spf-50',
    title: 'Sky Mist Invisible Gel SPF 50',
    dealPriceCents: 39900,
    mrpCents: 54900,
    leftCount: 24,
    bonus: '27% Today Flash Markdown + Oil-Control Tissue Pack',
  },
  {
    slug: 'haldi-cica-acne-clear-gel-spf-50',
    title: 'Haldi & Cica Acne-Clear Gel SPF 50',
    dealPriceCents: 49900,
    mrpCents: 59900,
    leftCount: 14,
    bonus: 'Acne-Safe Daily Deal · Extra Sample Trio on ₹999+',
  },
];

const HOLIDAY_EDITIONS: HolidayBundleCard[] = [
  {
    id: 'holiday-festive-pearl',
    tag: 'Festive Celebration Drop',
    title: 'Festive Golden Pearl Glow Drops SPF 50+',
    subtitle:
      'Celebration-ready SPF 50+ PA++++ satin illuminator with Rose & Watermelon touch microcapsules and bamboo eco-cap.',
    productSlug: 'festive-golden-pearl-drops-spf-50',
    imageSrc: '/images/sunbun-debut-hero.jpg',
    dealPriceCents: 79900,
    mrpCents: 99900,
    promoCode: 'FESTIVE25',
    savingsBadge: 'Holiday Drop',
    whatsInside: [
      'Full-size 50g Golden Pearl SPF 50+ PA++++',
      'Complimentary Mini Cloud Dew 15g Travel Sachet',
      'Festive Pastel Gift Sleeve + Pan-India Free Delivery',
    ],
  },
  {
    id: 'holiday-beach-resort',
    tag: 'Holiday Beach & Resort',
    title: 'Aqua Splash Ocean & Resort Shield SPF 50+',
    subtitle:
      '80-minute sweat & swim-resistant body + face protection crafted for coastal holidays without oxybenzone.',
    productSlug: 'aqua-splash-sport-lotion-spf-50',
    imageSrc: '/images/products/aqua-splash-sport.jpg',
    dealPriceCents: 79900,
    mrpCents: 99900,
    promoCode: 'GLOW20',
    savingsBadge: 'Resort Favorite',
    whatsInside: [
      '150 ml Reef-Conscious Water-Resistant SPF 50+',
      'Reusable Recycled Travel Zip Pouch',
      'Eligible for 20% Off with GLOW20 (Orders ₹999+)',
    ],
  },
  {
    id: 'holiday-winter-altitude',
    tag: 'Winter Hill & Snow Escape',
    title: 'Alpine Snow High-Altitude Shield Balm SPF 50+',
    subtitle:
      'Windproof ceramide + edelweiss mineral shield built for Himachal, Kashmir, and Ladakh winter UV glare.',
    productSlug: 'alpine-snow-altitude-balm-spf-50',
    imageSrc: '/images/products/velvet-cloud-cream.jpg',
    dealPriceCents: 84900,
    mrpCents: 99900,
    promoCode: 'SUNBUN15',
    savingsBadge: 'Winter Holiday Special',
    whatsInside: [
      '50g High-Altitude Ceramide + Ectoin SPF 50+',
      'Lip & Cheek Recovery Mini Balm Preview',
      'Extra 15% Off Immediately with Code SUNBUN15',
    ],
  },
];

function formatCountdown(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}h : ${mins}m : ${secs}s`;
}

export default function DealsAndHolidayPage() {
  const { notify } = useToast();
  const { addItem, isAdding } = useCart();
  const { flyToBag } = useCartAnimation();
  const [countdown, setCountdown] = useState('23h : 59m : 59s');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const init = window.setTimeout(() => setCountdown(formatCountdown()), 0);
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown());
    }, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(timer);
    };
  }, []);

  const productsQuery = useQuery<PaginatedResponse<ProductSummaryDto>>({
    queryKey: ['products', 'deals-page-all'],
    queryFn: () => apiRequest<PaginatedResponse<ProductSummaryDto>>('/products?limit=40'),
  });

  const allProducts = productsQuery.data?.items ?? [];
  const dealProducts = allProducts.filter((p) =>
    p.variants.some((v) => v.compareAtPriceCents && v.compareAtPriceCents > v.priceCents),
  );
  const featuredDeals = dealProducts.length >= 4 ? dealProducts : allProducts.slice(0, 12);

  const handleCopyCode = async (code: string, label: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      notify({
        variant: 'success',
        title: `Copied ${code}`,
        description: `Apply ${code} at checkout (${label}).`,
      });
      window.setTimeout(() => setCopiedCode((curr) => (curr === code ? null : curr)), 2500);
    } catch {
      notify({
        variant: 'info',
        title: `Promo Code: ${code}`,
        description: `Enter ${code} in checkout to redeem ${label}.`,
      });
    }
  };

  const handleQuickGrab = async (
    slug: string,
    event?: MouseEvent<HTMLButtonElement>,
    fallbackImg?: string,
  ) => {
    const matched = allProducts.find((item) => item.slug === slug);
    const variant =
      matched?.variants.find((v) => v.isDefault) ?? matched?.variants[0] ?? null;
    if (!variant) return;
    if (event?.currentTarget) {
      const cardEl = event.currentTarget.closest('.sunbun-glass, div');
      const imgEl = cardEl?.querySelector('img') as HTMLElement | null;
      flyToBag(
        imgEl ?? event.currentTarget,
        matched?.imageUrls[0] || fallbackImg || '/images/products/cloud-dew-fluid.jpg',
        matched?.name ?? 'Sunbun Deal',
      );
    }
    await addItem({ variantId: variant.id, quantity: 1 });
  };

  return (
    <div>
      {/* Editorial Sale Hero Banner */}
      <LiquidBackground variant="banner" mood="pink" enableCursorGlow>
        <section className="mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 lg:px-8">
          <GlassCard className="relative overflow-hidden p-0">
          <div className="grid grid-cols-1 items-center lg:grid-cols-12">
            <div className="space-y-4 p-6 sm:p-10 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="pink">
                  <Flame className="mr-1 inline h-3.5 w-3.5 text-[#D15680]" /> Daily Deals
                </Badge>
                <Badge tone="blue">
                  <Gift className="mr-1 inline h-3.5 w-3.5 text-[#2B82C9]" /> Holiday Season Sale
                </Badge>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">
                Sunbun Daily Deals &amp; Festive Holiday Offers
              </h1>
              <p className="text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                Unlock live 24-hour flash markdowns across 32 Indian SPF formulas, festive travel
                gift kits, and free Pan-India delivery with {SUNBUN_BRAND.campaignName}.
              </p>

              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-pastel)] bg-white/90 px-4 py-2 text-xs font-semibold text-[#1E293B] shadow-sm">
                <Clock className="h-4 w-4 text-[#D15680]" aria-hidden="true" />
                <span>Today&apos;s drop resets in:</span>
                <span className="font-mono font-bold text-[#2B82C9]">{countdown}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => void handleCopyCode('SUNBUN15', '15% off ₹499+')}
                  className="flex cursor-pointer flex-col items-start rounded-2xl border border-[#93D5FF] bg-[#E0F2FE]/80 p-3 text-left transition hover:bg-[#BAE6FD]"
                >
                  <span className="text-[10px] font-bold uppercase text-[#2B82C9]">
                    15% Off ₹499+
                  </span>
                  <span className="mt-1 flex w-full items-center justify-between text-xs font-bold text-[#1E293B]">
                    SUNBUN15
                    {copiedCode === 'SUNBUN15' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyCode('GLOW20', '20% off ₹999+')}
                  className="flex cursor-pointer flex-col items-start rounded-2xl border border-[#FFD1DC] bg-[#FFF1F5] p-3 text-left transition hover:bg-[#FFD1DC]"
                >
                  <span className="text-[10px] font-bold uppercase text-[#D15680]">
                    20% Off ₹999+
                  </span>
                  <span className="mt-1 flex w-full items-center justify-between text-xs font-bold text-[#9D174D]">
                    GLOW20
                    {copiedCode === 'GLOW20' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyCode('FESTIVE25', '25% off Holiday ₹1,299+')}
                  className="flex cursor-pointer flex-col items-start rounded-2xl border border-[#FFB6C8] bg-gradient-to-br from-[#FFD1DC]/70 to-[#BAE6FD]/70 p-3 text-left transition hover:opacity-90"
                >
                  <span className="text-[10px] font-bold uppercase text-[#1E293B]">
                    25% Off ₹1,299+
                  </span>
                  <span className="mt-1 flex w-full items-center justify-between text-xs font-bold text-[#1E293B]">
                    FESTIVE25
                    {copiedCode === 'FESTIVE25' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              </div>
            </div>

            <div className="relative aspect-[16/10] w-full overflow-hidden lg:col-span-6 lg:h-full lg:min-h-[380px]">
              <ParallaxSection offset={14} className="h-full w-full">
                <Image
                  src="/images/sunbun-holiday-sale-banner.jpg"
                  alt="Sunbun Daily Deals and Holiday Season sunscreen bottles showcase"
                  fill
                  priority
                  className="scale-110 object-cover"
                />
              </ParallaxSection>
            </div>
          </div>
        </GlassCard>
      </section>
      </LiquidBackground>

      {/* What's Inside Today's Daily Deals */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Badge tone="pink">Inside Today&apos;s Daily Deals</Badge>
          <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Today&apos;s Flash Deals &amp; Bonus Gifts
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Every daily deal includes today&apos;s reduced Indian MRP, live drop perks, and one-tap
            bag addition.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {DAILY_HIGHLIGHT_OFFERS.map((offer, idx) => (
            <SpringReveal key={offer.slug} delay={idx * 0.08}>
              <GlassCard className="flex h-full flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="pink">Today&apos;s Deal</Badge>
                    <span className="text-[11px] font-bold text-[#D15680]">
                      Only {offer.leftCount} packs left
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
                    {offer.title}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span className="text-2xl font-bold text-[#1E293B]">
                      {formatPrice(offer.dealPriceCents)}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] line-through">
                      MRP {formatPrice(offer.mrpCents)}
                    </span>
                    <span className="rounded-full bg-[#FFE4EC] px-2 py-0.5 text-[10px] font-bold text-[#9D174D]">
                      Save {formatPrice(offer.mrpCents - offer.dealPriceCents)}
                    </span>
                  </div>
                  <p className="mt-3 flex items-start gap-1.5 rounded-2xl bg-[#E0F2FE]/55 p-3 text-xs text-[#1E293B]">
                    <Tag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2B82C9]" />
                    <span>
                      <strong>Inside Offer:</strong> {offer.bonus}
                    </span>
                  </p>
                </div>

                <div className="mt-4 flex gap-2">
                  <GradientButton
                    size="sm"
                    className="flex-1"
                    disabled={isAdding || allProducts.length === 0}
                    onClick={(e) => void handleQuickGrab(offer.slug, e)}
                  >
                    <ShoppingBag className="h-3.5 w-3.5" /> Grab Deal
                  </GradientButton>
                  <Link
                    href={`/products/${offer.slug}`}
                    className="sunbun-glass inline-flex items-center justify-center rounded-full px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Details
                  </Link>
                </div>
              </GlassCard>
            </SpringReveal>
          ))}
        </div>
      </section>

      {/* Full Discounted Catalog Grid */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge tone="blue">All Active SPF Drops</Badge>
            <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              Shop All Daily Markdown Formulas
            </h2>
          </div>
          <Link href="/shop" className="text-sm font-semibold text-[#2B82C9] hover:underline">
            Explore all 32 sunscreens &rarr;
          </Link>
        </div>

        {productsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featuredDeals.map((product, idx) => {
              const discountedVariant = product.variants.find(
                (v) => v.compareAtPriceCents && v.compareAtPriceCents > v.priceCents,
              );
              return (
                <div key={product.id} className="flex flex-col gap-2">
                  {discountedVariant?.compareAtPriceCents ? (
                    <div className="flex items-center justify-between rounded-full bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] px-3.5 py-1 text-[11px] font-bold text-[#1E293B]">
                      <span>Daily Deal Markdown</span>
                      <span>
                        Save {formatPrice(discountedVariant.compareAtPriceCents - discountedVariant.priceCents)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-full bg-white/80 px-3.5 py-1 text-[11px] font-semibold text-[#2B82C9]">
                      <span>Use Code GLOW20</span>
                      <span>20% Off Orders ₹999+</span>
                    </div>
                  )}
                  <ProductCard product={product} prioritizeImage={idx < 4} />
                </div>
              );
            })}
          </div>
        )}
      </section>

      <CurvedDivider variant="blue" />

      {/* Holiday Season Collection with Detailed Inner Items */}
      <section id="holiday-season" className="bg-[#E0F2FE]/35 px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <Badge tone="blue">
              <Sparkles className="mr-1 inline h-3.5 w-3.5" /> Holiday Season Special
            </Badge>
            <h2 className="mt-3 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
              Holiday Season Festive &amp; Vacation Offers
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              See what&apos;s inside each festive holiday bundle — featuring limited shimmer drops,
              high-altitude winter UV care, complimentary sample sachets, and 25% off orders
              ₹1,299+ with code <strong>FESTIVE25</strong>.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOLIDAY_EDITIONS.map((edition, idx) => (
              <SpringReveal key={edition.id} delay={idx * 0.09}>
                <GlassCard className="flex h-full flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="pink">{edition.tag}</Badge>
                      <Badge tone="blue">{edition.savingsBadge}</Badge>
                    </div>

                    <FloatingProduct
                      floatDistance={7}
                      rotateAmplitude={1.4}
                      duration={5.2 + idx * 0.6}
                      delay={idx * 0.4}
                    >
                      <div className="sunbun-product-halo relative mx-auto mt-5 flex h-44 w-44 items-center justify-center rounded-full p-3">
                        <Image
                          src={edition.imageSrc}
                          alt={edition.title}
                          width={150}
                          height={160}
                          className="h-36 w-auto rounded-2xl object-contain drop-shadow-md"
                        />
                      </div>
                    </FloatingProduct>

                    <h3 className="mt-5 text-lg font-bold text-[var(--text-primary)]">
                      {edition.title}
                    </h3>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-xl font-bold text-[#1E293B]">
                        {formatPrice(edition.dealPriceCents)}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] line-through">
                        {formatPrice(edition.mrpCents)}
                      </span>
                      <span className="text-[11px] font-bold text-[#D15680]">
                        Code: {edition.promoCode}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                      {edition.subtitle}
                    </p>

                    <div className="mt-4 rounded-2xl border border-[var(--border-pastel)] bg-white/75 p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#2B82C9]">
                        What&apos;s Inside This Holiday Offer:
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-primary)]">
                        {edition.whatsInside.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D15680]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-6 flex gap-2 border-t border-[var(--border-pastel)] pt-4">
                    <GradientButton
                      className="flex-1"
                      size="sm"
                      disabled={isAdding || allProducts.length === 0}
                      onClick={(e) => void handleQuickGrab(edition.productSlug, e, edition.imageSrc)}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" /> Add Holiday Pick
                    </GradientButton>
                    <Link
                      href={`/products/${edition.productSlug}`}
                      className="sunbun-glass inline-flex items-center justify-center rounded-full px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      View
                    </Link>
                  </div>
                </GlassCard>
              </SpringReveal>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
