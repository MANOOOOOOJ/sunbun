'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ForgotPasswordDto, forgotPasswordSchema } from '@sunbun/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useToast } from '@/providers/toast-provider';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { TurnstileWidget } from '@/components/ui/TurnstileWidget';

export default function ForgotPasswordPage() {
  const { notify } = useToast();
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordDto>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordDto) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { ...values, turnstileToken },
      });
      setSentMessage(res.message);
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Request failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <GlassCard className="p-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Reset Password</h1>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Enter your email to receive a 30-minute secure reset link.
        </p>

        {sentMessage ? (
          <div className="mt-6 rounded-2xl bg-[#BAE6FD]/40 p-4 text-sm text-[var(--text-primary)]">
            {sentMessage}
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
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
            <TurnstileWidget onToken={setTurnstileToken} />
            <GradientButton type="submit" className="w-full" isLoading={submitting}>
              Send Reset Link
            </GradientButton>
          </form>
        )}

        <p className="mt-6 text-center text-xs">
          <Link href="/auth/login" className="font-semibold text-[#2B82C9] hover:underline">
            Back to Sign In
          </Link>
        </p>
      </GlassCard>
    </div>
  );
}
