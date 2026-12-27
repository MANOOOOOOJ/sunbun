'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreateReviewDto,
  createReviewSchema,
  PaginatedResponse,
  ProductDetailDto,
  ReviewDto,
  SUNBUN_BRAND,
} from '@sunbun/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Droplets, ShieldCheck, ShoppingBag, Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState, type MouseEvent } from 'react';
import { FloatingProduct, MagneticButton, SpringReveal, useCartAnimation } from '@/components/motion';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCart } from '@/hooks/use-cart';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import {
  formatFormulationLabel,
  formatPrice,
  formatSkinTypeLabel,
  formatSpfBadge,
} from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProductDetailSkeleton } from '@/components/ui/SkeletonCard';
import { TurnstileWidget } from '@/components/ui/TurnstileWidget';

type ReviewFormInput = z.input<typeof createReviewSchema>;

export function ProductDetailClient({
  slug,
  initialProduct,
}: {
  slug: string;
  initialProduct: ProductDetailDto | null;
}) {
  const { user } = useAuth();
  const { flyToBag } = useCartAnimation();
  const productImageRef = useRef<HTMLDivElement>(null);
  const { addItem, isAdding } = useCart();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const productQuery = useQuery<ProductDetailDto>({
    queryKey: ['product', slug],
    queryFn: () => apiRequest<ProductDetailDto>(`/products/${encodeURIComponent(slug)}`),
    initialData: initialProduct ?? undefined,
    retry: false,
  });

  const product = productQuery.data;
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedRating, setSelectedRating] = useState(5);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);

  const activeVariant =
    product?.variants.find((v) => v.id === selectedVariantId) ??
    product?.variants.find((v) => v.isDefault) ??
    product?.variants[0] ??
    null;

  const reviewsQuery = useQuery<PaginatedResponse<ReviewDto>>({
    queryKey: ['product-reviews', product?.id],
    queryFn: () =>
      apiRequest<PaginatedResponse<ReviewDto>>(`/products/${product?.id}/reviews?limit=20`),
    enabled: Boolean(product?.id),
  });

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ReviewFormInput, unknown, CreateReviewDto>({
    resolver: zodResolver(createReviewSchema),
    defaultValues: { rating: 5, title: '', comment: '' },
  });

  const reviewMutation = useMutation({
    mutationFn: (dto: CreateReviewDto) =>
      apiRequest<ReviewDto>(`/products/${product?.id}/reviews`, {
        method: 'POST',
        body: { ...dto, turnstileToken },
      }),
    onSuccess: async () => {
      reset({ rating: 5, title: '', comment: '' });
      setSelectedRating(5);
      notify({ variant: 'success', title: 'Review published!' });
      await queryClient.invalidateQueries({ queryKey: ['product-reviews', product?.id] });
      await queryClient.invalidateQueries({ queryKey: ['product', slug] });
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Unable to submit review',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  if (productQuery.isLoading) {
    return <ProductDetailSkeleton />;
  }

  if (!product) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          title="Sunscreen not found"
          description="This Sunbun product may be out of catalog or unavailable."
          actionLabel="Back to Shop"
          actionHref="/shop"
        />
      </div>
    );
  }

  const imageSrc = product.imageUrls[0] || '/images/products/cloud-dew-fluid.jpg';

  const handleAdd = async (event: MouseEvent<HTMLButtonElement>) => {
    if (!activeVariant) return;
    flyToBag(productImageRef.current ?? event.currentTarget, imageSrc, product.name);
    await addItem({ variantId: activeVariant.id, quantity });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-6 text-xs text-[var(--text-muted)]">
        <Link href="/shop" className="hover:underline">
          Shop
        </Link>{' '}
        / <span className="font-semibold text-[var(--text-primary)]">{product.name}</span>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <GlassCard className="flex items-center justify-center p-10">
          <FloatingProduct floatDistance={8} rotateAmplitude={1.5} duration={5.8}>
            <div
              ref={productImageRef}
              className="sunbun-product-halo flex h-80 w-80 items-center justify-center rounded-full p-8 shadow-[0_24px_60px_rgba(255,158,187,0.22),0_12px_32px_rgba(147,213,255,0.2)]"
            >
              <Image
                src={imageSrc}
                alt={product.name}
                width={240}
                height={270}
                priority
                className="h-64 w-auto object-contain drop-shadow-xl"
              />
            </div>
          </FloatingProduct>
        </GlassCard>

        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Badge tone="pink">
              {formatSpfBadge(product.spf)} · {product.paRating}
            </Badge>
            <Badge tone="blue">{formatFormulationLabel(product.formulation)}</Badge>
            {product.isWaterResistant ? (
              <Badge tone="neutral">
                Water Resistant ({product.waterResistanceMinutes ?? 40}m)
              </Badge>
            ) : null}
          </div>

          <div>
            <h1 className="text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
              {product.name}
            </h1>
            {product.subtitle ? (
              <p className="mt-2 text-base text-[var(--text-muted)]">{product.subtitle}</p>
            ) : null}
          </div>

          <div className="flex items-center gap-4">
            <span className="text-2xl font-bold text-[var(--text-primary)]">
              {formatPrice(activeVariant?.priceCents ?? product.minPriceCents)}
            </span>
            {activeVariant?.compareAtPriceCents ? (
              <span className="text-sm text-[var(--text-muted)] line-through">
                {formatPrice(activeVariant.compareAtPriceCents)}
              </span>
            ) : null}
            <div className="flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
              <Star className="h-4 w-4 fill-[#FF9EBB] text-[#D15680]" />
              <span>
                {product.reviewCount > 0
                  ? `${product.averageRating.toFixed(1)} (${product.reviewCount} reviews)`
                  : 'Be the first to review'}
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[var(--text-muted)]">{product.description}</p>

          {/* Size Variants */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Select Size
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {product.variants.map((variant) => {
                const selected = variant.id === activeVariant?.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`cursor-pointer rounded-2xl border px-4 py-2 text-xs font-semibold transition ${
                      selected
                        ? 'border-[#3B9AE1] bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] text-[#1E293B]'
                        : 'border-[var(--border-pastel)] bg-white/70 text-[#334155]'
                    }`}
                  >
                    {variant.label} · {formatPrice(variant.priceCents)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stock & Add to Cart */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="flex items-center rounded-full border border-[var(--border-pastel)] bg-white/75 px-3 py-1.5 text-[#1E293B]">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="cursor-pointer px-2 text-base font-bold"
              >
                -
              </button>
              <span className="min-w-8 text-center text-sm font-semibold">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() =>
                  setQuantity((q) => Math.min(activeVariant?.stock ?? 20, 20, q + 1))
                }
                className="cursor-pointer px-2 text-base font-bold"
              >
                +
              </button>
            </div>

            <MagneticButton disabled={!activeVariant || !activeVariant.inStock || isAdding}>
              <GradientButton
                size="lg"
                onClick={handleAdd}
                isLoading={isAdding}
                disabled={!activeVariant || !activeVariant.inStock}
              >
                <ShoppingBag className="h-4 w-4" />
                {activeVariant?.inStock ? 'Add to Bag' : 'Out of Stock'}
              </GradientButton>
            </MagneticButton>

            <span className="text-xs font-medium text-[var(--text-muted)]">
              {activeVariant?.inStock
                ? `${activeVariant.stock} in stock`
                : 'Currently restocking'}
            </span>
          </div>

          {/* Skin Types */}
          <div className="flex flex-wrap gap-2 pt-2">
            {product.skinTypes.map((st) => (
              <Badge key={st} tone="neutral">
                {formatSkinTypeLabel(st)}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      {/* Ingredients & How to Use */}
      <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2">
        <SpringReveal delay={0.04}>
          <GlassCard className="h-full p-6">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Droplets className="h-5 w-5 text-[#D15680]" />
              Key &amp; Full Ingredients
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.keyIngredients.map((ing) => (
                <Badge key={ing} tone="pink">
                  {ing}
                </Badge>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
              {product.fullIngredients}
            </p>
          </GlassCard>
        </SpringReveal>

        <SpringReveal delay={0.12}>
          <GlassCard className="h-full p-6">
            <div className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <ShieldCheck className="h-5 w-5 text-[#2B82C9]" />
              How to Use &amp; Regulatory Label
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
              {product.howToUse}
            </p>
            <div className="mt-4 rounded-2xl border border-[var(--border-pastel)] bg-white/75 p-3.5 text-[11px] leading-relaxed text-[#334155]">
              <p>
                <strong>Caution:</strong> For external use only. Avoid direct contact with eyes; if
                irritation occurs, discontinue use and consult a dermatologist. Keep out of reach of
                children.
              </p>
              <p className="mt-1.5">
                <strong>Mfd. &amp; Marketed by:</strong> {SUNBUN_BRAND.legalEntity},{' '}
                {SUNBUN_BRAND.registeredOffice} · Mfg. Lic. {SUNBUN_BRAND.fdaLicenceNo} · Batch{' '}
                {SUNBUN_BRAND.flagshipLabelSpec.batchNo} · Net Qty{' '}
                {SUNBUN_BRAND.flagshipLabelSpec.netQty} · MRP{' '}
                {SUNBUN_BRAND.flagshipLabelSpec.mrpInr} · {SUNBUN_BRAND.madeIn} · Eco bamboo cap +
                refillable tube.
              </p>
            </div>
          </GlassCard>
        </SpringReveal>
      </div>

      {/* Reviews Section */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">Customer Reviews</h2>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {reviewsQuery.data?.items.length ? (
              reviewsQuery.data.items.map((rev) => (
                <GlassCard key={rev.id} className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {rev.authorName}
                      </span>
                      {rev.isVerifiedPurchase ? (
                        <Badge tone="blue">
                          <CheckCircle2 className="h-3 w-3" /> Verified Buyer
                        </Badge>
                      ) : null}
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-[#FF9EBB] text-[#D15680]" />
                    ))}
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                    {rev.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {rev.comment}
                  </p>
                </GlassCard>
              ))
            ) : (
              <GlassCard className="p-6 text-sm text-[var(--text-muted)]">
                No reviews yet for this formula. Share your experience after trying it!
              </GlassCard>
            )}
          </div>

          <GlassCard className="p-6">
            <h3 className="text-base font-bold text-[var(--text-primary)]">Write a Review</h3>
            {!user ? (
              <div className="mt-3 space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  Sign in to leave a verified review.
                </p>
                <Link
                  href={`/auth/login?redirect=/products/${product.slug}`}
                  className="sunbun-cta-gradient inline-flex rounded-full px-5 py-2 text-xs font-semibold"
                >
                  Sign In to Review
                </Link>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit((vals) => reviewMutation.mutate(vals))}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Rating</label>
                  <div className="mt-1 flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => {
                          setSelectedRating(star);
                          setValue('rating', star);
                        }}
                        aria-label={`${star} star rating`}
                        className="cursor-pointer p-1"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= selectedRating
                              ? 'fill-[#FF9EBB] text-[#D15680]'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Title</label>
                  <input
                    {...register('title')}
                    placeholder="Lightweight everyday favorite"
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                  />
                  {errors.title ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.title.message}</p>
                  ) : null}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Review</label>
                  <textarea
                    rows={4}
                    {...register('comment')}
                    placeholder="How did it feel on your skin?"
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                  />
                  {errors.comment ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.comment.message}</p>
                  ) : null}
                </div>

                <TurnstileWidget onToken={setTurnstileToken} />

                <GradientButton type="submit" size="sm" isLoading={reviewMutation.isPending}>
                  Submit Review
                </GradientButton>
              </form>
            )}
          </GlassCard>
        </div>
      </section>
    </div>
  );
}
