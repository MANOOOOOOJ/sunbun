'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { publicEnv } from '@/lib/env';
import { GradientButton } from '@/components/ui/GradientButton';

const CONSENT_KEY = 'sunbun_cookie_consent';
const CONSENT_EVENT = 'sunbun-consent-change';

function subscribeConsent(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(CONSENT_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(CONSENT_EVENT, callback);
  };
}

function getConsentSnapshot(): boolean {
  return Boolean(window.localStorage.getItem(CONSENT_KEY));
}

function getConsentServerSnapshot(): boolean {
  // Keep hidden during SSR to avoid flash/hydration mismatch
  return true;
}

export function CookieConsentBanner() {
  const pathname = usePathname();
  const isAdminRoute = Boolean(pathname?.startsWith(publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX));
  const hasConsented = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getConsentServerSnapshot,
  );

  const saveConsent = (mode: 'essential' | 'all') => {
    window.localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ mode, updatedAt: new Date().toISOString() }),
    );
    window.dispatchEvent(new Event(CONSENT_EVENT));
  };

  if (hasConsented || isAdminRoute) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-3 bottom-20 z-30 mx-auto max-w-4xl md:inset-x-4 md:bottom-4 md:z-40"
    >
      <div className="sunbun-glass-strong flex flex-col items-start justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          Sunbun uses strictly necessary HTTP-only cookies for authentication, CSRF security, and
          your shopping bag. Optional preferences follow GDPR &amp; India DPDP consent rules.{' '}
          <Link href="/legal/privacy" className="font-semibold text-[#2B82C9] underline">
            Privacy Policy
          </Link>
          .
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <GradientButton variant="secondary" size="sm" onClick={() => saveConsent('essential')}>
            Essential Only
          </GradientButton>
          <GradientButton size="sm" onClick={() => saveConsent('all')}>
            Accept All
          </GradientButton>
        </div>
      </div>
    </div>
  );
}
