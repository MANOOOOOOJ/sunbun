'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { GlassCard } from '@/components/ui/GlassCard';

function VerifyEmailContent() {
  const params = useSearchParams();
  const token = params.get('token');
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>(
    token ? 'pending' : 'error',
  );
  const [message, setMessage] = useState(
    token ? 'Verifying your email...' : 'Verification token missing.',
  );

  useEffect(() => {
    if (!token) return;
    apiRequest<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
    })
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiClientError ? err.message : 'Verification link invalid.');
      });
  }, [token]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <GlassCard className="p-8 text-center">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          {status === 'success'
            ? 'Email Verified'
            : status === 'error'
              ? 'Verification Issue'
              : 'Verifying...'}
        </h1>
        <p className="mt-3 text-sm text-[var(--text-muted)]">{message}</p>
        <div className="mt-6">
          <Link
            href="/account"
            className="sunbun-cta-gradient inline-flex rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            Go to Account
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm">Verifying...</div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
