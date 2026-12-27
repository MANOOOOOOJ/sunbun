'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AddressDto,
  addressSchema,
  ChangePasswordDto,
  changePasswordSchema,
  CheckoutSessionDto,
  DeleteAccountDto,
  deleteAccountSchema,
  OrderDto,
  PaginatedResponse,
  TotpSetupResponse,
  UpdateProfileDto,
  updateProfileSchema,
  UserAddressDto,
  UserProfileDto,
} from '@sunbun/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, LogOut, MapPin, Package, Shield, Trash2, User } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiClientError, apiRequest, downloadBinaryFile } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

type AccountTab = 'profile' | 'orders' | 'addresses' | 'security' | 'privacy';
type AddressFormInput = z.input<typeof addressSchema>;

export default function AccountPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading, logout, refreshUser } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<AccountTab>('profile');
  const [totpSetup, setTotpSetup] = useState<TotpSetupResponse | null>(null);
  const [totpEnableCode, setTotpEnableCode] = useState('');
  const [totpDisablePassword, setTotpDisablePassword] = useState('');
  const [totpDisableCode, setTotpDisableCode] = useState('');

  const profileQuery = useQuery<UserProfileDto>({
    queryKey: ['user', 'profile'],
    queryFn: () => apiRequest<UserProfileDto>('/users/me'),
    enabled: Boolean(user),
  });

  const addressesQuery = useQuery<UserAddressDto[]>({
    queryKey: ['user', 'addresses'],
    queryFn: () => apiRequest<UserAddressDto[]>('/users/me/addresses'),
    enabled: Boolean(user),
  });

  const ordersQuery = useQuery<PaginatedResponse<OrderDto>>({
    queryKey: ['user', 'orders'],
    queryFn: () => apiRequest<PaginatedResponse<OrderDto>>('/orders?limit=20'),
    enabled: Boolean(user),
  });

  const profileForm = useForm<UpdateProfileDto>({
    resolver: zodResolver(updateProfileSchema),
    values: {
      fullName: profileQuery.data?.fullName ?? user?.fullName ?? '',
      phone: profileQuery.data?.phone ?? '',
      consentMarketing: profileQuery.data?.consentMarketing ?? false,
    },
  });

  const passwordForm = useForm<ChangePasswordDto>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const addressForm = useForm<AddressFormInput, unknown, AddressDto>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: 'Home',
      recipientName: '',
      line1: '',
      line2: '',
      city: '',
      state: '',
      postalCode: '',
      countryCode: 'US',
      phone: '',
      isDefault: true,
    },
  });

  const deleteForm = useForm<DeleteAccountDto>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '', confirmText: 'DELETE MY ACCOUNT' },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (dto: UpdateProfileDto) =>
      apiRequest<UserProfileDto>('/users/me', {
        method: 'PATCH',
        body: { ...dto, phone: dto.phone?.trim() ? dto.phone.trim() : null },
      }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Profile updated' });
      await queryClient.invalidateQueries({ queryKey: ['user', 'profile'] });
      await refreshUser();
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save profile.',
      });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (dto: ChangePasswordDto) =>
      apiRequest<{ message: string }>('/users/me/change-password', { method: 'POST', body: dto }),
    onSuccess: () => {
      passwordForm.reset();
      notify({ variant: 'success', title: 'Password updated' });
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Password change failed',
        description: err instanceof ApiClientError ? err.message : 'Check current password.',
      });
    },
  });

  const createAddressMutation = useMutation({
    mutationFn: (dto: AddressDto) =>
      apiRequest<UserAddressDto>('/users/me/addresses', { method: 'POST', body: dto }),
    onSuccess: async () => {
      addressForm.reset();
      notify({ variant: 'success', title: 'Address saved' });
      await queryClient.invalidateQueries({ queryKey: ['user', 'addresses'] });
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Could not save address',
        description: err instanceof ApiClientError ? err.message : 'Invalid address.',
      });
    },
  });

  const deleteAddressMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: true }>(`/users/me/addresses/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      notify({ variant: 'info', title: 'Address removed' });
      await queryClient.invalidateQueries({ queryKey: ['user', 'addresses'] });
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<OrderDto>(`/orders/${id}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by customer via Account portal' },
      }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Order cancelled' });
      await queryClient.invalidateQueries({ queryKey: ['user', 'orders'] });
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Cannot cancel order',
        description: err instanceof ApiClientError ? err.message : 'Unable to cancel.',
      });
    },
  });

  const handleInitTotp = async () => {
    try {
      const setup = await apiRequest<TotpSetupResponse>('/auth/2fa/setup', { method: 'POST' });
      setTotpSetup(setup);
    } catch (err) {
      notify({
        variant: 'error',
        title: '2FA setup error',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  const handleEnableTotp = async () => {
    try {
      await apiRequest('/auth/2fa/enable', {
        method: 'POST',
        body: { totpCode: totpEnableCode.trim() },
      });
      setTotpSetup(null);
      setTotpEnableCode('');
      notify({ variant: 'success', title: 'Two-factor authentication enabled!' });
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['user', 'profile'] });
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Invalid code',
        description: err instanceof ApiClientError ? err.message : 'Check authenticator app.',
      });
    }
  };

  const handleDisableTotp = async () => {
    try {
      await apiRequest('/auth/2fa/disable', {
        method: 'POST',
        body: { password: totpDisablePassword, totpCode: totpDisableCode.trim() },
      });
      setTotpDisablePassword('');
      setTotpDisableCode('');
      notify({ variant: 'info', title: 'Two-factor authentication disabled' });
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['user', 'profile'] });
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Unable to disable 2FA',
        description: err instanceof ApiClientError ? err.message : 'Check credentials.',
      });
    }
  };

  const handleExportData = async () => {
    try {
      const exported = await apiRequest<Record<string, unknown>>('/users/me/export');
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `sunbun-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      notify({ variant: 'success', title: 'Personal data exported (JSON)' });
    } catch {
      notify({ variant: 'error', title: 'Export failed' });
    }
  };

  const handleExportExcelData = async () => {
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await downloadBinaryFile('/users/me/export.xlsx', `sunbun-my-data-${stamp}.xlsx`);
      notify({ variant: 'success', title: 'Personal data Excel (.xlsx) downloaded' });
    } catch {
      notify({ variant: 'error', title: 'Excel export failed' });
    }
  };

  const handleDeleteAccount = async (dto: DeleteAccountDto) => {
    try {
      await apiRequest('/users/me', { method: 'DELETE', body: dto });
      notify({ variant: 'info', title: 'Account deleted & anonymized' });
      await logout();
      router.push('/');
    } catch (err) {
      notify({
        variant: 'error',
        title: 'Account deletion failed',
        description: err instanceof ApiClientError ? err.message : 'Verify password.',
      });
    }
  };

  if (authLoading) {
    return <div className="py-20 text-center text-sm">Loading account...</div>;
  }

  if (!user) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          title="Sign in to view your account"
          description="Access your saved addresses, order history, 2FA security, and GDPR/DPDP privacy controls."
          actionLabel="Sign In"
          actionHref="/auth/login?redirect=/account"
        />
      </div>
    );
  }

  const profile = profileQuery.data;

  const tabs: Array<{ id: AccountTab; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'security', label: 'Security & 2FA', icon: Shield },
    { id: 'privacy', label: 'Privacy (GDPR/DPDP)', icon: Download },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="pink">My Sunbun</Badge>
          <h1 className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
            Hello, {user.fullName}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {user.email} · {user.emailVerified ? 'Verified Email' : 'Email Unverified'}
          </p>
        </div>

        <GradientButton
          variant="secondary"
          size="sm"
          onClick={async () => {
            await logout();
            router.push('/');
          }}
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </GradientButton>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-[#3B9AE1] bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] !text-[#1E293B]'
                  : 'border-[var(--border-pastel)] bg-white/70 text-[#334155] dark:bg-slate-800/75 dark:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-8">
        {tab === 'profile' ? (
          <GlassCard className="max-w-xl p-6">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Profile Details</h2>
            <form
              onSubmit={profileForm.handleSubmit((vals) => updateProfileMutation.mutate(vals))}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Full Name</label>
                <input
                  {...profileForm.register('fullName')}
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Phone (Encrypted at Rest)
                </label>
                <input
                  {...profileForm.register('phone')}
                  placeholder="+1 555 019 2026"
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
                <input
                  type="checkbox"
                  {...profileForm.register('consentMarketing')}
                  className="accent-[#D15680]"
                />
                Receive Sunbun Glow Notes newsletter updates
              </label>
              <GradientButton type="submit" isLoading={updateProfileMutation.isPending}>
                Save Profile
              </GradientButton>
            </form>
          </GlassCard>
        ) : null}

        {tab === 'orders' ? (
          <div className="space-y-4">
            {ordersQuery.data?.items.length ? (
              ordersQuery.data.items.map((order) => (
                <GlassCard key={order.id} className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-pastel)] pb-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        Order {order.orderNumber}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {new Date(order.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone={order.status === 'PAID' ? 'blue' : 'pink'}>{order.status}</Badge>
                      <span className="text-base font-bold text-[var(--text-primary)]">
                        {formatCurrency(order.totalCents, order.currency)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex justify-between text-xs">
                        <span>
                          {item.productName} ({item.variantLabel}) × {item.quantity}
                        </span>
                        <span className="font-semibold">
                          {formatCurrency(item.totalPriceCents, order.currency)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    {order.status === 'PENDING' ? (
                      <GradientButton
                        size="sm"
                        onClick={async () => {
                          const session = await apiRequest<CheckoutSessionDto>(
                            '/payments/checkout-session',
                            { method: 'POST', body: { orderId: order.id } },
                          );
                          window.location.assign(session.checkoutUrl);
                        }}
                      >
                        Pay Now
                      </GradientButton>
                    ) : null}
                    {order.status === 'PENDING' || order.status === 'PAID' ? (
                      <GradientButton
                        size="sm"
                        variant="secondary"
                        isLoading={cancelOrderMutation.isPending}
                        onClick={() => cancelOrderMutation.mutate(order.id)}
                      >
                        Cancel Order
                      </GradientButton>
                    ) : null}
                  </div>
                </GlassCard>
              ))
            ) : (
              <EmptyState
                title="No orders yet"
                description="Your future Sunbun orders and tracking statuses will appear here."
                actionLabel="Shop Sunscreens"
                actionHref="/shop"
              />
            )}
          </div>
        ) : null}

        {tab === 'addresses' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="space-y-4">
              {addressesQuery.data?.length ? (
                addressesQuery.data.map((addr) => (
                  <GlassCard key={addr.id} className="flex items-start justify-between p-5">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[var(--text-primary)]">{addr.label}</p>
                        {addr.isDefault ? <Badge tone="blue">Default</Badge> : null}
                      </div>
                      <p className="mt-1 text-xs font-medium">{addr.recipientName}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {addr.line1}, {addr.city}, {addr.state} {addr.postalCode}, {addr.countryCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAddressMutation.mutate(addr.id)}
                      aria-label="Delete address"
                      className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[#D15680]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </GlassCard>
                ))
              ) : (
                <GlassCard className="p-6 text-sm text-[var(--text-muted)]">
                  No saved addresses yet.
                </GlassCard>
              )}
            </div>

            <GlassCard className="p-6">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Add Shipping Address</h2>
              <form
                onSubmit={addressForm.handleSubmit((vals) => createAddressMutation.mutate(vals))}
                className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                <input
                  placeholder="Label (Home / Work)"
                  {...addressForm.register('label')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Recipient Full Name"
                  {...addressForm.register('recipientName')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Street Address"
                  {...addressForm.register('line1')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B] sm:col-span-2"
                />
                <input
                  placeholder="City"
                  {...addressForm.register('city')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="State"
                  {...addressForm.register('state')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Postal Code"
                  {...addressForm.register('postalCode')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Country (US / IN)"
                  {...addressForm.register('countryCode')}
                  className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs uppercase text-[#1E293B]"
                />
                <div className="sm:col-span-2">
                  <GradientButton type="submit" size="sm" isLoading={createAddressMutation.isPending}>
                    Save Address
                  </GradientButton>
                </div>
              </form>
            </GlassCard>
          </div>
        ) : null}

        {tab === 'security' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <GlassCard className="p-6">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Change Password</h2>
              <form
                onSubmit={passwordForm.handleSubmit((vals) => changePasswordMutation.mutate(vals))}
                className="mt-4 space-y-3"
              >
                <input
                  type="password"
                  placeholder="Current Password"
                  {...passwordForm.register('currentPassword')}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                />
                <input
                  type="password"
                  placeholder="New Strong Password"
                  {...passwordForm.register('newPassword')}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2 text-sm text-[#1E293B]"
                />
                <GradientButton type="submit" size="sm" isLoading={changePasswordMutation.isPending}>
                  Update Password
                </GradientButton>
              </form>
            </GlassCard>

            <GlassCard className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Authenticator 2FA (TOTP)
                </h2>
                <Badge tone={user.totpEnabled ? 'blue' : 'pink'}>
                  {user.totpEnabled ? 'Active' : 'Off'}
                </Badge>
              </div>

              {!user.totpEnabled ? (
                <div className="mt-4 space-y-4">
                  {!totpSetup ? (
                    <GradientButton size="sm" onClick={handleInitTotp}>
                      Set Up 2FA Authenticator
                    </GradientButton>
                  ) : (
                    <div className="space-y-3">
                      <Image
                        src={totpSetup.qrCodeDataUrl}
                        alt="TOTP QR Code"
                        width={180}
                        height={180}
                        unoptimized
                        className="rounded-2xl border border-[var(--border-pastel)] bg-white p-2"
                      />
                      <p className="text-xs text-[var(--text-muted)]">
                        Manual key: <code className="font-mono">{totpSetup.manualEntryKey}</code>
                      </p>
                      <div className="flex gap-2">
                        <input
                          value={totpEnableCode}
                          onChange={(e) => setTotpEnableCode(e.target.value)}
                          placeholder="6-digit code"
                          maxLength={6}
                          className="w-36 rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-sm text-[#1E293B]"
                        />
                        <GradientButton size="sm" onClick={handleEnableTotp}>
                          Verify &amp; Enable
                        </GradientButton>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-xs text-[var(--text-muted)]">
                    Two-factor authentication protects your account.
                  </p>
                  {user.role !== 'ADMIN' ? (
                    <div className="space-y-2">
                      <input
                        type="password"
                        value={totpDisablePassword}
                        onChange={(e) => setTotpDisablePassword(e.target.value)}
                        placeholder="Current password"
                        className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                      />
                      <input
                        value={totpDisableCode}
                        onChange={(e) => setTotpDisableCode(e.target.value)}
                        placeholder="6-digit TOTP code"
                        maxLength={6}
                        className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                      />
                      <GradientButton variant="secondary" size="sm" onClick={handleDisableTotp}>
                        Disable 2FA
                      </GradientButton>
                    </div>
                  ) : null}
                </div>
              )}
            </GlassCard>
          </div>
        ) : null}

        {tab === 'privacy' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <GlassCard className="space-y-4 p-6">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Export Personal Data
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Under GDPR Art. 20 &amp; the India Digital Personal Data Protection (DPDP) Act,
                download a portable JSON or multi-sheet Excel (.xlsx) workbook of your profile,
                decrypted shipping addresses, orders, and reviews. Consent recorded:{' '}
                {profile?.consentDpdpAcceptedAt
                  ? new Date(profile.consentDpdpAcceptedAt).toLocaleDateString()
                  : 'On registration'}
                .
              </p>
              <div className="flex flex-wrap gap-3">
                <GradientButton size="sm" onClick={handleExportExcelData}>
                  <FileSpreadsheet className="h-4 w-4" /> Download Excel (.xlsx)
                </GradientButton>
                <GradientButton variant="secondary" size="sm" onClick={handleExportData}>
                  <Download className="h-4 w-4" /> Download JSON Export
                </GradientButton>
              </div>
            </GlassCard>

            <GlassCard className="space-y-4 border-[#FF9EBB]/70 p-6">
              <h2 className="text-lg font-bold text-[#D15680]">Delete &amp; Anonymize Account</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Permanently scrubs your name, email, phone, addresses, and sessions. Type{' '}
                <code>DELETE MY ACCOUNT</code> to confirm.
              </p>
              <form
                onSubmit={deleteForm.handleSubmit(handleDeleteAccount)}
                className="space-y-3"
              >
                {profile?.hasPassword ? (
                  <input
                    type="password"
                    placeholder="Current Password"
                    {...deleteForm.register('password')}
                    className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                  />
                ) : null}
                <input
                  placeholder="Type DELETE MY ACCOUNT"
                  {...deleteForm.register('confirmText')}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <GradientButton type="submit" variant="secondary" size="sm">
                  Permanently Delete Account
                </GradientButton>
              </form>
            </GlassCard>
          </div>
        ) : null}
      </div>
    </div>
  );
}
