'use client';

import {
  CategoryDto,
  FORMULATION_TYPES,
  PaginatedResponse,
  PRODUCT_SORT_OPTIONS,
  ProductSummaryDto,
  SKIN_TYPES,
} from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import { Filter, Search, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { formatFormulationLabel, formatSkinTypeLabel } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { LiquidBackground, SpringReveal } from '@/components/motion';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProductCard } from '@/components/ui/ProductCard';
import { SkeletonCard } from '@/components/ui/SkeletonCard';

const SORT_LABELS: Record<(typeof PRODUCT_SORT_OPTIONS)[number], string> = {
  featured: 'Featured',
  bestsellers: 'Bestsellers',
  price_asc: 'Price: Low to High',
  price_desc: 'Price: High to Low',
  rating_desc: 'Top Rated',
  newest: 'Newest',
};

function ShopContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const category = searchParams.get('category') ?? '';
  const spf = searchParams.get('spf') ?? '';
  const skinType = searchParams.get('skinType') ?? '';
  const formulation = searchParams.get('formulation') ?? '';
  const waterResistant = searchParams.get('waterResistant') ?? '';
  const maxPriceDollars = searchParams.get('maxPrice') ?? '';
  const sort = (searchParams.get('sort') ?? 'featured') as (typeof PRODUCT_SORT_OPTIONS)[number];
  const page = Number(searchParams.get('page') ?? '1') || 1;

  const [searchInput, setSearchInput] = useState(q);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const updateParams = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    if (resetPage) {
      next.delete('page');
    }
    const qs = next.toString();
    router.push(qs ? `/shop?${qs}` : '/shop');
  };

  const apiQuery = new URLSearchParams();
  if (q) apiQuery.set('q', q);
  if (category) apiQuery.set('category', category);
  if (spf) apiQuery.set('spf', spf);
  if (skinType) apiQuery.set('skinType', skinType);
  if (formulation) apiQuery.set('formulation', formulation);
  if (waterResistant === 'true') apiQuery.set('waterResistant', 'true');
  if (maxPriceDollars && Number(maxPriceDollars) > 0) {
    apiQuery.set('maxPriceCents', String(Math.round(Number(maxPriceDollars) * 100)));
  }
  apiQuery.set('sort', sort);
  apiQuery.set('page', String(page));
  apiQuery.set('limit', '12');

  const categoriesQuery = useQuery<CategoryDto[]>({
    queryKey: ['categories'],
    queryFn: () => apiRequest<CategoryDto[]>('/categories'),
  });

  const productsQuery = useQuery<PaginatedResponse<ProductSummaryDto>>({
    queryKey: ['products', 'shop', apiQuery.toString()],
    queryFn: () => apiRequest<PaginatedResponse<ProductSummaryDto>>(`/products?${apiQuery.toString()}`),
  });

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    updateParams({ q: searchInput.trim() || null });
  };

  const clearAllFilters = () => {
    setSearchInput('');
    router.push('/shop');
  };

  const products = productsQuery.data?.items ?? [];
  const pagination = productsQuery.data?.pagination;

  return (
    <LiquidBackground variant="subtle" mood="sky">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <Badge tone="pink">Sunbun Collection</Badge>
          <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
            Shop Sunscreens
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Filter by SPF level, skin type, mineral or chemical texture, and water resistance.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full max-w-md gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search SPF, niacinamide, zinc..."
              aria-label="Search sunscreens"
              className="w-full rounded-full border border-[var(--border-pastel)] bg-white/85 py-2.5 pr-4 pl-10 text-sm text-[#1E293B] outline-none focus:border-[#3B9AE1]"
            />
          </div>
          <GradientButton type="submit" size="sm">
            Search
          </GradientButton>
        </form>
      </div>

      <div className="mt-6 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          aria-expanded={mobileFiltersOpen}
          className="sunbun-glass flex w-full cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#D15680]" />
            {mobileFiltersOpen ? 'Hide Filters' : 'Filter Sunscreens (SPF, Skin Type, Price)'}
          </span>
          <span className="text-xs font-bold text-[#2B82C9]">
            {mobileFiltersOpen ? 'Done' : 'Open'}
          </span>
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:mt-10 lg:grid-cols-4">
        {/* Sidebar Filters */}
        <aside className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:col-span-1 lg:block`}>
          <GlassCard className="space-y-6 p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Filter className="h-4 w-4 text-[#D15680]" />
                Filters
              </div>
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#2B82C9] hover:underline"
              >
                <X className="h-3.5 w-3.5" /> Reset
              </button>
            </div>

            {categoriesQuery.data?.length ? (
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Category
                </p>
                <select
                  value={category}
                  onChange={(e) => updateParams({ category: e.target.value || null })}
                  aria-label="Filter by category"
                  className="mt-2 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                >
                  <option value="">All Categories</option>
                  {categoriesQuery.data.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                SPF Rating
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {['15', '30', '50'].map((level) => {
                  const active = spf === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => updateParams({ spf: active ? null : level })}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? 'border-[#3B9AE1] bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] text-[#1E293B]'
                          : 'border-[var(--border-pastel)] bg-white/70 text-[#334155]'
                      }`}
                    >
                      SPF {level === '50' ? '50+' : level}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Skin Type
              </p>
              <select
                value={skinType}
                onChange={(e) => updateParams({ skinType: e.target.value || null })}
                aria-label="Filter by skin type"
                className="mt-2 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
              >
                <option value="">All Skin Types</option>
                {SKIN_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {formatSkinTypeLabel(st)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Formula Type
              </p>
              <div className="mt-2 flex flex-col gap-2">
                {FORMULATION_TYPES.map((ft) => {
                  const active = formulation === ft;
                  return (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => updateParams({ formulation: active ? null : ft })}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                        active
                          ? 'border-[#3B9AE1] bg-[#BAE6FD]/50 text-[#1E293B]'
                          : 'border-[var(--border-pastel)] bg-white/60 text-[#334155]'
                      }`}
                    >
                      {formatFormulationLabel(ft)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={waterResistant === 'true'}
                  onChange={(e) =>
                    updateParams({ waterResistant: e.target.checked ? 'true' : null })
                  }
                  className="h-4 w-4 accent-[#D15680]"
                />
                Water-Resistant Only
              </label>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Max Price (&#8377;)
              </p>
              <select
                value={maxPriceDollars}
                onChange={(e) => updateParams({ maxPrice: e.target.value || null })}
                aria-label="Filter by maximum price"
                className="mt-2 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
              >
                <option value="">Any Price</option>
                <option value="500">Under &#8377;500</option>
                <option value="750">Under &#8377;750</option>
                <option value="1000">Under &#8377;1,000</option>
              </select>
            </div>
          </GlassCard>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-3">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {pagination ? `Showing ${products.length} of ${pagination.total} sunscreens` : ''}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="shop-sort" className="text-xs font-semibold text-[var(--text-muted)]">
                Sort:
              </label>
              <select
                id="shop-sort"
                value={sort}
                onChange={(e) => updateParams({ sort: e.target.value })}
                className="rounded-full border border-[var(--border-pastel)] bg-white/85 px-4 py-1.5 text-xs font-semibold text-[#1E293B]"
              >
                {PRODUCT_SORT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {SORT_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {productsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <SkeletonCard key={idx} />
              ))}
            </div>
          ) : productsQuery.isError ? (
            <EmptyState
              title="Catalog temporarily offline"
              description="Make sure the Sunbun API and seeded PostgreSQL database are running to browse live products."
              actionLabel="Retry"
              onAction={() => void productsQuery.refetch()}
            />
          ) : products.length === 0 ? (
            <EmptyState
              title="No sunscreens match those filters"
              description="Try clearing your SPF, skin type, or price filters to view all Sunbun formulas."
              actionLabel="Reset Filters"
              onAction={clearAllFilters}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {products.map((product, idx) => (
                  <SpringReveal key={product.id} delay={Math.min(idx * 0.045, 0.27)}>
                    <ProductCard product={product} prioritizeImage={idx < 2} />
                  </SpringReveal>
                ))}
              </div>

              {pagination && pagination.totalPages > 1 ? (
                <div className="mt-10 flex items-center justify-center gap-3">
                  <GradientButton
                    size="sm"
                    variant="secondary"
                    disabled={!pagination.hasPreviousPage}
                    onClick={() => updateParams({ page: String(page - 1) }, false)}
                  >
                    Previous
                  </GradientButton>
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <GradientButton
                    size="sm"
                    variant="secondary"
                    disabled={!pagination.hasNextPage}
                    onClick={() => updateParams({ page: String(page + 1) }, false)}
                  >
                    Next
                  </GradientButton>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      </div>
    </LiquidBackground>
  );
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      }
    >
      <ShopContent />
    </Suspense>
  );
}
