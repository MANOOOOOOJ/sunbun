'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ContactMessageDto, contactMessageSchema, SUNBUN_BRAND } from '@sunbun/shared';
import { Mail, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { TurnstileWidget } from '@/components/ui/TurnstileWidget';

export default function ContactPage() {
  const { notify } = useToast();
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactMessageDto>({
    resolver: zodResolver(contactMessageSchema),
    defaultValues: { name: '', email: '', subject: '', message: '' },
  });

  const onSubmit = async (values: ContactMessageDto) => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ id: string; message: string }>('/contact', {
        method: 'POST',
        body: { ...values, turnstileToken },
      });
      setSubmittedRef(res.id);
      reset();
      notify({ variant: 'success', title: 'Message sent!', description: res.message });
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Unable to send message',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <Badge tone="pink">Care Team</Badge>
        <h1 className="mt-3 text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
          Contact Sunbun
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Questions about SPF selection, orders, or wholesale? Reach {SUNBUN_BRAND.owner}&apos;s team
          directly.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
        <GlassCard className="space-y-4 p-6 md:col-span-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Mail className="h-4 w-4 text-[#D15680]" /> Customer Care Desk
          </div>
          <div className="space-y-1 text-xs text-[var(--text-muted)]">
            <p>{SUNBUN_BRAND.companyEmail}</p>
            <p>{SUNBUN_BRAND.supportEmail}</p>
            <p className="font-semibold text-[var(--text-primary)]">
              {SUNBUN_BRAND.customerCarePhone}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-2 text-sm font-bold text-[var(--text-primary)]">
            <MessageSquare className="h-4 w-4 text-[#2B82C9]" /> Registered Office
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            {SUNBUN_BRAND.legalEntity}
            <br />
            {SUNBUN_BRAND.registeredOffice}
            <br />
            Response time: within 1 business day (Mon–Fri)
          </p>
        </GlassCard>

        <GlassCard className="p-6 md:col-span-2">
          {submittedRef ? (
            <div className="rounded-2xl bg-[#BAE6FD]/40 p-5 text-sm">
              Thank you! Your inquiry reference is <code>{submittedRef}</code>.
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Name</label>
                  <input
                    {...register('name')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                  />
                  {errors.name ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.name.message}</p>
                  ) : null}
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Email</label>
                  <input
                    type="email"
                    {...register('email')}
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                  />
                  {errors.email ? (
                    <p className="mt-1 text-xs text-[#D15680]">{errors.email.message}</p>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Subject</label>
                <input
                  {...register('subject')}
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                />
                {errors.subject ? (
                  <p className="mt-1 text-xs text-[#D15680]">{errors.subject.message}</p>
                ) : null}
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Message</label>
                <textarea
                  rows={4}
                  {...register('message')}
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                />
                {errors.message ? (
                  <p className="mt-1 text-xs text-[#D15680]">{errors.message.message}</p>
                ) : null}
              </div>

              <TurnstileWidget onToken={setTurnstileToken} />

              <GradientButton type="submit" isLoading={submitting}>
                Send Message
              </GradientButton>
            </form>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
