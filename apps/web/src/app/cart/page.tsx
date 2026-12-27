'use client';

import { Minus, Plus, Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/hooks/use-cart';
import { formatPrice } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { SkeletonCard } from '@/components/ui/SkeletonCard';

export default function CartPage() {
  const { cart, isLoading, updateQuantity, removeItem, clearCart } = useCart();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="blue">Sunbun Bag</Badge>
          <h1 className="mt-2 text-3xl font-bold text-[var(--text-primary)]">Shopping Cart</h1>
        </div>
        {cart && cart.items.length > 0 ? (
          <GradientButton variant="ghost" size="sm" onClick={() => void clearCart()}>
            Clear Bag
          </GradientButton>
        ) : null}
      </div>

      {!cart || cart.items.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="Your Sunbun bag is empty"
            description="Discover lightweight, zero-cast SPF formulas curated for daily protection."
            actionLabel="Shop Sunscreens"
            actionHref="/shop"
          />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {cart.items.map((item) => (
              <GlassCard key={item.id} className="flex flex-wrap items-center gap-5 p-5">
                <div className="sunbun-product-halo flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl p-2">
                  <Image
                    src={item.imageUrl || '/images/products/cloud-dew-fluid.jpg'}
                    alt={item.productName}
                    width={72}
                    height={80}
                    className="h-20 w-auto object-contain"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="text-base font-bold text-[var(--text-primary)] hover:text-[#D15680]"
                  >
                    {item.productName}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {item.variantLabel} · SKU {item.sku} · {formatPrice(item.unitPriceCents)}
                  </p>
                  <div className="mt-3 flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => updateQuantity({ itemId: item.id, quantity: item.quantity - 1 })}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-pastel)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-6 text-center text-sm font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => updateQuantity({ itemId: item.id, quantity: item.quantity + 1 })}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-pastel)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-3">
                  <p className="text-lg font-bold text-[var(--text-primary)]">
                    {formatPrice(item.lineTotalCents)}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.productName}`}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[#D15680]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </GlassCard>
            ))}
          </div>

          <GlassCard className="h-fit space-y-4 p-6">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Order Summary</h2>
            <div className="space-y-2 border-b border-[var(--border-pastel)] pb-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Subtotal</span>
                <span className="font-semibold">{formatPrice(cart.subtotalCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Estimated Shipping</span>
                <span className="font-semibold">
                  {cart.estimatedShippingCents === 0
                    ? 'FREE'
                    : formatPrice(cart.estimatedShippingCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Estimated Tax</span>
                <span className="font-semibold">{formatPrice(cart.estimatedTaxCents)}</span>
              </div>
            </div>
            <div className="flex justify-between text-base font-bold text-[var(--text-primary)]">
              <span>Estimated Total</span>
              <span>{formatPrice(cart.estimatedTotalCents)}</span>
            </div>
            <Link
              href="/checkout"
              className="sunbun-cta-gradient mt-2 flex w-full items-center justify-center rounded-full py-3 text-sm font-semibold"
            >
              Proceed to Checkout
            </Link>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
