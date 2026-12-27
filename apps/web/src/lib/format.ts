import { SKIN_TYPES } from '@sunbun/shared';
import { publicEnv } from './env';

export function formatCurrency(cents: number, currency = 'usd'): string {
  const code = currency.toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  const wholeAmount = cents % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: code === 'INR' && wholeAmount ? 0 : 2,
    maximumFractionDigits: code === 'INR' && wholeAmount ? 0 : 2,
  }).format(cents / 100);
}

/** Formats minor currency units using the storefront's active currency (default INR). */
export function formatPrice(cents: number, currency = publicEnv.NEXT_PUBLIC_CURRENCY): string {
  return formatCurrency(cents, currency);
}

export function formatSpfBadge(spf: number): string {
  return spf >= 50 ? 'SPF 50+' : `SPF ${spf}`;
}

export function formatSkinTypeLabel(skinType: string): string {
  switch (skinType as (typeof SKIN_TYPES)[number]) {
    case 'ALL':
      return 'All Skin Types';
    case 'OILY':
      return 'Oily';
    case 'DRY':
      return 'Dry';
    case 'COMBINATION':
      return 'Combination';
    case 'SENSITIVE':
      return 'Sensitive';
    case 'ACNE_PRONE':
      return 'Acne-Prone';
    default:
      return skinType;
  }
}

export function formatFormulationLabel(formulation: string): string {
  switch (formulation) {
    case 'MINERAL':
      return '100% Mineral';
    case 'CHEMICAL':
      return 'Invisible Chemical';
    case 'HYBRID':
      return 'Hybrid Filter';
    default:
      return formulation;
  }
}
