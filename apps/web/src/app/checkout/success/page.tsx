'use client';

import { OrderDto } from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { apiRequest } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';

function CheckoutSuccessContent() {
  const params = useSearchParams();
  const orderId = params.get('order');
  const mode = params.get('mode');
  const isBooking = mode === 'booking';

  const orderQuery = useQuery<OrderDto>({
    queryKey: ['order', orderId],
    queryFn: () => apiRequest<OrderDto>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
    refetchInterval: (q) => (!isBooking && q.state.data?.status === 'PENDING' ? 2500 : false),
  });

  const order = orderQuery.data;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <GlassCard className="p-8 text-center">
        <div className="sunbun-product-halo mx-auto flex h-16 w-16 items-center justify-center rounded-full text-[#1E293B]">
          <CheckCircle2 className="h-8 w-8 text-[#2B82C9]" />
        </div>
        <Badge tone="blue" className="mt-4">
          {isBooking ? 'Booking Logged · Sent to Sunbun Admin' : 'Thank you for glowing with Sunbun'}
        </Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)]">
          {isBooking ? 'Booking Request Sent!' : 'Order Received!'}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          {order
            ? `Order ${order.orderNumber} (${order.status}) has been logged for ${formatPrice(order.totalCents)}.`
            : isBooking
              ? 'Your Sunbun booking request was transmitted to the Admin Panel and auto-saved to the live orders Excel sheet.'
              : 'Your payment has been submitted to Stripe and your confirmation email is on the way.'}
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/account"
            className="sunbun-cta-gradient rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            View Order History
          </Link>
          <Link
            href="/shop"
            className="sunbun-glass rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            Continue Shopping
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm">Loading receipt...</div>}>
      <CheckoutSuccessContent />
    </Suspense>
  );
}
