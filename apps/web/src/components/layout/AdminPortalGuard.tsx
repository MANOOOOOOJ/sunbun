'use client';

import { ShieldCheck } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useSyncExternalStore } from 'react';
import { publicEnv } from '@/lib/env';
import { useAuth } from '@/providers/auth-provider';

const STORE_PREVIEW_KEY = 'sunbun_admin_store_preview';
const PREVIEW_EVENT = 'sunbun-admin-preview-change';

function subscribePreview(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(PREVIEW_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PREVIEW_EVENT, callback);
  };
}

function getPreviewSnapshot(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get('preview') === 'store') {
    window.sessionStorage.setItem(STORE_PREVIEW_KEY, '1');
    return true;
  }
  return window.sessionStorage.getItem(STORE_PREVIEW_KEY) === '1';
}

function getPreviewServerSnapshot(): boolean {
  return false;
}

/**
 * Keeps authenticated ADMIN accounts strictly inside the Admin Operations Console
 * instead of rendering the customer-facing storefront, unless explicitly previewing
 * via `?preview=store`.
 */
export function AdminPortalGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const storePreviewActive = useSyncExternalStore(
    subscribePreview,
    getPreviewSnapshot,
    getPreviewServerSnapshot,
  );

  const adminPrefix = publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX.startsWith('/')
    ? publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX
    : `/${publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX}`;
  const isAdminRoute = Boolean(pathname?.startsWith(adminPrefix));
  const isAdminUser = user?.role === 'ADMIN';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isAdminUser) {
      if (window.sessionStorage.getItem(STORE_PREVIEW_KEY)) {
        window.sessionStorage.removeItem(STORE_PREVIEW_KEY);
        window.dispatchEvent(new Event(PREVIEW_EVENT));
      }
      return;
    }

    if (!isAdminRoute && !storePreviewActive) {
      router.replace(adminPrefix);
    }
  }, [isAdminUser, isAdminRoute, adminPrefix, storePreviewActive, pathname, router]);

  if (!isLoading && isAdminUser && !isAdminRoute && !storePreviewActive) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center px-4">
        <div className="sunbun-glass max-w-md rounded-3xl p-8 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#FFD1DC] to-[#BAE6FD] text-[#1E293B]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
            Opening Sunbun Admin Dashboard...
          </h1>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Administrator sessions load directly into Operations Console for product, order, and
            inventory management.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {isAdminUser && !isAdminRoute && storePreviewActive ? (
        <div className="border-b border-[#D15680]/30 bg-[#FFD1DC]/55 px-4 py-2 text-center text-xs font-semibold text-[#1E293B]">
          Admin Storefront Preview ·{' '}
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.sessionStorage.removeItem(STORE_PREVIEW_KEY);
                window.dispatchEvent(new Event(PREVIEW_EVENT));
              }
              router.replace(adminPrefix);
            }}
            className="ml-1 cursor-pointer underline hover:text-[#9D174D]"
          >
            Return to Admin Dashboard
          </button>
        </div>
      ) : null}
      {children}
    </>
  );
}
