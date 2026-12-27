'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AuthProvidersStatus, RegisterDto, registerSchema } from '@sunbun/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiClientError, apiRequest, getApiBaseUrl } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { TurnstileWidget } from '@/components/ui/TurnstileWidget';

type RegisterFormInput = z.input<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerUser } = useAuth();
  const { notify } = useToast();
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const providersQuery = useQuery<AuthProvidersStatus>({
    queryKey: ['auth', 'providers'],
    queryFn: () => apiRequest<AuthProvidersStatus>('/auth/providers'),
    staleTime: 60_000,
    retry: 1,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormInput, unknown, RegisterDto>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      acceptPrivacyPolicy: true,
      consentMarketing: false,
    },
  });

  const onSubmit = async (values: RegisterDto) => {
    setSubmitting(true);
    try {
      await registerUser({ ...values, turnstileToken });
      notify({
        variant: 'success',
        title: 'Account created!',
        description: 'Check your email inbox to verify your address.',
      });
      router.push('/account');
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Registration failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <GlassCard className="p-8">
        <Badge tone="blue">Join Sunbun</Badge>
        <h1 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">Create Account</h1>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)]">Full Name</label>
            <input
              {...register('fullName')}
              className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
            />
            {errors.fullName ? (
              <p className="mt-1 text-xs text-[#D15680]">{errors.fullName.message}</p>
            ) : null}
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)]">Email</label>
            <input
              type="email"
              {...register('email')}
              className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-[#D15680]">{errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)]">
              Password (10+ chars, upper, lower, digit, symbol)
            </label>
            <input
              type="password"
              {...register('password')}
              className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
            />
            {errors.password ? (
              <p className="mt-1 text-xs text-[#D15680]">{errors.password.message}</p>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              {...register('acceptPrivacyPolicy')}
              className="mt-0.5 accent-[#D15680]"
            />
            <span>
              I accept the{' '}
              <Link href="/legal/privacy" className="font-semibold text-[#2B82C9] underline">
                Privacy Policy (GDPR &amp; India DPDP)
              </Link>{' '}
              and{' '}
              <Link href="/legal/terms" className="font-semibold text-[#2B82C9] underline">
                Terms
              </Link>
              .
            </span>
          </label>
          {errors.acceptPrivacyPolicy ? (
            <p className="text-xs text-[#D15680]">{errors.acceptPrivacyPolicy.message}</p>
          ) : null}

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              {...register('consentMarketing')}
              className="mt-0.5 accent-[#2B82C9]"
            />
            <span>Send me optional SPF drops &amp; skincare tips.</span>
          </label>

          <TurnstileWidget onToken={setTurnstileToken} />

          <GradientButton type="submit" className="w-full" isLoading={submitting}>
            Create Account
          </GradientButton>

          {providersQuery.data?.googleEnabled === true ? (
            <a
              href={`${getApiBaseUrl()}/auth/google`}
              className="flex w-full items-center justify-center rounded-full border border-[var(--border-pastel)] bg-white/75 py-2.5 text-xs font-semibold text-[#1E293B] transition hover:bg-[#BAE6FD]/40"
            >
              Sign up with Google
            </a>
          ) : null}
        </form>

        <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link href="/auth/login" className="font-semibold text-[#D15680] hover:underline">
            Sign in
          </Link>
        </p>
      </GlassCard>
    </div>
  );
}
