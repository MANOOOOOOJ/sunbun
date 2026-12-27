'use client';

import { CheckoutSessionDto } from '@sunbun/shared';
import { RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useToast } from '@/providers/toast-provider';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

function CheckoutCancelContent() {
  const params = useSearchParams();
  const orderId = params.get('order');
  const { notify } = useToast();
  const [retrying, setRetrying] = useState(false);

  const retryCheckout = async () => {
    if (!orderId) return;
    setRetrying(true);
    try {
      const session = await apiRequest<CheckoutSessionDto>('/payments/checkout-session', {
        method: 'POST',
        body: { orderId },
      });
      window.location.assign(session.checkoutUrl);
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Cannot resume checkout',
        description: err instanceof ApiClientError ? err.message : 'Please check your order.',
      });
      setRetrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <GlassCard className="p-8 text-center">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Checkout Cancelled</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          No card was charged. You can resume payment or manage this pending order from your account.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {orderId ? (
            <GradientButton onClick={retryCheckout} isLoading={retrying}>
              <RotateCcw className="h-4 w-4" /> Retry Payment
            </GradientButton>
          ) : null}
          <Link href="/shop" className="sunbun-glass rounded-full px-6 py-2.5 text-sm font-semibold">
            Back to Shop
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}

export default function CheckoutCancelPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm">Loading...</div>}>
      <CheckoutCancelContent />
    </Suspense>
  );
}
