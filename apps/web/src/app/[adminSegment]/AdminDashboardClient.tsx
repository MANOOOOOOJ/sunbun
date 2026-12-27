'use client';

import {
  AdminAnalyticsDto,
  AdminAuditLogDto,
  AdminBlogPostDto,
  AdminCouponDto,
  AdminReviewDto,
  AdminSetupStatusDto,
  AdminUserSummaryDto,
  CategoryDto,
  OrderDto,
  ORDER_STATUSES,
  PaginatedResponse,
  ProductDetailDto,
  TotpSetupResponse,
} from '@sunbun/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  BookOpen,
  Database,
  FileSpreadsheet,
  Globe,
  Link2,
  Lock,
  MessageSquare,
  Package,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Users,
  Webhook,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { ApiClientError, apiRequest, downloadBinaryFile } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';

type AdminTab =
  | 'analytics'
  | 'products'
  | 'orders'
  | 'users'
  | 'coupons'
  | 'reviews'
  | 'blog'
  | 'audit'
  | 'integrations';

interface IntegrationsStatusDto {
  databaseEngine: 'postgresql' | 'mysql' | 'sqlite-local' | 'offline';
  redisStatus: 'up' | 'down' | 'memory-fallback';
  telegram: {
    botConfigured: boolean;
    adminChatConfigured: boolean;
    webhookSecretConfigured: boolean;
    chatIdMasked: string | null;
  };
  discord?: {
    configured: boolean;
    source: 'env' | 'admin' | 'none';
    maskedUrl: string | null;
  };
  customWebhook?: {
    configured: boolean;
    source: 'env' | 'admin' | 'none';
    maskedUrl: string | null;
    hmacEnabled: boolean;
  };
  autoOrdersExcel?: {
    available: boolean;
    updatedAt: string | null;
    orderCount: number;
    latestOrderNumber: string | null;
    fileName: string;
  };
}

const PRODUCT_IMAGE_PRESETS = [
  { label: 'SUNBUN Cloud Dew Debut (Frosted Podium)', url: '/images/sunbun-debut-hero.jpg' },
  { label: 'Cloud Dew Fluid SPF 50', url: '/images/products/cloud-dew-fluid.jpg' },
  { label: 'Petal Veil Mineral Tint SPF 30', url: '/images/products/petal-veil-tint.jpg' },
  { label: 'Sky Mist Invisible Gel SPF 50', url: '/images/products/sky-mist-gel.jpg' },
  { label: 'Aqua Splash Sport SPF 50+', url: '/images/products/aqua-splash-sport.jpg' },
  { label: 'Baby & Kids Sky Shield SPF 50', url: '/images/products/baby-sky-shield.jpg' },
  { label: 'Velvet Cloud Barrier Cream SPF 30', url: '/images/products/velvet-cloud-cream.jpg' },
  { label: 'Breeze Matte Pore-Blur Stick SPF 50', url: '/images/products/breeze-matte-stick.jpg' },
  { label: 'Morning Glow Lip Balm SPF 15', url: '/images/products/morning-glow-balm.jpg' },
  { label: 'Festive & Holiday Sale Collection', url: '/images/sunbun-holiday-sale-banner.jpg' },
];

