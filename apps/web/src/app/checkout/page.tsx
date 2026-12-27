'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckoutSessionDto,
  checkoutAddressSchema,
  CouponValidationDto,
  OrderDto,
  UserAddressDto,
} from '@sunbun/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Send, Tag } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCart } from '@/hooks/use-cart';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

type ShippingAddressInput = z.input<typeof checkoutAddressSchema>;
type ShippingAddressOutput = z.infer<typeof checkoutAddressSchema>;

export default function CheckoutPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { cart } = useCart();
  const { notify } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationDto | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const addressesQuery = useQuery<UserAddressDto[]>({
    queryKey: ['user', 'addresses'],
    queryFn: () => apiRequest<UserAddressDto[]>('/users/me/addresses'),
    enabled: Boolean(user),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ShippingAddressInput, unknown, ShippingAddressOutput>({
    resolver: zodResolver(checkoutAddressSchema),
    defaultValues: {
      label: 'Checkout',
      recipientName: user?.fullName ?? '',
      line1: '',
      line2: undefined,
      city: '',
      state: '',
      postalCode: '',
      countryCode: 'IN',
      phone: undefined,
    },
  });

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await apiRequest<CouponValidationDto>('/coupons/validate', {
        method: 'POST',
        body: { code },
      });
      setAppliedCoupon(res);
      notify({
        variant: 'success',
        title: `Coupon ${res.code} applied`,
        description: `Saved ${formatPrice(res.discountCents)}`,
      });
    } catch (err) {
      setAppliedCoupon(null);
      notify({
        variant: 'error',
        title: 'Invalid coupon',
        description: err instanceof ApiClientError ? err.message : 'Unable to apply coupon.',
      });
    }
  };

  const submitOrderAndCheckout = async (
    shippingAddress?: ShippingAddressOutput,
    checkoutMode: 'stripe' | 'booking' = 'stripe',
  ) => {
    setSubmitting(true);
    try {
      const order = await apiRequest<OrderDto>('/orders', {
        method: 'POST',
        body: {
          ...(selectedAddressId !== 'new'
            ? { addressId: selectedAddressId }
            : { shippingAddress }),
          ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });

      await queryClient.invalidateQueries({ queryKey: ['cart'] });

      if (checkoutMode === 'booking') {
        notify({
          variant: 'success',
          title: 'Order booking sent to Admin!',
          description: `Order #${order.orderNumber} recorded & Excel ledger updated.`,
        });
        router.push(`/checkout/success?order=${encodeURIComponent(order.id)}&mode=booking`);
        return;
      }

      try {
        const session = await apiRequest<CheckoutSessionDto>('/payments/checkout-session', {
          method: 'POST',
          body: { orderId: order.id },
        });
        window.location.assign(session.checkoutUrl);
      } catch (paymentErr) {
        if (
          paymentErr instanceof ApiClientError &&
          (paymentErr.code === 'STRIPE_NOT_CONFIGURED' || paymentErr.statusCode === 503)
        ) {
          notify({
            variant: 'info',
            title: 'Booking saved — card gateway offline in dev mode',
            description: `Order #${order.orderNumber} was logged for Admin confirmation.`,
          });
          router.push(`/checkout/success?order=${encodeURIComponent(order.id)}&mode=booking`);
          return;
        }
        throw paymentErr;
      }
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Checkout error',
        description: err instanceof ApiClientError ? err.message : 'Unable to start checkout.',
      });
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          title="Sign in to complete checkout"
          description="Sign in or register so your Sunbun order receipt, tracking, and GDPR/DPDP protections stay tied to your account."
          actionLabel="Sign In & Continue"
          actionHref="/auth/login?redirect=/checkout"
        />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          title="Your bag is empty"
          description="Add a Sunbun sunscreen before heading to checkout."
          actionLabel="Browse Shop"
          actionHref="/shop"
        />
      </div>
    );
  }

  const savedAddresses = addressesQuery.data ?? [];
  const summarySubtotal = appliedCoupon?.subtotalCents ?? cart.subtotalCents;
  const summaryDiscount = appliedCoupon?.discountCents ?? 0;
  const summaryShipping = appliedCoupon?.shippingCents ?? cart.estimatedShippingCents;
  const summaryTax = appliedCoupon?.taxCents ?? cart.estimatedTaxCents;
  const summaryTotal = appliedCoupon?.totalCents ?? cart.estimatedTotalCents;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <Badge tone="pink">PCI-DSS SAQ-A Hosted Checkout</Badge>
      <h1 className="mt-2 text-3xl font-bold text-[var(--text-primary)]">Checkout</h1>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <GlassCard className="p-6">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Shipping Address</h2>

            {savedAddresses.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {savedAddresses.map((addr) => (
                  <label
                    key={addr.id}
                    className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border-pastel)] bg-white/70 p-4 text-sm text-[#1E293B]"
                  >
                    <input
                      type="radio"
                      name="shippingAddressId"
                      checked={selectedAddressId === addr.id}
                      onChange={() => setSelectedAddressId(addr.id)}
                      className="mt-1 accent-[#D15680]"
                    />
                    <div>
                      <p className="font-semibold">
                        {addr.label} — {addr.recipientName}
                      </p>
                      <p className="text-xs text-[#475569]">
                        {addr.line1}, {addr.city}, {addr.state} {addr.postalCode}, {addr.countryCode}
                      </p>
                    </div>
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[var(--border-pastel)] bg-white/70 p-4 text-sm font-semibold text-[#1E293B]">
                  <input
                    type="radio"
                    name="shippingAddressId"
                    checked={selectedAddressId === 'new'}
                    onChange={() => setSelectedAddressId('new')}
                    className="accent-[#D15680]"
                  />
                  Enter a different shipping address
                </label>
              </div>
            ) : null}

            {selectedAddressId === 'new' ? (
              <form
                id="checkout-address-form"
                onSubmit={handleSubmit((vals) => void submitOrderAndCheckout(vals))}
                className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
              >
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Recipient Full Name
                  </label>
                  <input
                    {...register('recipientName')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                  {errors.recipientName ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.recipientName.message}</p>
                  ) : null}
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Address Line 1
                  </label>
                  <input
                    {...register('line1')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                  {errors.line1 ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.line1.message}</p>
                  ) : null}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">City</label>
                  <input
                    {...register('city')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                  {errors.city ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.city.message}</p>
                  ) : null}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    State / Province
                  </label>
                  <input
                    {...register('state')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                  {errors.state ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.state.message}</p>
                  ) : null}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Postal Code
                  </label>
                  <input
                    {...register('postalCode')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                  {errors.postalCode ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.postalCode.message}</p>
                  ) : null}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Country (2-letter ISO)
                  </label>
                  <input
                    {...register('countryCode')}
                    placeholder="US or IN"
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm uppercase text-[#1E293B]"
                  />
                  {errors.countryCode ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.countryCode.message}</p>
                  ) : null}
                </div>
              </form>
            ) : null}

            <div className="mt-5">
              <label className="text-xs font-semibold text-[var(--text-muted)]">
                Delivery Notes (Optional)
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Leave at front desk..."
                className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
              />
            </div>
          </GlassCard>
        </div>

        {/* Summary & Pay */}
        <GlassCard className="h-fit space-y-5 p-6">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">Order Summary</h2>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="SUNBUN15"
                aria-label="Coupon code"
                className="w-full rounded-full border border-[var(--border-pastel)] bg-white/85 py-2 pr-3 pl-9 text-xs uppercase text-[#1E293B]"
              />
            </div>
            <GradientButton type="button" variant="secondary" size="sm" onClick={handleApplyCoupon}>
              Apply
            </GradientButton>
          </div>

          <div className="space-y-2 border-y border-[var(--border-pastel)] py-4 text-sm">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Subtotal</span>
              <span>{formatPrice(summarySubtotal)}</span>
            </div>
            {summaryDiscount > 0 ? (
              <div className="flex justify-between text-[#2B82C9]">
                <span>Discount ({appliedCoupon?.code})</span>
                <span>-{formatPrice(summaryDiscount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Shipping</span>
              <span>{summaryShipping === 0 ? 'FREE' : formatPrice(summaryShipping)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Tax</span>
              <span>{formatPrice(summaryTax)}</span>
            </div>
          </div>

          <div className="flex justify-between text-lg font-bold text-[var(--text-primary)]">
            <span>Total</span>
            <span>{formatPrice(summaryTotal)}</span>
          </div>

          <div className="space-y-3">
            {selectedAddressId === 'new' ? (
              <>
                <GradientButton
                  type="submit"
                  form="checkout-address-form"
                  size="lg"
                  className="w-full"
                  isLoading={submitting}
                >
                  <Lock className="h-4 w-4" /> Pay Securely via Stripe
                </GradientButton>
                <GradientButton
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="w-full"
                  isLoading={submitting}
                  onClick={() => void handleSubmit((data) => submitOrderAndCheckout(data, 'booking'))()}
                >
                  <Send className="h-4 w-4" /> Send Booking Request to Admin
                </GradientButton>
              </>
            ) : (
              <>
                <GradientButton
                  type="button"
                  size="lg"
                  className="w-full"
                  isLoading={submitting}
                  onClick={() => void submitOrderAndCheckout()}
                >
                  <Lock className="h-4 w-4" /> Pay Securely via Stripe
                </GradientButton>
                <GradientButton
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="w-full"
                  isLoading={submitting}
                  onClick={() => void submitOrderAndCheckout(undefined, 'booking')}
                >
                  <Send className="h-4 w-4" /> Send Booking Request to Admin
                </GradientButton>
              </>
            )}
          </div>

          <p className="text-center text-xs text-[var(--text-muted)]">
            Card details go directly to Stripe, or send an instant booking request to the Sunbun Operations Admin Console (auto-logged to Excel &amp; webhooks).{' '}
            <Link href="/legal/refund-shipping" className="underline">
              Refund Policy
            </Link>
          </p>
        </GlassCard>
      </div>
    </div>
  );
}
