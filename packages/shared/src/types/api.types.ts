/**
 * Standard REST API response contracts shared between NestJS backend and Next.js frontend.
 */

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  code: string;
  message: string;
  details?: ApiErrorDetail[];
  timestamp: string;
  path: string;
  requestId?: string;
}

export interface HealthCheckStatus {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  checks?: {
    database: 'up' | 'down';
    databaseEngine?: 'postgresql' | 'mysql' | 'sqlite-local' | 'offline';
    redis?: 'up' | 'down' | 'memory-fallback';
  };
}

export interface AuthProvidersStatus {
  googleEnabled: boolean;
  turnstileEnabled: boolean;
  databaseEngine: 'postgresql' | 'mysql' | 'sqlite-local' | 'offline';
}

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  role: 'CUSTOMER' | 'ADMIN';
  emailVerified: boolean;
  totpEnabled: boolean;
  consentMarketing: boolean;
  createdAt: string;
}

export interface AuthSessionResponse {
  requiresTwoFactor: false;
  user: AuthUserDto;
  csrfToken: string;
}

export interface MfaChallengeResponse {
  requiresTwoFactor: true;
  mfaToken: string;
}

export interface TotpSetupResponse {
  otpauthUrl: string;
  qrCodeDataUrl: string;
  manualEntryKey: string;
}

export interface UserProfileDto extends AuthUserDto {
  phone: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  consentDpdpAcceptedAt: string | null;
}

export interface UserAddressDto {
  id: string;
  label: string;
  recipientName: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  countryCode: string;
  phone: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  displayOrder: number;
  productCount?: number;
}

export interface ProductVariantDto {
  id: string;
  sku: string;
  label: string;
  sizeMl: number;
  priceCents: number;
  compareAtPriceCents: number | null;
  stock: number;
  inStock: boolean;
  isDefault: boolean;
}

export interface ProductSummaryDto {
  id: string;
  name: string;
  slug: string;
  subtitle: string | null;
  spf: number;
  paRating: string;
  skinTypes: string[];
  formulation: string;
  isWaterResistant: boolean;
  waterResistanceMinutes: number | null;
  badge: string | null;
  isFeatured: boolean;
  isBestseller: boolean;
  averageRating: number;
  reviewCount: number;
  imageUrls: string[];
  category: {
    id: string;
    name: string;
    slug: string;
  };
  minPriceCents: number;
  inStock: boolean;
  variants: ProductVariantDto[];
}

export interface ProductDetailDto extends ProductSummaryDto {
  description: string;
  keyIngredients: string[];
  fullIngredients: string;
  howToUse: string;
}

export interface ReviewDto {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface BlogPostDto {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  coverImageUrl: string | null;
  authorName: string;
  tags: string[];
  readTimeMinutes: number;
  publishedAt: string | null;
}

export interface CartItemDto {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantLabel: string;
  sizeMl: number;
  sku: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  availableStock: number;
  inStock: boolean;
}

export interface CartDto {
  id: string;
  items: CartItemDto[];
  itemCount: number;
  subtotalCents: number;
  estimatedShippingCents: number;
  estimatedTaxCents: number;
  estimatedTotalCents: number;
  freeShippingRemainingCents: number;
}

export interface CouponValidationDto {
  code: string;
  description: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_CENTS';
  discountValue: number;
  discountCents: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export interface OrderItemDto {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  unitPriceCents: number;
  quantity: number;
  totalPriceCents: number;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  status: string;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  couponCode: string | null;
  shippingAddress: Record<string, unknown>;
  notes: string | null;
  paymentStatus: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  items: OrderItemDto[];
}

export interface CheckoutSessionDto {
  orderId: string;
  orderNumber: string;
  sessionId: string;
  checkoutUrl: string;
}

export interface AdminAnalyticsDto {
  totalRevenueCents: number;
  revenueLast30DaysCents: number;
  totalOrders: number;
  ordersByStatus: Record<string, number>;
  totalCustomers: number;
  activeProducts: number;
  lowStockVariants: Array<{
    id: string;
    sku: string;
    label: string;
    stock: number;
    productName: string;
  }>;
  topProducts: Array<{
    productId: string;
    productName: string;
    unitsSold: number;
    revenueCents: number;
  }>;
}

export interface AdminUserSummaryDto {
  id: string;
  email: string;
  fullName: string;
  role: 'CUSTOMER' | 'ADMIN';
  emailVerified: boolean;
  totpEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

export interface AdminCouponDto {
  id: string;
  code: string;
  description: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_CENTS';
  discountValue: number;
  minOrderCents: number;
  maxDiscountCents: number | null;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  isActive: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface AdminReviewDto extends ReviewDto {
  productName: string;
  isApproved: boolean;
}

export interface AdminBlogPostDto extends BlogPostDto {
  isPublished: boolean;
  createdAt: string;
}

export interface AdminAuditLogDto {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  beforeState: unknown;
  afterState: unknown;
  createdAt: string;
}
