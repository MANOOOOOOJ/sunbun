'use client';

import { ProductSummaryDto } from '@sunbun/shared';
import { ShoppingBag, Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { MouseEvent } from 'react';
import { AnimatedProductCard, useCartAnimation } from '@/components/motion';
import { useCart } from '@/hooks/use-cart';
import { formatFormulationLabel, formatPrice, formatSpfBadge } from '@/lib/format';
import { Badge } from './Badge';
import { GlassCard } from './GlassCard';
import { GradientButton } from './GradientButton';

interface ProductCardProps {
  product: ProductSummaryDto;
  prioritizeImage?: boolean;
}

export function ProductCard({ product, prioritizeImage = false }: ProductCardProps) {
  const { addItem, isAdding } = useCart();
  const { flyToBag } = useCartAnimation();
  const defaultVariant =
    product.variants.find((v) => v.isDefault) ?? product.variants[0] ?? null;

  const imageSrc = product.imageUrls[0] || '/images/products/cloud-dew-fluid.jpg';

  const handleQuickAdd = async (event: MouseEvent<HTMLButtonElement>) => {
    if (!defaultVariant || !defaultVariant.inStock) {
      return;
    }
    const cardRoot = event.currentTarget.closest('.group');
    const productImage = cardRoot?.querySelector('img') as HTMLElement | null;
    flyToBag(productImage ?? event.currentTarget, imageSrc, product.name);
    await addItem({ variantId: defaultVariant.id, quantity: 1 });
  };

  return (
    <AnimatedProductCard className="h-full">
      <GlassCard className="group flex h-full flex-col justify-between p-5 transition-shadow duration-300 hover:shadow-[0_18px_40px_rgba(255,158,187,0.22),0_8px_20px_rgba(147,213,255,0.2)]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <Badge tone="pink">
              {formatSpfBadge(product.spf)} · {product.paRating}
            </Badge>
            {product.badge ? <Badge tone="blue">{product.badge}</Badge> : null}
          </div>

          <Link
            href={`/products/${product.slug}`}
            className="mt-4 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B9AE1]"
          >
            <div className="sunbun-product-halo relative flex h-48 w-48 items-center justify-center rounded-full p-4 transition-transform duration-500 group-hover:scale-105">
              <Image
                src={imageSrc}
                alt={product.name}
                width={160}
                height={180}
                loading={prioritizeImage ? 'eager' : 'lazy'}
                className="h-40 w-auto rounded-2xl object-contain drop-shadow-md transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          </Link>

          <div className="mt-4">
            <p className="text-xs font-medium text-[#2B82C9]">
              {formatFormulationLabel(product.formulation)}
              {product.isWaterResistant ? ' · Water Resistant' : ''}
            </p>

            <Link href={`/products/${product.slug}`} className="mt-1 block">
              <h3 className="text-base font-semibold text-[var(--text-primary)] transition group-hover:text-[#D15680]">
                {product.name}
              </h3>
            </Link>

            {product.subtitle ? (
              <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">{product.subtitle}</p>
            ) : null}
          </div>
        </div>

        <div className="mt-5 border-t border-[var(--border-pastel)] pt-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold text-[var(--text-primary)]">
                {formatPrice(product.minPriceCents)}
              </p>
              <div className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <Star className="h-3.5 w-3.5 fill-[#FF9EBB] text-[#D15680]" aria-hidden="true" />
                <span>
                  {product.reviewCount > 0
                    ? `${product.averageRating.toFixed(1)} (${product.reviewCount})`
                    : 'New formula'}
                </span>
              </div>
            </div>

            <GradientButton
              size="sm"
              onClick={handleQuickAdd}
              disabled={!defaultVariant || !product.inStock || isAdding}
              aria-label={`Add ${product.name} to bag`}
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              {product.inStock ? 'Add' : 'Sold out'}
            </GradientButton>
          </div>
        </div>
      </GlassCard>
    </AnimatedProductCard>
  );
}
