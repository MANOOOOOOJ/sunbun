import { COMMERCE_CONSTANTS } from '@sunbun/shared';

export interface OrderPricingBreakdown {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  freeShippingRemainingCents: number;
}

/**
 * Deterministic server-side pricing calculator in integer cents.
 * Never trusts client-submitted prices, discounts, shipping, or totals.
 */
export function calculateOrderTotals(
  subtotalCents: number,
  discountCents = 0,
): OrderPricingBreakdown {
  const safeSubtotal = Math.max(0, Math.trunc(subtotalCents));
  const safeDiscount = Math.min(safeSubtotal, Math.max(0, Math.trunc(discountCents)));
  const taxableSubtotal = safeSubtotal - safeDiscount;

  const shippingCents =
    safeSubtotal === 0 || taxableSubtotal >= COMMERCE_CONSTANTS.freeShippingThresholdCents
      ? 0
      : COMMERCE_CONSTANTS.flatShippingCents;

  const taxCents = Math.round((taxableSubtotal * COMMERCE_CONSTANTS.taxRateBasisPoints) / 10000);
  const totalCents = taxableSubtotal + shippingCents + taxCents;
  const freeShippingRemainingCents = Math.max(
    0,
    COMMERCE_CONSTANTS.freeShippingThresholdCents - taxableSubtotal,
  );

  return {
    subtotalCents: safeSubtotal,
    discountCents: safeDiscount,
    shippingCents,
    taxCents,
    totalCents,
    freeShippingRemainingCents,
  };
}
