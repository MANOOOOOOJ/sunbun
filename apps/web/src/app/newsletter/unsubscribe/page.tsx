'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { GlassCard } from '@/components/ui/GlassCard';

function UnsubscribeContent() {
  const params = useSearchParams();
  const token = params.get('token');
  const [message, setMessage] = useState(
    token ? 'Processing unsubscribe request...' : 'Missing unsubscribe token.',
  );

  useEffect(() => {
    if (!token) return;
    apiRequest<{ message: string }>('/newsletter/unsubscribe', {
      method: 'POST',
      body: { token },
    })
      .then((res) => setMessage(res.message))
      .catch((err) =>
        setMessage(err instanceof ApiClientError ? err.message : 'Unable to unsubscribe.'),
      );
  }, [token]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <GlassCard className="p-8 text-center">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Newsletter Preferences</h1>
        <p className="mt-3 text-sm text-[var(--text-muted)]">{message}</p>
        <Link
          href="/"
          className="sunbun-cta-gradient mt-6 inline-flex rounded-full px-6 py-2.5 text-sm font-semibold"
        >
          Return Home
        </Link>
      </GlassCard>
    </div>
  );
}

export default function NewsletterUnsubscribePage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm">Loading...</div>}>
      <UnsubscribeContent />
    </Suspense>
  );
}
