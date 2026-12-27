'use client';

import { ProductSummaryDto } from '@sunbun/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import { ProductCard } from './ProductCard';

interface BestsellersCarouselProps {
  products: ProductSummaryDto[];
  title?: string;
}

export function BestsellersCarousel({
  products,
  title = 'Sunbun Bestsellers',
}: BestsellersCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollByCards = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const delta = direction === 'left' ? -340 : 340;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (products.length === 0) {
    return null;
  }

  return (
    <section aria-label={title} className="relative">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByCards('left')}
            aria-label="Scroll bestsellers left"
            className="sunbun-glass flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[#FFD1DC]/50"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollByCards('right')}
            aria-label="Scroll bestsellers right"
            className="sunbun-glass flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[#BAE6FD]/60"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {products.map((product) => (
          <div
            key={product.id}
            className="w-[290px] shrink-0 snap-start sm:w-[310px]"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
}
