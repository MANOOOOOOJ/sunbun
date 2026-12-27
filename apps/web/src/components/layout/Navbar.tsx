'use client';

import { SUNBUN_BRAND } from '@sunbun/shared';
import { motion } from 'framer-motion';
import { SUNBUN_SPRINGS, useCartAnimation } from '@/components/motion';
import {
  ExternalLink,
  Flame,
  Gift,
  Home,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Sun,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { useCart } from '@/hooks/use-cart';
import { publicEnv } from '@/lib/env';
import { useAuth } from '@/providers/auth-provider';
import { useCartDrawer } from '@/providers/cart-drawer-provider';
import { useTheme } from '@/providers/theme-provider';
import { SunbunLogo } from '@/components/ui/SunbunLogo';

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const { openDrawer } = useCartDrawer();
  const { bagPulseKey } = useCartAnimation();
  const { theme, toggleTheme } = useTheme();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const isAdminRoute = Boolean(pathname?.startsWith(publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX));

  if (isAdminRoute) {
    return (
      <header className="sunbun-glass-strong sticky top-0 z-40 border-b border-[var(--border-pastel)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--text-primary)]">
            <SunbunLogo size={36} />
            <span>{SUNBUN_BRAND.name} Admin Panel</span>
            <span className="hidden items-center gap-1 rounded-full bg-[#FFD1DC]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#9D174D] sm:inline-flex">
              <ShieldCheck className="h-3 w-3" /> Operations (:3200)
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <a
              href={`${publicEnv.NEXT_PUBLIC_APP_URL}/?preview=store`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (typeof window !== 'undefined') {
                  const host = window.location.hostname;
                  const isLocalPort3200 =
                    window.location.port === '3200' &&
                    (host === 'localhost' || host === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(host));
                  if (isLocalPort3200) {
                    e.preventDefault();
                    window.open(
                      `${window.location.protocol}//${host}:3100/?preview=store`,
                      '_blank',
                      'noopener,noreferrer',
                    );
                  }
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-pastel)] bg-white/80 px-3.5 text-xs font-semibold text-[#2B82C9] transition hover:bg-white"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Public Store
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[#FFD1DC]/45"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#FCE7F3] px-3.5 text-xs font-semibold text-[#9D174D] transition hover:opacity-90"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            ) : null}
          </div>
        </div>
      </header>
    );
  }

  const itemCount = cart?.itemCount ?? 0;

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
  };

  return (
    <header className="sunbun-glass-strong sticky top-0 z-40 border-b border-[var(--border-pastel)]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--text-primary)]"
        >
          <SunbunLogo size={38} />
          <span>
            {SUNBUN_BRAND.name}
            <sup className="ml-0.5 text-[10px] font-semibold text-[#D15680]">&trade;</sup>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-5 md:flex lg:gap-7">
          <Link
            href="/shop"
            className="text-sm font-medium text-[var(--text-primary)] transition hover:text-[#D15680]"
          >
            Shop
          </Link>
          <Link
            href="/deals"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FFD1DC]/70 to-[#BAE6FD]/70 px-3 py-1 text-xs font-bold text-[#9D174D] transition hover:opacity-90"
          >
            <Flame className="h-3.5 w-3.5 text-[#D15680]" aria-hidden="true" />
            Daily Deals
          </Link>
          <Link
            href="/deals#holiday-season"
            className="inline-flex items-center gap-1 text-sm font-medium text-[var(--text-primary)] transition hover:text-[#D15680]"
          >
            <Gift className="h-3.5 w-3.5 text-[#2B82C9]" aria-hidden="true" />
            Holiday Season
          </Link>
          <Link
            href="/sun-safety"
            className="text-sm font-medium text-[var(--text-primary)] transition hover:text-[#2B82C9]"
          >
            Sun Safety
          </Link>
          <Link
            href="/about"
            className="text-sm font-medium text-[var(--text-primary)] transition hover:text-[#D15680]"
          >
            About
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {searchOpen ? (
            <form onSubmit={handleSearchSubmit} className="hidden items-center sm:flex">
              <label htmlFor="navbar-search" className="sr-only">
                Search sunscreens
              </label>
              <input
                id="navbar-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search SPF, mineral..."
                autoFocus
                className="w-44 rounded-full border border-[var(--border-pastel)] bg-white/85 px-3.5 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#3B9AE1] lg:w-56"
              />
            </form>
          ) : null}

          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label={searchOpen ? 'Close search' : 'Search products'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[#BAE6FD]/45"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[#FFD1DC]/45"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          <Link
            href={user ? '/account' : '/auth/login'}
            aria-label={user ? 'My Account' : 'Sign in'}
            className="hidden h-9 items-center gap-1.5 rounded-full border border-[var(--border-pastel)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[#FFD1DC]/40 sm:inline-flex"
          >
            <User className="h-3.5 w-3.5" />
            <span>{user ? user.fullName.split(' ')[0] : 'Account'}</span>
          </Link>

          <button
            type="button"
            data-sunbun-bag-target="true"
            onClick={openDrawer}
            aria-label={`Open shopping bag (${itemCount} items)`}
            className="relative flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] px-3.5 text-xs font-semibold text-[#1E293B] shadow-sm transition hover:-translate-y-0.5 hover:shadow active:scale-95"
          >
            <ShoppingBag className="h-4 w-4" />
            <motion.span
              key={`${bagPulseKey}-${itemCount}`}
              initial={{ scale: 1.28 }}
              animate={{ scale: 1 }}
              transition={SUNBUN_SPRINGS.tactile}
            >
              {itemCount}
            </motion.span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[#FFD1DC]/40 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-[var(--border-pastel)] px-4 py-4 md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-4 flex gap-2">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Sunbun SPF..."
              className="flex-1 rounded-full border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B] outline-none"
            />
            <button
              type="submit"
              className="sunbun-cta-gradient rounded-full px-4 py-2 text-xs font-semibold"
            >
              Go
            </button>
          </form>
          <div className="flex flex-col gap-3 text-sm font-medium">
            <Link href="/shop" onClick={() => setMobileOpen(false)} className="py-1">
              Shop Sunscreens
            </Link>
            <Link
              href="/deals"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 py-1 font-semibold text-[#D15680]"
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              Daily Deals
            </Link>
            <Link
              href="/deals#holiday-season"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 py-1 font-semibold text-[#2B82C9]"
            >
              <Gift className="h-4 w-4" aria-hidden="true" />
              Holiday Season
            </Link>
            <Link href="/sun-safety" onClick={() => setMobileOpen(false)} className="py-1">
              Sun Safety Blog
            </Link>
            <Link href="/about" onClick={() => setMobileOpen(false)} className="py-1">
              About Sunbun
            </Link>
            <Link
              href={user ? '/account' : '/auth/login'}
              onClick={() => setMobileOpen(false)}
              className="py-1"
            >
              {user ? 'My Account' : 'Sign In / Register'}
            </Link>
          </div>
        </div>
      ) : null}

      {/* Mobile Bottom App Bar for One-Thumb Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="sunbun-glass-strong fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border-pastel)] px-1 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <Link
          href="/"
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
            pathname === '/' ? 'text-[#D15680]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Home</span>
        </Link>
        <Link
          href="/shop"
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
            pathname === '/shop' ? 'text-[#D15680]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Store className="h-4 w-4" aria-hidden="true" />
          <span>Shop</span>
        </Link>
        <Link
          href="/deals"
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
            pathname === '/deals' ? 'text-[#D15680]' : 'text-[var(--text-muted)]'
          }`}
        >
          <Flame className="h-4 w-4 text-[#D15680]" aria-hidden="true" />
          <span>Deals</span>
        </Link>
        <Link
          href="/deals#holiday-season"
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold text-[#2B82C9]"
        >
          <Gift className="h-4 w-4" aria-hidden="true" />
          <span>Holiday</span>
        </Link>
        <button
          type="button"
          data-sunbun-bag-target="true"
          onClick={openDrawer}
          className="relative flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold text-[var(--text-muted)] transition active:scale-95"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          <motion.span
            key={`mob-${bagPulseKey}-${itemCount}`}
            initial={{ scale: 1.2 }}
            animate={{ scale: 1 }}
            transition={SUNBUN_SPRINGS.tactile}
          >
            Bag ({itemCount})
          </motion.span>
        </button>
      </nav>
    </header>
  );
}
