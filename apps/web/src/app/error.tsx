'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { reportClientError } from '@/lib/monitoring';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, 'GlobalErrorBoundary');
  }, [error]);

  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <GlassCard className="p-10 text-center">
        <Badge tone="blue">500 Unexpected Error</Badge>
        <h1 className="mt-4 text-3xl font-bold text-[var(--text-primary)]">
          Something paused our glow
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          We encountered an unexpected error. Please retry or head back to the storefront.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <GradientButton onClick={() => reset()}>Try Again</GradientButton>
          <Link href="/" className="sunbun-glass rounded-full px-6 py-2.5 text-sm font-semibold">
            Return Home
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
