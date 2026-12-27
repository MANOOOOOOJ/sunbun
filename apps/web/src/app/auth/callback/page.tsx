'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();

  useEffect(() => {
    Promise.all([
      refreshUser(),
      apiRequest('/cart/merge', { method: 'POST' }).catch(() => undefined),
    ]).finally(() => {
      router.replace('/account');
    });
  }, [refreshUser, router]);

  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center text-sm text-[var(--text-muted)]">
      Completing secure sign-in...
    </div>
  );
}
