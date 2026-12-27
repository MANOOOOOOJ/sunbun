'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  NewsletterSubscribeDto,
  newsletterSubscribeSchema,
  SUNBUN_BRAND,
} from '@sunbun/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';
import { useToast } from '@/providers/toast-provider';
import { CurvedDivider } from '@/components/ui/CurvedDivider';
import { GradientButton } from '@/components/ui/GradientButton';
import { SunbunLogo } from '@/components/ui/SunbunLogo';

type NewsletterFormInput = z.input<typeof newsletterSubscribeSchema>;

export function Footer() {
  const pathname = usePathname();
  const { notify } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const isAdminRoute = Boolean(pathname?.startsWith(publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX));

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NewsletterFormInput, unknown, NewsletterSubscribeDto>({
    resolver: zodResolver(newsletterSubscribeSchema),
    defaultValues: { email: '', consentSource: 'footer' },
  });

  if (isAdminRoute) {
    return (
      <footer className="border-t border-[var(--border-pastel)] bg-white/55 px-4 py-4 text-center text-xs text-[var(--text-muted)]">
        Sunbun Operations Console · {SUNBUN_BRAND.footerCredit}
      </footer>
    );
  }

  const onSubscribe = async (values: NewsletterSubscribeDto) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/newsletter/subscribe', {
        method: 'POST',
        body: values,
      });
      notify({ variant: 'success', title: 'Subscribed!', description: res.message });
      reset();
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Subscription failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again later.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="relative z-20 mt-20 pb-24 md:pb-0">
      <CurvedDivider variant="pink" />
      <div className="bg-gradient-to-b from-[#FFD1DC]/35 via-[#E0F2FE]/45 to-[#BAE6FD]/55">
        <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 md:grid-cols-4 md:py-14 lg:px-8">
          <div className="md:col-span-1">
            <div className="flex items-center gap-2.5 text-lg font-bold text-[var(--text-primary)]">
              <SunbunLogo size={36} />
              <span>
                {SUNBUN_BRAND.name}
                <sup className="ml-0.5 text-[10px] font-semibold text-[#D15680]">&trade;</sup>
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
              <strong>{SUNBUN_BRAND.campaignTagline}</strong> Weightless watery-to-silky SPF
              formulas crafted by {SUNBUN_BRAND.legalEntity} — {SUNBUN_BRAND.tagline.toLowerCase()}.
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              {SUNBUN_BRAND.registeredOffice} · FDA Lic. {SUNBUN_BRAND.fdaLicenceNo} ·{' '}
              {SUNBUN_BRAND.customerCarePhone} · {SUNBUN_BRAND.companyEmail}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Shop &amp; Learn
            </h3>
            <ul className="mt-3 space-y-1 text-sm text-[var(--text-muted)]">
              <li>
                <Link href="/shop" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#D15680]">
                  All Sunscreens
                </Link>
              </li>
              <li>
                <Link href="/deals" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#D15680]">
                  Daily Deals
                </Link>
              </li>
              <li>
                <Link href="/deals#holiday-season" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#2B82C9]">
                  Holiday Season
                </Link>
              </li>
              <li>
                <Link href="/sun-safety" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#2B82C9]">
                  Sun Safety Blog
                </Link>
              </li>
              <li>
                <Link href="/about" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#D15680]">
                  About Sunbun
                </Link>
              </li>
              <li>
                <Link href="/faq" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#2B82C9]">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/contact" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#D15680]">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Policies
            </h3>
            <ul className="mt-3 space-y-1 text-sm text-[var(--text-muted)]">
              <li>
                <Link href="/legal/privacy" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#2B82C9]">
                  Privacy Policy (GDPR &amp; DPDP)
                </Link>
              </li>
              <li>
                <Link href="/legal/terms" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#D15680]">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/legal/refund-shipping" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#2B82C9]">
                  Refund &amp; Shipping
                </Link>
              </li>
              <li>
                <Link href="/legal/ip" className="inline-flex min-h-[38px] items-center py-1 transition hover:text-[#D15680]">
                  IP, Trademarks &amp; Legal Rights
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Sunbun Glow Notes
            </h3>
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Get SPF tips and early access to new formulas.
            </p>
            <form onSubmit={handleSubmit(onSubscribe)} className="mt-3 flex flex-col gap-2">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                placeholder="you@example.com"
                {...register('email')}
                className="rounded-full border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-xs text-[#1E293B] outline-none focus:border-[#3B9AE1]"
              />
              {errors.email ? (
                <p className="text-xs text-[#D15680]">{errors.email.message}</p>
              ) : null}
              <GradientButton type="submit" size="sm" isLoading={submitting}>
                Subscribe
              </GradientButton>
            </form>
          </div>
        </div>

        <div className="border-t border-[var(--border-pastel)] px-4 py-6 text-center text-xs text-[var(--text-muted)]">
          &copy; {new Date().getFullYear()} {SUNBUN_BRAND.name}&trade;. All Trademarks, Design,
          Formulation Trade Secrets &amp; Copyright Rights Reserved · {SUNBUN_BRAND.footerCredit}.
        </div>
      </div>
    </footer>
  );
}
