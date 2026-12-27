'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ResetPasswordDto, resetPasswordSchema } from '@sunbun/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useToast } from '@/providers/toast-provider';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

function ResetPasswordContent() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token') ?? '';
  const { notify } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordDto>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: '' },
  });

  const onSubmit = async (values: ResetPasswordDto) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: values,
      });
      notify({ variant: 'success', title: 'Password updated', description: res.message });
      router.push('/auth/login');
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Reset failed',
        description: err instanceof ApiClientError ? err.message : 'Link invalid or expired.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <GlassCard className="p-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Choose New Password</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <input type="hidden" {...register('token')} />
          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)]">
              New Strong Password
            </label>
            <input
              type="password"
              {...register('newPassword')}
              className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
            />
            {errors.newPassword ? (
              <p className="mt-1 text-xs text-[#D15680]">{errors.newPassword.message}</p>
            ) : null}
          </div>
          <GradientButton type="submit" className="w-full" isLoading={submitting}>
            Update Password
          </GradientButton>
        </form>
        <p className="mt-4 text-center text-xs">
          <Link href="/auth/login" className="text-[#2B82C9] hover:underline">
            Return to Sign In
          </Link>
        </p>
      </GlassCard>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm">Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
