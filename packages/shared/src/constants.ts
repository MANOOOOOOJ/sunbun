/**
 * Shared brand, design palette, domain enums, and security constants
 * consumed by both @sunbun/api and @sunbun/web.
 */

export const SUNBUN_BRAND = {
  name: 'Sunbun',
  legalEntity: 'SunBun Skincare Pvt. Ltd.',
  owner: 'Nisha',
  footerCredit: 'Developed by Nisha',
  tagline: 'Protect your glow',
  campaignTagline: "We've Got You Covered!",
  signatureTechnology: 'Watery to Silky Magic · Touch-Activated Floral Microcapsules',
  supportEmail: 'hello@sunbun.example',
  companyEmail: 'support@sunbun.in',
  customerCarePhone: '+91 89765 43601',
  websiteUrl: 'www.sunbun.in',
  registeredOffice: '123, Sunshine Avenue, Andheri (E), Mumbai - 400 001, Maharashtra, India',
  manufacturingUnit:
    'Survey No. 45/1, Plot No. 12, TTC Industrial Area, MIDC, Mahape, Navi Mumbai - 400 710, Maharashtra, India',
  fdaForm: 'Form 25 (See Rule 155) — Drugs & Cosmetics Act, 1940 & Rules, 1945',
  fdaLicenceNo: 'GC/2024/25/356789',
  fdaValidity: '01/06/2024 to 31/05/2029',
  fdaAuthority: 'Food & Drug Administration, Maharashtra State',
  brandAmbassador: 'Shraddha Kapoor',
  campaignName: 'Glow Into Summer',
  campaignPromoCode: 'GLOW20',
  madeIn: 'Made in India',
  flagshipLabelSpec: {
    netQty: '50g',
    batchNo: 'SB001',
    mrpInr: '₹650 (incl. of all taxes)',
  },
} as const;

export const SUNBUN_PALETTE = {
  lightPink: '#FFD1DC',
  blushPink: '#FFB6C8',
  roseGlow: '#FF9EBB',
  lightBlue: '#BAE6FD',
  skyBlue: '#93D5FF',
  powderBlue: '#E0F2FE',
  petalWhite: '#FFF9FB',
  deepNavy: '#1E293B',
} as const;

export const USER_ROLES = ['CUSTOMER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SPF_LEVELS = [15, 30, 50] as const;
export type SpfLevel = (typeof SPF_LEVELS)[number];

export const PA_RATINGS = ['PA++', 'PA+++', 'PA++++'] as const;
export type PaRating = (typeof PA_RATINGS)[number];

export const SKIN_TYPES = [
  'ALL',
  'OILY',
  'DRY',
  'COMBINATION',
  'SENSITIVE',
  'ACNE_PRONE',
] as const;
export type SkinType = (typeof SKIN_TYPES)[number];

export const FORMULATION_TYPES = ['MINERAL', 'CHEMICAL', 'HYBRID'] as const;
export type FormulationType = (typeof FORMULATION_TYPES)[number];

export const ORDER_STATUSES = [
  'PENDING',
  'PAID',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['INITIATED', 'SUCCEEDED', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SECURITY_CONSTANTS = {
  maxFailedLoginAttempts: 5,
  loginLockoutMinutes: 15,
  accessTokenCookieName: 'sunbun_access',
  refreshTokenCookieName: 'sunbun_refresh',
  csrfCookieName: 'sunbun_csrf',
  csrfHeaderName: 'x-csrf-token',
  cartGuestCookieName: 'sunbun_cart',
  defaultPageSize: 12,
  maxPageSize: 50,
} as const;

export const COMMERCE_CONSTANTS = {
  freeShippingThresholdCents: 5000,
  flatShippingCents: 599,
  taxRateBasisPoints: 800,
  maxCartItemQuantity: 20,
  defaultCurrency: 'usd',
} as const;
