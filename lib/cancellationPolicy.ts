export interface CancellationTierResult {
  tierLabel: string;
  windowLabel: string;
  hoursUntilPickup: number | null;
  advanceRequiredInr: number;
  amountPaidInr: number;
  cancellationFeeInr: number;
  estimatedRefundInr: number;
  summary: string;
}

export const CANCELLATION_TIERS = [
  { window: "> 48 hrs before pickup", fee: "Free (₹0)", refund: "100% of advance refunded" },
  { window: "24 – 48 hrs before pickup", fee: "10% of total fare (capped at advance)", refund: "Balance of paid amount refunded" },
  { window: "< 24 hrs before pickup", fee: "20% advance retained", refund: "Any balance paid beyond 20% refunded" },
] as const;

export function computeHoursUntilPickup(pickupDate?: string | null): number | null {
  if (!pickupDate) return null;
  const iso = pickupDate.includes("T") ? pickupDate : `${pickupDate}T08:00:00`;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.round(((ms - Date.now()) / 3600000) * 10) / 10;
}

export function calculateCancellationRefund(params: {
  totalAmountInr: number;
  advancePaidInr?: number | null;
  pickupDate?: string | null;
}): CancellationTierResult {
  const total = Math.max(0, Math.round(Number(params.totalAmountInr) || 0));
  const advanceRequiredInr = Math.round(total * 0.2);
  const amountPaidInr = Math.max(0, Math.round(Number(params.advancePaidInr ?? 0) || 0));
  const hours = computeHoursUntilPickup(params.pickupDate);

  // If pickup date is in the future > 48h (or unset when booking fresh)
  if (hours === null || hours > 48) {
    return {
      tierLabel: "Free Cancellation",
      windowLabel: "> 48 hrs before pickup",
      hoursUntilPickup: hours,
      advanceRequiredInr,
      amountPaidInr,
      cancellationFeeInr: 0,
      estimatedRefundInr: amountPaidInr,
      summary: "No cancellation fee applies more than 48 hours before pickup.",
    };
  }

  if (hours >= 24) {
    const fee = Math.min(Math.round(total * 0.1), advanceRequiredInr);
    const refund = Math.max(0, amountPaidInr - fee);
    return {
      tierLabel: "Standard Window",
      windowLabel: "24 – 48 hrs before pickup",
      hoursUntilPickup: hours,
      advanceRequiredInr,
      amountPaidInr,
      cancellationFeeInr: fee,
      estimatedRefundInr: refund,
      summary: "10% cancellation fee applies between 24 and 48 hours before pickup.",
    };
  }

  const fee = advanceRequiredInr;
  const refund = Math.max(0, amountPaidInr - fee);
  return {
    tierLabel: "Late Cancellation",
    windowLabel: "< 24 hrs before pickup",
    hoursUntilPickup: hours,
    advanceRequiredInr,
    amountPaidInr,
    cancellationFeeInr: fee,
    estimatedRefundInr: refund,
    summary: "The 20% advance is retained for cancellations within 24 hours of pickup.",
  };
}
