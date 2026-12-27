'use client';

import { COMMERCE_CONSTANTS } from '@sunbun/shared';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useCart } from '@/hooks/use-cart';
import { publicEnv } from '@/lib/env';
import { useCartDrawer } from '@/providers/cart-drawer-provider';
import { formatPrice } from '@/lib/format';
import { EmptyState } from '@/components/ui/EmptyState';

export function CartDrawer() {
  const pathname = usePathname();
  const isAdminRoute = Boolean(pathname?.startsWith(publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX));
  const { isOpen, closeDrawer } = useCartDrawer();
  const { cart, updateQuantity, removeItem } = useCart();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeDrawer]);

  if (!isOpen || isAdminRoute) {
    return null;
  }

  const subtotal = cart?.subtotalCents ?? 0;
  const remaining = cart?.freeShippingRemainingCents ?? COMMERCE_CONSTANTS.freeShippingThresholdCents;
  const progressPct = Math.min(
    100,
    Math.round((subtotal / COMMERCE_CONSTANTS.freeShippingThresholdCents) * 100),
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onClick={closeDrawer}
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
        className="sunbun-glass-strong relative z-10 flex h-full w-full max-w-md flex-col justify-between p-6 shadow-2xl"
      >
        <div>
          <div className="flex items-center justify-between border-b border-[var(--border-pastel)] pb-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-[#D15680]" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Your Bag ({cart?.itemCount ?? 0})
              </h2>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close shopping bag"
              className="rounded-full p-2 text-[var(--text-muted)] transition hover:bg-[#FFD1DC]/40"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 rounded-2xl bg-gradient-to-r from-[#FFD1DC]/40 to-[#BAE6FD]/45 p-3.5">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              {remaining === 0
                ? 'You unlocked complimentary Sunbun shipping!'
                : `Add ${formatPrice(remaining)} more for free shipping.`}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/70">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF9EBB] to-[#60B6F7] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1">
          {!cart || cart.items.length === 0 ? (
            <div className="pt-8">
              <EmptyState
                title="Your bag is feeling light"
                description="Explore our pink-and-sky blended SPF essentials to protect your glow."
                actionLabel="Browse Sunscreens"
                actionHref="/shop"
              />
            </div>
          ) : (
            cart.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-2xl border border-[var(--border-pastel)] bg-white/60 p-3 dark:bg-slate-800/60"
              >
                <div className="sunbun-product-halo flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl p-1.5">
                  <Image
                    src={item.imageUrl || '/images/products/cloud-dew-fluid.jpg'}
                    alt={item.productName}
                    width={52}
                    height={56}
                    className="h-12 w-auto object-contain"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.productSlug}`}
                    onClick={closeDrawer}
                    className="block truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[#D15680]"
                  >
                    {item.productName}
                  </Link>
                  <p className="text-xs text-[var(--text-muted)]">
                    {item.variantLabel} · {formatPrice(item.unitPriceCents)}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${item.productName}`}
                      onClick={() => updateQuantity({ itemId: item.id, quantity: item.quantity - 1 })}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[var(--border-pastel)] text-xs"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-5 text-center text-xs font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${item.productName}`}
                      onClick={() => updateQuantity({ itemId: item.id, quantity: item.quantity + 1 })}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[var(--border-pastel)] text-xs"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {formatPrice(item.lineTotalCents)}
                  </p>
                  <button
                    type="button"
                    aria-label={`Remove ${item.productName}`}
                    onClick={() => removeItem(item.id)}
                    className="cursor-pointer rounded-lg p-1 text-[var(--text-muted)] hover:text-[#D15680]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {cart && cart.items.length > 0 ? (
          <div className="border-t border-[var(--border-pastel)] pt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--text-muted)]">Estimated Subtotal</span>
              <span className="text-lg font-bold text-[var(--text-primary)]">
                {formatPrice(cart.subtotalCents)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Tax &amp; coupon discounts calculated securely at checkout.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="flex items-center justify-center rounded-full border border-[#93D5FF]/70 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#BAE6FD]/40"
              >
                View Cart
              </Link>
              <Link
                href="/checkout"
                onClick={closeDrawer}
                className="sunbun-cta-gradient flex items-center justify-center rounded-full py-2.5 text-sm font-semibold"
              >
                Checkout
              </Link>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