export function AdminDashboardClient() {
  const { user, adminTwoFactorRequired, isLoading, login, completeMfaLogin, logout, refreshUser } =
    useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [setupEmailDraft, setSetupEmailDraft] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [prodSetupOpen, setProdSetupOpen] = useState(false);
  const [prodSetupEmail, setProdSetupEmail] = useState('');
  const [prodSetupKey, setProdSetupKey] = useState('');
  const [prodSetupPassword, setProdSetupPassword] = useState('');
  const [prodSetupConfirmPassword, setProdSetupConfirmPassword] = useState('');
  const [totpSetupData, setTotpSetupData] = useState<TotpSetupResponse | null>(null);
  const [totpEnableCode, setTotpEnableCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [loginEmailDraft, setLoginEmailDraft] = useState('');
  const [loginEmailDirty, setLoginEmailDirty] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaTotpCode, setMfaTotpCode] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, number>>({});
  const [syncingAll, setSyncingAll] = useState(false);
  const [downloadingScope, setDownloadingScope] = useState<string | null>(null);
  const [telegramWebhookUrl, setTelegramWebhookUrl] = useState('');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [customWebhookUrl, setCustomWebhookUrl] = useState('');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductDraft, setEditProductDraft] = useState({
    name: '',
    subtitle: '',
    description: '',
    spf: '50',
    paRating: 'PA_PLUS_4',
    formulation: 'HYBRID',
    imageUrl: '/images/products/cloud-dew-fluid.jpg',
    isFeatured: false,
    isBestseller: false,
  });
  const [newProductForm, setNewProductForm] = useState({
    categoryId: '',
    name: '',
    slug: '',
    subtitle: '',
    description: '',
    spf: '50',
    paRating: 'PA_PLUS_4',
    formulation: 'HYBRID',
    imageUrl: '/images/products/cloud-dew-fluid.jpg',
    isFeatured: true,
    isBestseller: false,
    keyIngredients: 'Niacinamide, Hyaluronic Acid',
    fullIngredients: 'Aqua, Niacinamide, Sodium Hyaluronate, Tocopherol',
    howToUse: 'Apply two finger-lengths daily 15 minutes before sun exposure.',
    sku: '',
    label: '50 ml Daily',
    sizeMl: '50',
    priceCents: '65000',
    stock: '100',
  });
  const [newCouponForm, setNewCouponForm] = useState({
    code: '',
    description: '',
    discountType: 'PERCENTAGE',
    discountValue: '15',
    minOrderCents: '2500',
    perUserLimit: '1',
    usageLimit: '200',
  });
  const [newBlogForm, setNewBlogForm] = useState({
    title: '',
    slug: '',
    excerpt: '',
    contentHtml: '<p>Share evidence-based SPF insights here.</p>',
    tags: 'SPF Basics, Sun Safety',
    isPublished: true,
  });

  const adminSetupQuery = useQuery<AdminSetupStatusDto>({
    queryKey: ['auth', 'admin-setup-status'],
    queryFn: () =>
      apiRequest<AdminSetupStatusDto>('/auth/admin-setup/status', { skipAuthRefresh: true }),
    staleTime: 10_000,
    retry: false,
  });

  const adminAuthorized = Boolean(
    user && user.role === 'ADMIN' && (!adminTwoFactorRequired || user.totpEnabled),
  );

  const analyticsQuery = useQuery<AdminAnalyticsDto>({
    queryKey: ['admin', 'analytics'],
    queryFn: () => apiRequest<AdminAnalyticsDto>('/admin/analytics'),
    enabled: adminAuthorized,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: adminAuthorized ? 8_000 : false,
  });

  const categoriesQuery = useQuery<CategoryDto[]>({
    queryKey: ['categories'],
    queryFn: () => apiRequest<CategoryDto[]>('/categories'),
    enabled: adminAuthorized && tab === 'products',
  });

  const productsQuery = useQuery<PaginatedResponse<ProductDetailDto>>({
    queryKey: ['admin', 'products'],
    queryFn: () => apiRequest<PaginatedResponse<ProductDetailDto>>('/admin/products?limit=50'),
    enabled: adminAuthorized && tab === 'products',
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const ordersQuery = useQuery<PaginatedResponse<OrderDto>>({
    queryKey: ['admin', 'orders'],
    queryFn: () => apiRequest<PaginatedResponse<OrderDto>>('/admin/orders?limit=50'),
    enabled: adminAuthorized && (tab === 'orders' || tab === 'analytics'),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: adminAuthorized && (tab === 'orders' || tab === 'analytics') ? 8_000 : false,
  });

  const usersQuery = useQuery<PaginatedResponse<AdminUserSummaryDto>>({
    queryKey: ['admin', 'users'],
    queryFn: () => apiRequest<PaginatedResponse<AdminUserSummaryDto>>('/admin/users?limit=50'),
    enabled: adminAuthorized && tab === 'users',
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const couponsQuery = useQuery<AdminCouponDto[]>({
    queryKey: ['admin', 'coupons'],
    queryFn: () => apiRequest<AdminCouponDto[]>('/admin/coupons'),
    enabled: adminAuthorized && tab === 'coupons',
  });

  const reviewsQuery = useQuery<PaginatedResponse<AdminReviewDto>>({
    queryKey: ['admin', 'reviews'],
    queryFn: () => apiRequest<PaginatedResponse<AdminReviewDto>>('/admin/reviews?limit=50'),
    enabled: adminAuthorized && tab === 'reviews',
  });

  const blogQuery = useQuery<PaginatedResponse<AdminBlogPostDto>>({
    queryKey: ['admin', 'blog'],
    queryFn: () => apiRequest<PaginatedResponse<AdminBlogPostDto>>('/admin/blog?limit=50'),
    enabled: adminAuthorized && tab === 'blog',
  });

  const auditQuery = useQuery<PaginatedResponse<AdminAuditLogDto>>({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => apiRequest<PaginatedResponse<AdminAuditLogDto>>('/admin/audit-logs?limit=50'),
    enabled: adminAuthorized && tab === 'audit',
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const integrationsQuery = useQuery<IntegrationsStatusDto>({
    queryKey: ['admin', 'integrations', 'status'],
    queryFn: () => apiRequest<IntegrationsStatusDto>('/admin/integrations/status'),
    enabled: adminAuthorized,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: adminAuthorized ? 8_000 : false,
  });

  const handleSyncAllLive = async () => {
    setSyncingAll(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      await queryClient.refetchQueries({ queryKey: ['admin'] });
      notify({ variant: 'success', title: 'All live orders, products & Excel counts synced!' });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleError = (err: unknown) => {
    notify({
      variant: 'error',
      title: 'Admin action failed',
      description: err instanceof ApiClientError ? err.message : 'Please check input and retry.',
    });
  };

  const handleDownloadExcel = async (
    scope: 'all' | 'orders' | 'customers' | 'products' | 'inquiries' | 'newsletter' | 'audit',
  ) => {
    setDownloadingScope(scope);
    try {
      const dateStamp = new Date().toISOString().slice(0, 10);
      await downloadBinaryFile(
        `/admin/export/excel?scope=${scope}`,
        `sunbun-admin-${scope}-${dateStamp}.xlsx`,
      );
      notify({ variant: 'success', title: `Excel (.xlsx) downloaded (${scope})` });
    } catch (err) {
      handleError(err);
    } finally {
      setDownloadingScope(null);
    }
  };

  const testTelegramMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ sent: boolean; message: string }>('/admin/integrations/telegram/test', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      notify({
        variant: res.sent ? 'success' : 'info',
        title: res.sent ? 'Telegram alert sent' : 'Telegram keys required',
        description: res.message,
      });
    },
    onError: handleError,
  });

  const registerWebhookMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest<{ registered: boolean; webhookUrl: string }>(
        '/admin/integrations/telegram/webhook',
        {
          method: 'POST',
          body: { publicBaseUrl: telegramWebhookUrl.trim() || undefined },
        },
      );
    },
    onSuccess: (res) => {
      notify({
        variant: res.registered ? 'success' : 'info',
        title: res.registered ? 'Telegram webhook registered' : 'Webhook registration skipped',
        description: res.webhookUrl,
      });
    },
    onError: handleError,
  });

  const inventoryMutation = useMutation({
    mutationFn: ({
      variantId,
      stock,
      priceCents,
    }: {
      variantId: string;
      stock: number;
      priceCents?: number;
    }) =>
      apiRequest(`/admin/variants/${variantId}/inventory`, {
        method: 'PATCH',
        body: { stock, ...(priceCents !== undefined ? { priceCents } : {}) },
      }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Stock & price synced to Storefront' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    },
    onError: handleError,
  });

  const createProductMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      const catId = newProductForm.categoryId || categoriesQuery.data?.[0]?.id;
      return apiRequest('/admin/products', {
        method: 'POST',
        body: {
          categoryId: catId,
          name: newProductForm.name,
          slug: newProductForm.slug,
          subtitle: newProductForm.subtitle || null,
          description: newProductForm.description,
          spf: Number(newProductForm.spf),
          paRating: newProductForm.paRating,
          skinTypes: ['ALL'],
          formulation: newProductForm.formulation,
          isWaterResistant: false,
          isFeatured: newProductForm.isFeatured,
          isBestseller: newProductForm.isBestseller,
          imageUrls: [newProductForm.imageUrl || '/images/products/cloud-dew-fluid.jpg'],
          keyIngredients: newProductForm.keyIngredients
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          fullIngredients: newProductForm.fullIngredients,
          howToUse: newProductForm.howToUse,
          variants: [
            {
              sku: newProductForm.sku,
              label: newProductForm.label,
              sizeMl: Number(newProductForm.sizeMl),
              priceCents: Number(newProductForm.priceCents),
              stock: Number(newProductForm.stock),
              isDefault: true,
            },
          ],
        },
      });
    },
    onSuccess: async () => {
      notify({
        variant: 'success',
        title: 'Product created & live on Public Storefront',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
      ]);
    },
    onError: handleError,
  });

  const orderStatusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: string }) =>
      apiRequest(`/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Order status updated' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    },
    onError: handleError,
  });

  const userMutation = useMutation({
    mutationFn: ({
      userId,
      body,
    }: {
      userId: string;
      body: { role?: string; unlockAccount?: boolean };
    }) => apiRequest(`/admin/users/${userId}`, { method: 'PATCH', body }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'User updated' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: handleError,
  });

  const createCouponMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest('/admin/coupons', {
        method: 'POST',
        body: {
          code: newCouponForm.code,
          description: newCouponForm.description || null,
          discountType: newCouponForm.discountType,
          discountValue: Number(newCouponForm.discountValue),
          minOrderCents: Number(newCouponForm.minOrderCents),
          perUserLimit: Number(newCouponForm.perUserLimit),
          usageLimit: Number(newCouponForm.usageLimit) || null,
          isActive: true,
        },
      });
    },
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Coupon created' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
    onError: handleError,
  });

  const toggleCouponMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/coupons/${id}`, { method: 'PATCH', body: { isActive } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
    onError: handleError,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, isApproved }: { id: string; isApproved: boolean }) =>
      apiRequest(`/admin/reviews/${id}`, { method: 'PATCH', body: { isApproved } }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Review moderation saved' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
    },
    onError: handleError,
  });

  const createBlogMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest('/admin/blog', {
        method: 'POST',
        body: {
          title: newBlogForm.title,
          slug: newBlogForm.slug,
          excerpt: newBlogForm.excerpt,
          contentHtml: newBlogForm.contentHtml,
          tags: newBlogForm.tags
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          isPublished: newBlogForm.isPublished,
        },
      });
    },
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Blog article created' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'blog'] });
    },
    onError: handleError,
  });

  const updateProductMutation = useMutation({
    mutationFn: ({
      productId,
      body,
    }: {
      productId: string;
      body: Record<string, unknown>;
    }) => apiRequest(`/admin/products/${productId}`, { method: 'PATCH', body }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Product updated & synced to Public Storefront' });
      setEditingProductId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
      ]);
    },
    onError: handleError,
  });

  const deleteProductMutation = useMutation({
    mutationFn: (productId: string) =>
      apiRequest(`/admin/products/${productId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Product removed from Admin & Public Storefront' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
      ]);
    },
    onError: handleError,
  });

  const saveWebhooksMutation = useMutation({
    mutationFn: (body: { discordWebhookUrl?: string | null; customWebhookUrl?: string | null }) =>
      apiRequest('/admin/integrations/webhooks', { method: 'POST', body }),
    onSuccess: async () => {
      notify({ variant: 'success', title: 'Webhook endpoints saved securely' });
      setDiscordWebhookUrl('');
      setCustomWebhookUrl('');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'integrations', 'status'] });
    },
    onError: handleError,
  });

  const testDiscordMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ sent: boolean; message: string }>('/admin/integrations/discord/test', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      notify({
        variant: res.sent ? 'success' : 'info',
        title: res.sent ? 'Test Discord alert sent!' : 'Discord webhook not configured yet',
        description: res.message,
      });
    },
    onError: handleError,
  });

  const testCustomWebhookMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ sent: boolean; message: string }>('/admin/integrations/custom/test', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      notify({
        variant: res.sent ? 'success' : 'info',
        title: res.sent ? 'Test webhook payload sent!' : 'Custom webhook not configured yet',
        description: res.message,
      });
    },
    onError: handleError,
  });

  const downloadAutoOrdersExcel = async () => {
    setDownloadingScope('latest-orders');
    try {
      await downloadBinaryFile(
        '/admin/export/orders/latest.xlsx',
        'sunbun-orders-bookings-latest.xlsx',
      );
      notify({
        variant: 'success',
        title: 'Bookings Excel Downloaded',
        description: 'Live auto-generated workbook saved to your computer.',
      });
    } catch (err) {
      handleError(err);
    } finally {
      setDownloadingScope(null);
    }
  };

  const availableSetupEmails =
    adminSetupQuery.data?.ownerEmails && adminSetupQuery.data.ownerEmails.length > 0
      ? adminSetupQuery.data.ownerEmails
      : adminSetupQuery.data?.ownerEmail
        ? [adminSetupQuery.data.ownerEmail]
        : [];
  const activeSetupEmail =
    setupEmailDraft && availableSetupEmails.includes(setupEmailDraft)
      ? setupEmailDraft
      : (availableSetupEmails[0] ?? adminSetupQuery.data?.ownerEmail ?? '');

  const handleFirstAdminSetup = async (e: FormEvent) => {
    e.preventDefault();
    const ownerEmail = activeSetupEmail;
    if (!ownerEmail) return;
    if (setupPassword !== setupConfirmPassword) {
      notify({
        variant: 'error',
        title: 'Passwords do not match',
        description: 'Enter the same password in both fields.',
      });
      return;
    }
    setSetupSubmitting(true);
    try {
      await apiRequest('/auth/admin-setup', {
        method: 'POST',
        body: { email: ownerEmail, password: setupPassword },
      });
      setSetupPassword('');
      setSetupConfirmPassword('');
      setSetupEmailDraft('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['auth', 'admin-setup-status'] }),
        refreshUser(),
      ]);
      notify({
        variant: 'success',
        title: 'Admin password saved!',
        description: `Signed in as ${ownerEmail}. You can now add/remove products anytime.`,
      });
    } catch (err) {
      handleError(err);
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleProdAdminSetup = async (e: FormEvent) => {
    e.preventDefault();
    const targetEmail = prodSetupEmail.trim().toLowerCase();
    if (!targetEmail || !prodSetupKey.trim()) return;
    if (prodSetupPassword !== prodSetupConfirmPassword) {
      notify({
        variant: 'error',
        title: 'Passwords do not match',
        description: 'Enter the same password in both fields.',
      });
      return;
    }
    setSetupSubmitting(true);
    try {
      await apiRequest('/auth/admin-setup', {
        method: 'POST',
        body: {
          email: targetEmail,
          password: prodSetupPassword,
          setupKey: prodSetupKey.trim(),
        },
      });
      setProdSetupPassword('');
      setProdSetupConfirmPassword('');
      setProdSetupKey('');
      setProdSetupOpen(false);
      await refreshUser();
      notify({
        variant: 'success',
        title: 'Admin account activated!',
        description: `Signed in cleanly as ${targetEmail}.`,
      });
    } catch (err) {
      handleError(err);
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleStartInlineTotpSetup = async () => {
    setTotpBusy(true);
    try {
      const data = await apiRequest<TotpSetupResponse>('/auth/2fa/setup', { method: 'POST' });
      setTotpSetupData(data);
    } catch (err) {
      handleError(err);
    } finally {
      setTotpBusy(false);
    }
  };

  const handleConfirmInlineTotp = async (e: FormEvent) => {
    e.preventDefault();
    setTotpBusy(true);
    try {
      await apiRequest('/auth/2fa/enable', {
        method: 'POST',
        body: { totpCode: totpEnableCode.trim() },
      });
      setTotpSetupData(null);
      setTotpEnableCode('');
      await refreshUser();
      notify({
        variant: 'success',
        title: '2FA Activated!',
        description: 'Sunbun Admin Console unlocked.',
      });
    } catch (err) {
      handleError(err);
    } finally {
      setTotpBusy(false);
    }
  };

  const resolvedLoginEmail = loginEmailDirty
    ? loginEmailDraft
    : (adminSetupQuery.data?.ownerEmail ?? '');

  const handleInlineAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginSubmitting(true);
    try {
      if (mfaChallengeToken) {
        await completeMfaLogin({ mfaToken: mfaChallengeToken, totpCode: mfaTotpCode.trim() });
        setMfaChallengeToken(null);
        setMfaTotpCode('');
        notify({ variant: 'success', title: 'Signed into Admin Panel' });
        return;
      }
      const res = await login({ email: resolvedLoginEmail.trim(), password: loginPassword });
      if (res.requiresTwoFactor) {
        setMfaChallengeToken(res.mfaToken);
        notify({ variant: 'info', title: 'Enter your 6-digit authenticator code' });
        return;
      }
      setLoginPassword('');
      notify({ variant: 'success', title: `Welcome, ${res.user.fullName}` });
    } catch (err) {
      handleError(err);
    } finally {
      setLoginSubmitting(false);
    }
  };

  if (isLoading || adminSetupQuery.isLoading) {
    return <div className="py-20 text-center text-sm">Loading Sunbun Admin Panel...</div>;
  }

  if (adminSetupQuery.data?.setupRequired && activeSetupEmail) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <GlassCard className="p-7">
          <Badge tone="pink">First-Time Owner Setup</Badge>
          <h1 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
            Set Your Admin Password
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            First launch detected. Set the password for{' '}
            <strong className="text-[var(--text-primary)]">{activeSetupEmail}</strong> to unlock your
            Sunbun Admin Panel.
          </p>
          <form onSubmit={(e) => void handleFirstAdminSetup(e)} className="mt-5 space-y-4">
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">Admin Email</label>
              {availableSetupEmails.length > 1 ? (
                <select
                  value={activeSetupEmail}
                  onChange={(e) => setSetupEmailDraft(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm font-semibold text-[#1E293B]"
                >
                  {availableSetupEmails.map((email) => (
                    <option key={email} value={email}>
                      {email}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="email"
                  value={activeSetupEmail}
                  readOnly
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/60 px-4 py-2.5 text-sm font-semibold text-[#334155]"
                />
              )}
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">
                New Admin Password
              </label>
              <input
                type="password"
                required
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                placeholder="Min 10 chars (Aa1! e.g. SunbunNisha!2026)"
                className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)]">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={setupConfirmPassword}
                onChange={(e) => setSetupConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
              />
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Use at least 10 characters with uppercase, lowercase, number, and symbol.
            </p>
            <GradientButton type="submit" size="lg" className="w-full" isLoading={setupSubmitting}>
              Save Password &amp; Open Admin Panel
            </GradientButton>
          </form>
        </GlassCard>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <GlassCard className="p-7">
          <Badge tone="blue">Sunbun Admin Panel</Badge>
          <h1 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
            Operations Sign-In Required
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Sign in with your administrator email and password to manage Sunbun products, orders, and Excel reports.
          </p>
          <form onSubmit={(e) => void handleInlineAdminLogin(e)} className="mt-5 space-y-4">
            {!mfaChallengeToken ? (
              <>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={resolvedLoginEmail}
                    onChange={(e) => {
                      setLoginEmailDirty(true);
                      setLoginEmailDraft(e.target.value);
                    }}
                    placeholder="manojkotwal37@gmail.com"
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your admin password"
                    className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-sm text-[#1E293B]"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  6-Digit 2FA Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={mfaTotpCode}
                  onChange={(e) => setMfaTotpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-4 py-2.5 text-center text-lg tracking-widest text-[#1E293B]"
                />
              </div>
            )}
            <GradientButton type="submit" size="lg" className="w-full" isLoading={loginSubmitting}>
              {mfaChallengeToken ? 'Verify 2FA & Sign In' : 'Sign In to Admin Panel'}
            </GradientButton>
          </form>

          <div className="mt-5 border-t border-[var(--border-pastel)] pt-4">
            <button
              type="button"
              onClick={() => setProdSetupOpen((prev) => !prev)}
              className="w-full cursor-pointer text-center text-xs font-semibold text-[#2B82C9] hover:underline"
            >
              {prodSetupOpen
                ? 'Hide First-Time Owner Activation'
                : 'First time on live site? Activate Admin Password with Setup Key'}
            </button>

            {prodSetupOpen ? (
              <form onSubmit={(e) => void handleProdAdminSetup(e)} className="mt-4 space-y-3">
                <input
                  type="email"
                  required
                  value={prodSetupEmail}
                  onChange={(e) => setProdSetupEmail(e.target.value)}
                  placeholder="Configured Admin Email"
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  type="password"
                  required
                  value={prodSetupKey}
                  onChange={(e) => setProdSetupKey(e.target.value)}
                  placeholder="One-Time Setup Key (OWNER_ADMIN_SETUP_KEY)"
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  type="password"
                  required
                  value={prodSetupPassword}
                  onChange={(e) => setProdSetupPassword(e.target.value)}
                  placeholder="New Password (min 10 chars, Aa1!)"
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <input
                  type="password"
                  required
                  value={prodSetupConfirmPassword}
                  onChange={(e) => setProdSetupConfirmPassword(e.target.value)}
                  placeholder="Confirm New Password"
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3.5 py-2 text-xs text-[#1E293B]"
                />
                <GradientButton type="submit" size="md" className="w-full" isLoading={setupSubmitting}>
                  Set Password &amp; Enter Admin Dashboard
                </GradientButton>
              </form>
            ) : null}
          </div>
        </GlassCard>
      </div>
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <GlassCard className="p-7 text-center">
          <Badge tone="pink">403 — Access Denied</Badge>
          <h1 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
            403 — Access Denied
          </h1>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Signed in as <strong>{user.email}</strong> (Customer role). Administrator privileges are required to view this console.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <GradientButton size="md" onClick={() => void logout()}>
              Sign Out &amp; Use Admin Account
            </GradientButton>
            <a
              href="http://localhost:3100/account"
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
                  e.preventDefault();
                  window.open(
                    `${window.location.protocol}//${window.location.hostname}:3100/account`,
                    '_blank',
                    'noopener,noreferrer',
                  );
                }
              }}
              className="rounded-full border border-[var(--border-pastel)] bg-white/80 px-4 py-2 text-xs font-semibold text-[#2B82C9] hover:bg-white"
            >
              Open Customer Account in Public Store (:3100)
            </a>
            <Link
              href="/"
              className="rounded-full border border-[var(--border-pastel)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              Return Home
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

  if (adminTwoFactorRequired && !user.totpEnabled) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <GlassCard className="p-7">
          <div className="flex items-center gap-2">
            <Badge tone="pink">Mandatory Security Step</Badge>
            <ShieldCheck className="h-4 w-4 text-[#D15680]" />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-[var(--text-primary)]">
            Activate 2FA to Unlock Admin Dashboard
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            Signed in as <strong>{user.email}</strong>. Pair your authenticator app once below to
            open full product, inventory, and order management without leaving the Admin Console.
          </p>

          {!totpSetupData ? (
            <div className="mt-6 space-y-3">
              <GradientButton
                size="lg"
                className="w-full"
                isLoading={totpBusy}
                onClick={() => void handleStartInlineTotpSetup()}
              >
                <Lock className="h-4 w-4" /> Generate 2FA Authenticator QR Code
              </GradientButton>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConfirmInlineTotp(e)} className="mt-5 space-y-4">
              <div className="flex justify-center rounded-2xl border border-[var(--border-pastel)] bg-white p-4">
                <Image
                  src={totpSetupData.qrCodeDataUrl}
                  alt="Scan 2FA QR Code in Google Authenticator or Authy"
                  width={176}
                  height={176}
                  unoptimized
                  className="h-44 w-44"
                />
              </div>
              <div className="rounded-2xl bg-white/75 p-3 text-[11px] text-[#334155]">
                <p className="font-semibold">Manual Authenticator Key:</p>
                <code className="mt-1 block break-all font-mono text-xs text-[#9D174D]">
                  {totpSetupData.manualEntryKey}
                </code>
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Enter 6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpEnableCode}
                  onChange={(e) => setTotpEnableCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1 w-full rounded-2xl border border-[var(--border-pastel)] bg-white/90 px-4 py-2.5 text-center text-lg tracking-widest text-[#1E293B]"
                />
              </div>
              <GradientButton type="submit" size="lg" className="w-full" isLoading={totpBusy}>
                Verify Code &amp; Open Admin Console
              </GradientButton>
            </form>
          )}
        </GlassCard>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'products', label: 'Products & Stock', icon: ShoppingBag },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'blog', label: 'Blog', icon: BookOpen },
    { id: 'audit', label: 'Audit Logs', icon: Activity },
    { id: 'integrations', label: 'Connectivity & DB', icon: Database },
  ];

  const publicOrigin =
    typeof window !== 'undefined'
      ? window.location.port === '3200'
        ? `${window.location.protocol}//${window.location.hostname}:3100`
        : window.location.origin
      : 'http://localhost:3100';
  const adminOrigin =
    typeof window !== 'undefined'
      ? window.location.port === '3200'
        ? window.location.origin
        : `${window.location.origin}/studio-nisha-ops`
      : 'http://localhost:3200';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="pink">
            {adminTwoFactorRequired ? 'Protected Admin + Mandatory 2FA' : 'Dedicated Sunbun Admin Panel'}
          </Badge>
          <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Sunbun Operations Console
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Signed in as {user.email} · Synced live every 8s with all customer accounts &amp; Public Storefront.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <GradientButton
            size="sm"
            variant="secondary"
            isLoading={syncingAll}
            onClick={() => void handleSyncAllLive()}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync All Live Data
          </GradientButton>
          <a
            href={`${publicOrigin}/shop?preview=store`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-pastel)] bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#2B82C9] hover:bg-white"
          >
            <Globe className="h-3.5 w-3.5" /> Open Public Storefront &rarr;
          </a>
        </div>
      </div>

      <GlassCard className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#72C2F1]/40 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[#2B82C9]" />
            Public Server:{' '}
            <code className="break-all rounded bg-[#E0F2FE] px-1.5 py-0.5 text-[#0369A1]">
              {publicOrigin}
            </code>
          </span>
          <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#F472B6]" />
            Dedicated Admin Server:{' '}
            <code className="break-all rounded bg-[#FCE7F3] px-1.5 py-0.5 text-[#BE185D]">
              {adminOrigin}
            </code>
          </span>
        </div>
        <span className="text-[11px] text-[var(--text-muted)]">
          Shared live DB &amp; API · Public (:3100) and Admin (:3200) use separate login sessions automatically!
        </span>
      </GlassCard>

      <GlassCard className="mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <FileSpreadsheet className="h-4 w-4 text-[#2B82C9]" />
          <span>Excel Reports (.xlsx) &amp; Auto Bookings Ledger:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <GradientButton
            size="sm"
            isLoading={downloadingScope === 'latest-orders'}
            onClick={() => void downloadAutoOrdersExcel()}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Auto Bookings (.xlsx)
          </GradientButton>
          {(
            [
              ['all', 'All Sheets (.xlsx)'],
              ['orders', 'Orders (.xlsx)'],
              ['customers', 'Customers (.xlsx)'],
              ['products', 'Inventory (.xlsx)'],
              ['inquiries', 'Inquiries (.xlsx)'],
              ['audit', 'Audit Logs (.xlsx)'],
            ] as const
          ).map(([scopeKey, label]) => (
            <GradientButton
              key={scopeKey}
              size="sm"
              variant={scopeKey === 'all' ? 'primary' : 'secondary'}
              isLoading={downloadingScope === scopeKey}
              onClick={() => handleDownloadExcel(scopeKey)}
            >
              {label}
            </GradientButton>
          ))}
        </div>
      </GlassCard>

      <div className="mt-6 flex flex-nowrap gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-[#3B9AE1] bg-gradient-to-r from-[#FFD1DC] to-[#BAE6FD] text-[#1E293B]'
                  : 'border-[var(--border-pastel)] bg-white/70 text-[#334155]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-8">
        {tab === 'analytics' && analyticsQuery.data ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <GlassCard className="p-5">
                <p className="text-xs text-[var(--text-muted)]">Total Revenue</p>
                <p className="mt-1 text-2xl font-bold">
                  {formatPrice(analyticsQuery.data.totalRevenueCents)}
                </p>
              </GlassCard>
              <GlassCard className="p-5">
                <p className="text-xs text-[var(--text-muted)]">30-Day Revenue</p>
                <p className="mt-1 text-2xl font-bold">
                  {formatPrice(analyticsQuery.data.revenueLast30DaysCents)}
                </p>
              </GlassCard>
              <GlassCard className="p-5">
                <p className="text-xs text-[var(--text-muted)]">Total Orders</p>
                <p className="mt-1 text-2xl font-bold">{analyticsQuery.data.totalOrders}</p>
              </GlassCard>
              <GlassCard className="p-5">
                <p className="text-xs text-[var(--text-muted)]">Customers / Products</p>
                <p className="mt-1 text-2xl font-bold">
                  {analyticsQuery.data.totalCustomers} / {analyticsQuery.data.activeProducts}
                </p>
              </GlassCard>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <GlassCard className="p-6">
                <h2 className="text-base font-bold">Top Sunbun Products</h2>
                <div className="mt-3 space-y-2 text-xs">
                  {analyticsQuery.data.topProducts.map((p) => (
                    <div key={p.productId} className="flex justify-between">
                      <span>
                        {p.productName} ({p.unitsSold} sold)
                      </span>
                      <span className="font-bold">{formatPrice(p.revenueCents)}</span>
                    </div>
                  ))}
                  {analyticsQuery.data.topProducts.length === 0 ? (
                    <p className="text-[var(--text-muted)]">No paid orders recorded yet.</p>
                  ) : null}
                </div>
              </GlassCard>

              <GlassCard className="p-6">
                <h2 className="text-base font-bold">Low Stock Alerts (&le; 15)</h2>
                <div className="mt-3 space-y-2 text-xs">
                  {analyticsQuery.data.lowStockVariants.map((v) => (
                    <div key={v.id} className="flex justify-between">
                      <span>
                        {v.productName} ({v.label}) — {v.sku}
                      </span>
                      <Badge tone="pink">{v.stock} left</Badge>
                    </div>
                  ))}
                  {analyticsQuery.data.lowStockVariants.length === 0 ? (
                    <p className="text-[var(--text-muted)]">All SKUs well stocked.</p>
                  ) : null}
                </div>
              </GlassCard>
            </div>

            <GlassCard className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Recent Customer Orders &amp; Bookings ({ordersQuery.data?.pagination.total ?? ordersQuery.data?.items.length ?? analyticsQuery.data.totalOrders})
                </h2>
                <div className="flex items-center gap-2">
                  <GradientButton
                    size="sm"
                    variant="secondary"
                    onClick={() => setTab('orders')}
                  >
                    Manage All Orders &rarr;
                  </GradientButton>
                </div>
              </div>
              <div className="mt-4 space-y-2.5 text-xs">
                {ordersQuery.data?.items.slice(0, 6).map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-pastel)] bg-white/75 px-4 py-2.5"
                  >
                    <div>
                      <span className="font-bold text-[var(--text-primary)]">{o.orderNumber}</span>
                      {' · '}
                      <span className="font-semibold text-[#D15680]">
                        {formatPrice(o.totalCents, o.currency)}
                      </span>
                      {' · '}
                      <span className="text-[var(--text-muted)]">
                        {(o.shippingAddress?.recipientName as string | undefined) || 'Customer'} (
                        {new Date(o.createdAt).toLocaleString()})
                      </span>
                    </div>
                    <Badge tone={o.status === 'PENDING' ? 'pink' : 'blue'}>{o.status}</Badge>
                  </div>
                ))}
                {!ordersQuery.data?.items.length ? (
                  <p className="text-[var(--text-muted)]">
                    No customer orders placed yet — bookings appear here automatically as customers check out.
                  </p>
                ) : null}
              </div>
            </GlassCard>
          </div>
        ) : null}

        {tab === 'products' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {productsQuery.data?.items.map((p) => {
                const isEditing = editingProductId === p.id;
                return (
                  <GlassCard key={p.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <Image
                          src={p.imageUrls[0] || '/images/products/cloud-dew-fluid.jpg'}
                          alt={p.name}
                          width={48}
                          height={48}
                          className="h-12 w-12 rounded-2xl border border-[var(--border-pastel)] object-cover"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-bold">{p.name}</p>
                            {p.isFeatured ? <Badge tone="pink">Featured</Badge> : null}
                            {p.isBestseller ? <Badge tone="blue">Bestseller</Badge> : null}
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            SPF {p.spf} · {p.formulation} · /{p.slug} · {p.category.name}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <GradientButton
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (isEditing) {
                              setEditingProductId(null);
                            } else {
                              setEditingProductId(p.id);
                              setEditProductDraft({
                                name: p.name,
                                subtitle: p.subtitle ?? '',
                                description: p.description,
                                spf: String(p.spf),
                                paRating: p.paRating,
                                formulation: p.formulation,
                                imageUrl: p.imageUrls[0] ?? '/images/products/cloud-dew-fluid.jpg',
                                isFeatured: p.isFeatured,
                                isBestseller: p.isBestseller,
                              });
                            }
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" /> {isEditing ? 'Close' : 'Edit'}
                        </GradientButton>
                        <GradientButton
                          size="sm"
                          variant="secondary"
                          isLoading={deleteProductMutation.isPending}
                          onClick={() => deleteProductMutation.mutate(p.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </GradientButton>
                      </div>
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          updateProductMutation.mutate({
                            productId: p.id,
                            body: {
                              name: editProductDraft.name,
                              subtitle: editProductDraft.subtitle || null,
                              description: editProductDraft.description,
                              spf: Number(editProductDraft.spf),
                              paRating: editProductDraft.paRating,
                              formulation: editProductDraft.formulation,
                              imageUrls: [editProductDraft.imageUrl],
                              isFeatured: editProductDraft.isFeatured,
                              isBestseller: editProductDraft.isBestseller,
                            },
                          });
                        }}
                        className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-pastel)] bg-white/75 p-4 text-xs sm:grid-cols-2"
                      >
                        <input
                          value={editProductDraft.name}
                          onChange={(e) =>
                            setEditProductDraft((d) => ({ ...d, name: e.target.value }))
                          }
                          placeholder="Product Name"
                          className="rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                        />
                        <input
                          value={editProductDraft.subtitle}
                          onChange={(e) =>
                            setEditProductDraft((d) => ({ ...d, subtitle: e.target.value }))
                          }
                          placeholder="Subtitle"
                          className="rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                        />
                        <select
                          value={editProductDraft.spf}
                          onChange={(e) =>
                            setEditProductDraft((d) => ({ ...d, spf: e.target.value }))
                          }
                          className="rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                        >
                          <option value="15">SPF 15</option>
                          <option value="30">SPF 30</option>
                          <option value="50">SPF 50+</option>
                        </select>
                        <select
                          value={editProductDraft.formulation}
                          onChange={(e) =>
                            setEditProductDraft((d) => ({ ...d, formulation: e.target.value }))
                          }
                          className="rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                        >
                          <option value="HYBRID">Hybrid Filter</option>
                          <option value="MINERAL">100% Mineral</option>
                          <option value="CHEMICAL">Invisible Chemical</option>
                        </select>
                        <div className="sm:col-span-2 space-y-2">
                          <select
                            value={
                              PRODUCT_IMAGE_PRESETS.some(
                                (preset) => preset.url === editProductDraft.imageUrl,
                              )
                                ? editProductDraft.imageUrl
                                : '__custom__'
                            }
                            onChange={(e) => {
                              if (e.target.value !== '__custom__') {
                                setEditProductDraft((d) => ({ ...d, imageUrl: e.target.value }));
                              }
                            }}
                            className="w-full rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                          >
                            {PRODUCT_IMAGE_PRESETS.map((preset) => (
                              <option key={preset.url} value={preset.url}>
                                Studio Photo: {preset.label}
                              </option>
                            ))}
                            <option value="__custom__">Custom Image URL (/images/... or https://...)</option>
                          </select>
                          <div className="flex items-center gap-2">
                            <Image
                              src={editProductDraft.imageUrl || '/images/products/cloud-dew-fluid.jpg'}
                              alt="Product preview"
                              width={36}
                              height={36}
                              unoptimized
                              className="h-9 w-9 shrink-0 rounded-xl border border-[var(--border-pastel)] object-cover"
                            />
                            <input
                              value={editProductDraft.imageUrl}
                              onChange={(e) =>
                                setEditProductDraft((d) => ({ ...d, imageUrl: e.target.value }))
                              }
                              placeholder="Or paste custom image URL (/images/... or https://...)"
                              className="flex-1 rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                            />
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={editProductDraft.description}
                          onChange={(e) =>
                            setEditProductDraft((d) => ({ ...d, description: e.target.value }))
                          }
                          className="sm:col-span-2 rounded-xl border border-[var(--border-pastel)] bg-white px-3 py-2 text-[#1E293B]"
                        />
                        <div className="flex flex-wrap items-center gap-4 text-[#1E293B]">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={editProductDraft.isFeatured}
                              onChange={(e) =>
                                setEditProductDraft((d) => ({
                                  ...d,
                                  isFeatured: e.target.checked,
                                }))
                              }
                            />
                            Featured
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={editProductDraft.isBestseller}
                              onChange={(e) =>
                                setEditProductDraft((d) => ({
                                  ...d,
                                  isBestseller: e.target.checked,
                                }))
                              }
                            />
                            Bestseller
                          </label>
                        </div>
                        <div className="flex justify-end">
                          <GradientButton
                            type="submit"
                            size="sm"
                            isLoading={updateProductMutation.isPending}
                          >
                            Save Product Changes
                          </GradientButton>
                        </div>
                      </form>
                    ) : null}

                    <div className="mt-3 space-y-2">
                      {p.variants.map((v) => (
                        <div
                          key={v.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/60 px-3 py-2 text-xs dark:bg-slate-800/60"
                        >
                          <span>
                            {v.label} ({v.sku}) — {formatPrice(v.priceCents)}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                              Stock:
                              <input
                                type="number"
                                value={stockDrafts[v.id] ?? v.stock}
                                onChange={(e) =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-16 rounded-xl border border-[var(--border-pastel)] bg-white px-2 py-1 text-xs text-[#1E293B]"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                              Paise:
                              <input
                                type="number"
                                value={priceDrafts[v.id] ?? v.priceCents}
                                onChange={(e) =>
                                  setPriceDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-20 rounded-xl border border-[var(--border-pastel)] bg-white px-2 py-1 text-xs text-[#1E293B]"
                              />
                            </label>
                            <GradientButton
                              size="sm"
                              onClick={() =>
                                inventoryMutation.mutate({
                                  variantId: v.id,
                                  stock: stockDrafts[v.id] ?? v.stock,
                                  priceCents: priceDrafts[v.id] ?? v.priceCents,
                                })
                              }
                            >
                              Save Stock &amp; ₹
                            </GradientButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  </GlassCard>
                );
              })}
            </div>

            <GlassCard className="h-fit p-6">
              <h2 className="text-base font-bold">Add New Product (Syncs Public Store)</h2>
              <form onSubmit={(e) => createProductMutation.mutate(e)} className="mt-4 space-y-3">
                <select
                  value={newProductForm.categoryId}
                  onChange={(e) =>
                    setNewProductForm((f) => ({ ...f, categoryId: e.target.value }))
                  }
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                >
                  {categoriesQuery.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Product Name"
                  value={newProductForm.name}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="slug-name"
                  value={newProductForm.slug}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, slug: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Subtitle (optional)"
                  value={newProductForm.subtitle}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, subtitle: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newProductForm.spf}
                    onChange={(e) => setNewProductForm((f) => ({ ...f, spf: e.target.value }))}
                    className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  >
                    <option value="15">SPF 15</option>
                    <option value="30">SPF 30</option>
                    <option value="50">SPF 50+</option>
                  </select>
                  <select
                    value={newProductForm.formulation}
                    onChange={(e) =>
                      setNewProductForm((f) => ({ ...f, formulation: e.target.value }))
                    }
                    className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  >
                    <option value="HYBRID">Hybrid Filter</option>
                    <option value="MINERAL">100% Mineral</option>
                    <option value="CHEMICAL">Invisible Chemical</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <select
                    value={
                      PRODUCT_IMAGE_PRESETS.some((preset) => preset.url === newProductForm.imageUrl)
                        ? newProductForm.imageUrl
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        setNewProductForm((f) => ({ ...f, imageUrl: e.target.value }));
                      }
                    }}
                    className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  >
                    {PRODUCT_IMAGE_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        Studio Image: {preset.label}
                      </option>
                    ))}
                    <option value="__custom__">Custom Image URL (/images/... or https://...)</option>
                  </select>
                  <input
                    placeholder="Custom Image URL (/images/... or https://...)"
                    value={newProductForm.imageUrl}
                    onChange={(e) => setNewProductForm((f) => ({ ...f, imageUrl: e.target.value }))}
                    className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  />
                </div>
                <textarea
                  placeholder="Description"
                  rows={3}
                  value={newProductForm.description}
                  onChange={(e) =>
                    setNewProductForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="SKU (SB-NEW-50)"
                    value={newProductForm.sku}
                    onChange={(e) => setNewProductForm((f) => ({ ...f, sku: e.target.value }))}
                    className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  />
                  <input
                    placeholder="Price paise (65000 = ₹650)"
                    value={newProductForm.priceCents}
                    onChange={(e) =>
                      setNewProductForm((f) => ({ ...f, priceCents: e.target.value }))
                    }
                    className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Initial Stock"
                    value={newProductForm.stock}
                    onChange={(e) => setNewProductForm((f) => ({ ...f, stock: e.target.value }))}
                    className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  />
                  <input
                    placeholder="Size ml (50)"
                    value={newProductForm.sizeMl}
                    onChange={(e) => setNewProductForm((f) => ({ ...f, sizeMl: e.target.value }))}
                    className="rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  />
                </div>
                <GradientButton type="submit" size="sm" isLoading={createProductMutation.isPending}>
                  Create &amp; Publish Sunscreen
                </GradientButton>
              </form>
            </GlassCard>
          </div>
        ) : null}

        {tab === 'orders' ? (
          <div className="space-y-4">
            <GlassCard className="flex flex-wrap items-center justify-between gap-4 border border-[#72C2F1]/40 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Live Bookings &amp; Auto-Generated Orders Excel
                  </h2>
                  <Badge tone={integrationsQuery.data?.autoOrdersExcel?.available ? 'blue' : 'pink'}>
                    {integrationsQuery.data?.autoOrdersExcel?.orderCount ?? ordersQuery.data?.items.length ?? 0} Orders
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Every customer order or booking automatically regenerates{' '}
                  <code>sunbun-orders-bookings-latest.xlsx</code> &amp; notifies connected Discord / Telegram / webhooks.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <GradientButton
                  size="sm"
                  variant="secondary"
                  onClick={() => void ordersQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh Orders
                </GradientButton>
                <GradientButton
                  size="sm"
                  isLoading={downloadingScope === 'latest-orders'}
                  onClick={() => void downloadAutoOrdersExcel()}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Download Live Orders (.xlsx)
                </GradientButton>
              </div>
            </GlassCard>

            {ordersQuery.data?.items.length ? (
              ordersQuery.data.items.map((o) => {
                const recipient = o.shippingAddress?.recipientName;
                const city = o.shippingAddress?.city;
                const country = o.shippingAddress?.countryCode;
                return (
                  <GlassCard key={o.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <p className="text-sm font-bold">
                        {o.orderNumber} · {formatPrice(o.totalCents, o.currency)}
                        {recipient ? ` — ${recipient}` : ''}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {new Date(o.createdAt).toLocaleString()} · Payment: {o.paymentStatus ?? 'N/A'}
                        {city ? ` · ${city}, ${country ?? ''}` : ''}
                        {o.items.length ? ` · ${o.items.length} item(s)` : ''}
                      </p>
                      {o.notes ? (
                        <p className="mt-1 text-xs italic text-[var(--text-muted)]">
                          Note: {o.notes}
                        </p>
                      ) : null}
                    </div>
                    <select
                      value={o.status}
                      onChange={(e) =>
                        orderStatusMutation.mutate({ orderId: o.id, status: e.target.value })
                      }
                      className="rounded-full border border-[var(--border-pastel)] bg-white px-4 py-1.5 text-xs font-semibold text-[#1E293B]"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </GlassCard>
                );
              })
            ) : (
              <EmptyState
                title="No Customer Orders Yet"
                description="Bookings submitted from the Public Storefront (port 3100) appear here automatically every 15 seconds."
              />
            )}
          </div>
        ) : null}

        {tab === 'users' ? (
          <div className="space-y-3">
            {usersQuery.data?.items.map((u) => (
              <GlassCard key={u.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-sm font-bold">
                    {u.fullName} ({u.email})
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Role: {u.role} · 2FA: {u.totpEnabled ? 'On' : 'Off'} · Failed logins:{' '}
                    {u.failedLoginAttempts}
                  </p>
                </div>
                <div className="flex gap-2">
                  {u.lockedUntil ? (
                    <GradientButton
                      size="sm"
                      variant="secondary"
                      onClick={() => userMutation.mutate({ userId: u.id, body: { unlockAccount: true } })}
                    >
                      Unlock
                    </GradientButton>
                  ) : null}
                  {u.id !== user.id ? (
                    <GradientButton
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        userMutation.mutate({
                          userId: u.id,
                          body: { role: u.role === 'ADMIN' ? 'CUSTOMER' : 'ADMIN' },
                        })
                      }
                    >
                      Make {u.role === 'ADMIN' ? 'Customer' : 'Admin'}
                    </GradientButton>
                  ) : null}
                </div>
              </GlassCard>
            ))}
          </div>
        ) : null}

        {tab === 'coupons' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              {couponsQuery.data?.map((c) => (
                <GlassCard key={c.id} className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-sm font-bold">
                      {c.code} ({c.discountType === 'PERCENTAGE' ? `${c.discountValue}%` : formatPrice(c.discountValue)})
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Used {c.usedCount}/{c.usageLimit ?? '∞'} · Per-user limit: {c.perUserLimit}
                    </p>
                  </div>
                  <GradientButton
                    size="sm"
                    variant="secondary"
                    onClick={() => toggleCouponMutation.mutate({ id: c.id, isActive: !c.isActive })}
                  >
                    {c.isActive ? 'Deactivate' : 'Activate'}
                  </GradientButton>
                </GlassCard>
              ))}
            </div>

            <GlassCard className="h-fit p-6">
              <h2 className="text-base font-bold">Create Coupon</h2>
              <form onSubmit={(e) => createCouponMutation.mutate(e)} className="mt-4 space-y-3">
                <input
                  placeholder="CODE (GLOW20)"
                  value={newCouponForm.code}
                  onChange={(e) =>
                    setNewCouponForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                  }
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Discount value (15 for 15%)"
                  value={newCouponForm.discountValue}
                  onChange={(e) =>
                    setNewCouponForm((f) => ({ ...f, discountValue: e.target.value }))
                  }
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <GradientButton type="submit" size="sm" isLoading={createCouponMutation.isPending}>
                  Save Coupon
                </GradientButton>
              </form>
            </GlassCard>
          </div>
        ) : null}

        {tab === 'reviews' ? (
          <div className="space-y-3">
            {reviewsQuery.data?.items.map((r) => (
              <GlassCard key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-sm font-bold">
                    {r.productName} — {r.rating}/5 · {r.title}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    By {r.authorName}: {r.comment}
                  </p>
                </div>
                <GradientButton
                  size="sm"
                  variant="secondary"
                  onClick={() => reviewMutation.mutate({ id: r.id, isApproved: !r.isApproved })}
                >
                  {r.isApproved ? 'Hide' : 'Approve'}
                </GradientButton>
              </GlassCard>
            ))}
          </div>
        ) : null}

        {tab === 'blog' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              {blogQuery.data?.items.map((b) => (
                <GlassCard key={b.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold">{b.title}</p>
                    <Badge tone={b.isPublished ? 'blue' : 'pink'}>
                      {b.isPublished ? 'Published' : 'Draft'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{b.excerpt}</p>
                </GlassCard>
              ))}
            </div>

            <GlassCard className="h-fit p-6">
              <h2 className="text-base font-bold">Publish Sun Safety Post</h2>
              <form onSubmit={(e) => createBlogMutation.mutate(e)} className="mt-4 space-y-3">
                <input
                  placeholder="Title"
                  value={newBlogForm.title}
                  onChange={(e) => setNewBlogForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="article-slug"
                  value={newBlogForm.slug}
                  onChange={(e) => setNewBlogForm((f) => ({ ...f, slug: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <input
                  placeholder="Excerpt"
                  value={newBlogForm.excerpt}
                  onChange={(e) => setNewBlogForm((f) => ({ ...f, excerpt: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <textarea
                  rows={4}
                  value={newBlogForm.contentHtml}
                  onChange={(e) => setNewBlogForm((f) => ({ ...f, contentHtml: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                />
                <GradientButton type="submit" size="sm" isLoading={createBlogMutation.isPending}>
                  Publish Article
                </GradientButton>
              </form>
            </GlassCard>
          </div>
        ) : null}

        {tab === 'audit' ? (
          <div className="space-y-2.5">
            {auditQuery.data?.items.map((log) => (
              <GlassCard key={log.id} className="p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text-primary)]">{log.action}</span>
                  <span className="text-[var(--text-muted)]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-[var(--text-muted)]">
                  Actor: {log.actorEmail ?? 'System'} · IP: {log.ipAddress ?? 'N/A'} · Entity:{' '}
                  {log.entityType} ({log.entityId ?? '-'})
                </p>
              </GlassCard>
            ))}
          </div>
        ) : null}

        {tab === 'integrations' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <GlassCard className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Database &amp; Cache Infrastructure
                </h2>
                <Badge tone="blue">
                  {integrationsQuery.data?.databaseEngine ?? 'checking'}
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Active engine:{' '}
                <strong className="text-[var(--text-primary)]">
                  {integrationsQuery.data?.databaseEngine ?? '...'}
                </strong>{' '}
                · Cache / Rate Limit:{' '}
                <strong className="text-[var(--text-primary)]">
                  {integrationsQuery.data?.redisStatus ?? '...'}
                </strong>
                . Sunbun supports PostgreSQL (default), MySQL 8 (<code>npm run db:use:mysql</code>),
                and local SQLite persistence in development.
              </p>
              <div className="rounded-2xl border border-[var(--border-pastel)] bg-white/75 p-4 text-xs text-[#334155]">
                <p className="font-bold text-[#1E293B]">Switch Prisma Engine Commands</p>
                <p className="mt-1 font-mono text-[11px]">npm run db:use:mysql</p>
                <p className="font-mono text-[11px]">npm run db:use:postgres</p>
              </div>
            </GlassCard>

            <GlassCard className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Auto-Generated Orders Excel Ledger
                </h2>
                <Badge tone={integrationsQuery.data?.autoOrdersExcel?.available ? 'blue' : 'pink'}>
                  {integrationsQuery.data?.autoOrdersExcel?.available ? 'Auto-Synced' : 'Ready on 1st Order'}
                </Badge>
              </div>
              <div className="space-y-1 text-xs text-[var(--text-muted)]">
                <p>
                  File:{' '}
                  <code className="font-semibold text-[var(--text-primary)]">
                    {integrationsQuery.data?.autoOrdersExcel?.fileName ?? 'sunbun-orders-bookings-latest.xlsx'}
                  </code>
                </p>
                <p>
                  Orders recorded: {integrationsQuery.data?.autoOrdersExcel?.orderCount ?? 0}
                  {integrationsQuery.data?.autoOrdersExcel?.latestOrderNumber
                    ? ` · Latest: ${integrationsQuery.data.autoOrdersExcel.latestOrderNumber}`
                    : ''}
                </p>
                <p>
                  Last updated:{' '}
                  {integrationsQuery.data?.autoOrdersExcel?.updatedAt
                    ? new Date(integrationsQuery.data.autoOrdersExcel.updatedAt).toLocaleString()
                    : 'Not triggered yet — regenerated automatically on every booking/order'}
                </p>
              </div>
              <GradientButton
                size="sm"
                isLoading={downloadingScope === 'latest-orders'}
                onClick={() => void downloadAutoOrdersExcel()}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Download Auto-Updated Bookings Excel
              </GradientButton>
            </GlassCard>

            <GlassCard className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]">
                  <Webhook className="h-5 w-5 text-[#5865F2]" />
                  Discord &amp; Slack / Zapier Webhooks
                </h2>
                <Badge
                  tone={
                    integrationsQuery.data?.discord?.configured ||
                    integrationsQuery.data?.customWebhook?.configured
                      ? 'blue'
                      : 'pink'
                  }
                >
                  {integrationsQuery.data?.discord?.configured ||
                  integrationsQuery.data?.customWebhook?.configured
                    ? 'Connected'
                    : 'Not Set'}
                </Badge>
              </div>

              <div className="space-y-1 text-xs text-[var(--text-muted)]">
                <p>
                  Discord Channel:{' '}
                  {integrationsQuery.data?.discord?.configured
                    ? `Active (${integrationsQuery.data.discord.maskedUrl})`
                    : 'Not configured'}
                </p>
                <p>
                  Custom / Slack / n8n Webhook:{' '}
                  {integrationsQuery.data?.customWebhook?.configured
                    ? `Active (${integrationsQuery.data.customWebhook.maskedUrl}${
                        integrationsQuery.data.customWebhook.hmacEnabled ? ' · HMAC-SHA256' : ''
                      })`
                    : 'Not configured'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <GradientButton
                  size="sm"
                  isLoading={testDiscordMutation.isPending}
                  onClick={() => testDiscordMutation.mutate()}
                >
                  <Send className="h-3.5 w-3.5" /> Test Discord Alert
                </GradientButton>
                <GradientButton
                  size="sm"
                  variant="secondary"
                  isLoading={testCustomWebhookMutation.isPending}
                  onClick={() => testCustomWebhookMutation.mutate()}
                >
                  <Send className="h-3.5 w-3.5" /> Test Custom Webhook
                </GradientButton>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveWebhooksMutation.mutate({
                    ...(discordWebhookUrl.trim() ? { discordWebhookUrl: discordWebhookUrl.trim() } : {}),
                    ...(customWebhookUrl.trim() ? { customWebhookUrl: customWebhookUrl.trim() } : {}),
                  });
                }}
                className="space-y-3 border-t border-[var(--border-pastel)] pt-3"
              >
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Discord Webhook URL (HTTPS only)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      value={discordWebhookUrl}
                      onChange={(e) => setDiscordWebhookUrl(e.target.value)}
                      placeholder="https://discord.com/api/webhooks/..."
                      className="flex-1 rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                    />
                    {integrationsQuery.data?.discord?.configured ? (
                      <GradientButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => saveWebhooksMutation.mutate({ discordWebhookUrl: null })}
                      >
                        Clear
                      </GradientButton>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Custom / Slack / Zapier / n8n Webhook URL (HTTPS only)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      value={customWebhookUrl}
                      onChange={(e) => setCustomWebhookUrl(e.target.value)}
                      placeholder="https://hooks.slack.com/services/..."
                      className="flex-1 rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                    />
                    {integrationsQuery.data?.customWebhook?.configured ? (
                      <GradientButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => saveWebhooksMutation.mutate({ customWebhookUrl: null })}
                      >
                        Clear
                      </GradientButton>
                    ) : null}
                  </div>
                </div>

                <GradientButton type="submit" size="sm" isLoading={saveWebhooksMutation.isPending}>
                  Save Webhook Channels
                </GradientButton>
              </form>
            </GlassCard>

            <GlassCard className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Telegram Bot &amp; Live Webhook
                </h2>
                <Badge tone={integrationsQuery.data?.telegram.botConfigured ? 'blue' : 'pink'}>
                  {integrationsQuery.data?.telegram.botConfigured ? 'Bot Connected' : 'Setup Needed'}
                </Badge>
              </div>
              <div className="space-y-1 text-xs text-[var(--text-muted)]">
                <p>
                  Bot Token:{' '}
                  {integrationsQuery.data?.telegram.botConfigured ? 'Configured' : 'Not set in .env'}
                </p>
                <p>
                  Admin Chat:{' '}
                  {integrationsQuery.data?.telegram.adminChatConfigured
                    ? `Active (${integrationsQuery.data.telegram.chatIdMasked})`
                    : 'Not set in .env'}
                </p>
                <p>
                  Webhook Secret Token:{' '}
                  {integrationsQuery.data?.telegram.webhookSecretConfigured
                    ? 'Verified via X-Telegram-Bot-Api-Secret-Token'
                    : 'Set TELEGRAM_WEBHOOK_SECRET_TOKEN in .env'}
                </p>
                <p className="pt-1 text-[11px]">
                  Supported bot commands: <code>/status</code> · <code>/stats</code> ·{' '}
                  <code>/orders</code> · <code>/stock</code> · <code>/help</code>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <GradientButton
                  size="sm"
                  isLoading={testTelegramMutation.isPending}
                  onClick={() => testTelegramMutation.mutate()}
                >
                  <Send className="h-3.5 w-3.5" /> Send Test Telegram Alert
                </GradientButton>
              </div>
              <form
                onSubmit={(e) => registerWebhookMutation.mutate(e)}
                className="space-y-2 border-t border-[var(--border-pastel)] pt-3"
              >
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Register HTTPS Public Webhook Base URL
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={telegramWebhookUrl}
                    onChange={(e) => setTelegramWebhookUrl(e.target.value)}
                    placeholder="https://api.sunbun.example"
                    className="flex-1 rounded-2xl border border-[var(--border-pastel)] bg-white/85 px-3 py-2 text-xs text-[#1E293B]"
                  />
                  <GradientButton
                    type="submit"
                    size="sm"
                    variant="secondary"
                    isLoading={registerWebhookMutation.isPending}
                  >
                    Bind Webhook
                  </GradientButton>
                </div>
              </form>
            </GlassCard>
          </div>
        ) : null}
      </div>
    </div>
  );
}
