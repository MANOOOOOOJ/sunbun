'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AuthProvidersStatus,
  LoginDto,
  loginSchema,
  MfaChallengeDto,
  mfaChallengeSchema,
} from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiClientError, apiRequest, getApiBaseUrl } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { TurnstileWidget } from '@/components/ui/TurnstileWidget';

type LoginFormInput = z.input<typeof loginSchema>;

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const redirectTarget = params.get('redirect') || '/account';
  const safeRedirect = redirectTarget.startsWith('/') ? redirectTarget : '/account';
  const oauthStatus = params.get('oauth');

  const { user, login, completeMfaLogin } = useAuth();
  const { notify } = useToast();

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('sunbun_admin_store_preview');
      }
      router.replace(publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX);
    }
  }, [user, router]);

  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const providersQuery = useQuery<AuthProvidersStatus>({
    queryKey: ['auth', 'providers'],
    queryFn: () => apiRequest<AuthProvidersStatus>('/auth/providers'),
    staleTime: 60_000,
    retry: 1,
  });

  const loginForm = useForm<LoginFormInput, unknown, LoginDto>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const mfaForm = useForm<MfaChallengeDto>({
    resolver: zodResolver(mfaChallengeSchema),
    defaultValues: { mfaToken: '', totpCode: '' },
  });

  const navigateAfterLogin = (role: 'ADMIN' | 'CUSTOMER') => {
    if (role === 'ADMIN') {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('sunbun_admin_store_preview');
      }
      router.replace(publicEnv.NEXT_PUBLIC_ADMIN_ROUTE_PREFIX);
      return;
    }
    if (params.get('redirect')) {
      router.push(safeRedirect);
      return;
    }
    router.push('/account');
  };

  const onLogin = async (values: LoginDto) => {
    setSubmitting(true);
    try {
      const res = await login({ ...values, turnstileToken });
      if (res.requiresTwoFactor) {
        setMfaToken(res.mfaToken);
        mfaForm.setValue('mfaToken', res.mfaToken);
        notify({ variant: 'info', title: 'Enter your 2FA authenticator code' });
        return;
      }
      notify({ variant: 'success', title: `Welcome back, ${res.user.fullName}` });
      navigateAfterLogin(res.user.role);
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Sign in failed',
        description: err instanceof ApiClientError ? err.message : 'Check your credentials.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const onVerifyMfa = async (values: MfaChallengeDto) => {
    setSubmitting(true);
    try {
      const res = await completeMfaLogin(values);
      notify({ variant: 'success', title: `Welcome back, ${res.user.fullName}` });
      navigateAfterLogin(res.user.role);
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Invalid 2FA code',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <GlassCard className="p-8">
        <Badge tone="pink">Sunbun Member</Badge>
        <h1 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
          {mfaToken ? 'Two-Factor Verification' : 'Sign In'}
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {mfaToken
            ? 'Enter the 6-digit code from your authenticator app.'
            : 'Welcome back to your Sunbun routine.'}
        </p>

        {oauthStatus === 'google_unconfigured' ? (
          <div className="mt-4 rounded-2xl border border-[#7EC8FF]/60 bg-[#BAE6FD]/25 p-3 text-xs text-[#1E293B]">
            Google Sign-In is disabled in this environment until{' '}
            <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> are added in{' '}
            <code>.env</code>. Use email &amp; password sign-in below.
          </div>
        ) : oauthStatus === 'google_cancelled' ? (
          <div className="mt-4 rounded-2xl border border-[#FF9EBB]/60 bg-[#FFE4EC]/60 p-3 text-xs text-[#1E293B]">
            Google Sign-In was cancelled before completion. Please try again or use your email.
          </div>
        ) : null}

        {!mfaToken ? (
          <form onSubmit={loginForm.handleSubmit(onLogin)} className="mt-6 space-y-4">
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">Email</label>
              <input
                type="email"
                {...loginForm.register('email')}
                className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
              />
              {loginForm.formState.errors.email ? (
                <p className="mt-1 text-xs text-[#D15680]">
                  {loginForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-muted)]">Password</label>
                <Link
                  href="/auth/forgot-password"
                  className="text-xs font-medium text-[#2B82C9] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                type="password"
                {...loginForm.register('password')}
                className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
              />
              {loginForm.formState.errors.password ? (
                <p className="mt-1 text-xs text-[#D15680]">
                  {loginForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <TurnstileWidget onToken={setTurnstileToken} />

            <GradientButton type="submit" className="w-full" isLoading={submitting}>
              Sign In
            </GradientButton>

            {providersQuery.data?.googleEnabled === true ? (
              <a
                href={`${getApiBaseUrl()}/auth/google`}
                className="flex w-full items-center justify-center rounded-full border border-[var(--border-pastel)] bg-white/75 py-2.5 text-xs font-semibold text-[#1E293B] transition hover:bg-[#BAE6FD]/40"
              >
                Continue with Google
              </a>
            ) : providersQuery.data?.googleEnabled === false ? (
              <button
                type="button"
                onClick={() =>
                  notify({
                    variant: 'info',
                    title: 'Google OAuth not configured locally',
                    description:
                      'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env to enable one-click Google login.',
                  })
                }
                className="flex w-full cursor-pointer items-center justify-center rounded-full border border-dashed border-[var(--border-pastel)] bg-white/50 py-2.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-white/75"
              >
                Google Sign-In (Configure OAuth Keys in .env)
              </button>
            ) : null}
          </form>
        ) : (
          <form onSubmit={mfaForm.handleSubmit(onVerifyMfa)} className="mt-6 space-y-4">
            <input type="hidden" {...mfaForm.register('mfaToken')} />
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">
                6-Digit Authenticator Code
              </label>
              <input
                inputMode="numeric"
                maxLength={6}
                {...mfaForm.register('totpCode')}
                placeholder="123456"
                className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-center text-lg tracking-widest text-[#1E293B]"
              />
              {mfaForm.formState.errors.totpCode ? (
                <p className="mt-1 text-xs text-[#D15680]">
                  {mfaForm.formState.errors.totpCode.message}
                </p>
              ) : null}
            </div>
            <GradientButton type="submit" className="w-full" isLoading={submitting}>
              Verify &amp; Continue
            </GradientButton>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
          New to Sunbun?{' '}
          <Link href="/auth/register" className="font-semibold text-[#D15680] hover:underline">
            Create an account
          </Link>
        </p>
      </GlassCard>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm">Loading sign in...</div>}>
      <LoginContent />
    </Suspense>
  );
}
