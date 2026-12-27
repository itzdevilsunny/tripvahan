export interface FareSplitShare {
  label: string;
  count: number;
  weight: number;
  perShareInr: number;
  advanceShareInr: number;
  balanceShareInr: number;
  subtotalInr: number;
}

export interface GroupFareSplitResult {
  totalAmountInr: number;
  advanceTotalInr: number;
  balanceTotalInr: number;
  travellersCount: number;
  equalPerPersonInr: number;
  equalAdvancePerPersonInr: number;
  equalBalancePerPersonInr: number;
  remainderInr: number;
  shares: FareSplitShare[];
}

export function computeGroupFareSplit(params: {
  totalAmountInr: number;
  travellersCount: number;
  advanceRatio?: number;
  mode?: "equal" | "weighted";
  fullWeightCount?: number; // e.g., adults paying 100%
  halfWeightCount?: number; // e.g., children/discounted paying 50%
}): GroupFareSplitResult {
  const totalAmountInr = Math.max(0, Math.round(Number(params.totalAmountInr) || 0));
  const travellersCount = Math.max(1, Math.round(Number(params.travellersCount) || 1));
  const advanceRatio = params.advanceRatio ?? 0.2;
  const advanceTotalInr = Math.round(totalAmountInr * advanceRatio);
  const balanceTotalInr = Math.max(0, totalAmountInr - advanceTotalInr);

  const equalPerPersonInr = Math.floor(totalAmountInr / travellersCount);
  const remainderInr = totalAmountInr - equalPerPersonInr * travellersCount;
  const equalAdvancePerPersonInr = Math.round(advanceTotalInr / travellersCount);
  const equalBalancePerPersonInr = Math.max(
    0,
    equalPerPersonInr - equalAdvancePerPersonInr
  );

  if (params.mode === "weighted") {
    const fullCount = Math.max(0, Math.round(params.fullWeightCount ?? travellersCount));
    const halfCount = Math.max(0, Math.round(params.halfWeightCount ?? 0));
    const weightSum = fullCount * 1 + halfCount * 0.5;
    if (weightSum > 0) {
      const unitFare = totalAmountInr / weightSum;
      const fullShare = Math.round(unitFare);
      const halfShare = Math.round(unitFare * 0.5);
      const fullAdv = Math.round(fullShare * advanceRatio);
      const halfAdv = Math.round(halfShare * advanceRatio);
      const shares: FareSplitShare[] = [];
      if (fullCount > 0) {
        shares.push({
          label: "Full share (1.0×)",
          count: fullCount,
          weight: 1,
          perShareInr: fullShare,
          advanceShareInr: fullAdv,
          balanceShareInr: Math.max(0, fullShare - fullAdv),
          subtotalInr: fullShare * fullCount,
        });
      }
      if (halfCount > 0) {
        shares.push({
          label: "Half share (0.5×)",
          count: halfCount,
          weight: 0.5,
          perShareInr: halfShare,
          advanceShareInr: halfAdv,
          balanceShareInr: Math.max(0, halfShare - halfAdv),
          subtotalInr: halfShare * halfCount,
        });
      }
      return {
        totalAmountInr,
        advanceTotalInr,
        balanceTotalInr,
        travellersCount: fullCount + halfCount || travellersCount,
        equalPerPersonInr,
        equalAdvancePerPersonInr,
        equalBalancePerPersonInr,
        remainderInr,
        shares,
      };
    }
  }

  return {
    totalAmountInr,
    advanceTotalInr,
    balanceTotalInr,
    travellersCount,
    equalPerPersonInr,
    equalAdvancePerPersonInr,
    equalBalancePerPersonInr,
    remainderInr,
    shares: [
      {
        label: "Equal share",
        count: travellersCount,
        weight: 1,
        perShareInr: equalPerPersonInr,
        advanceShareInr: equalAdvancePerPersonInr,
        balanceShareInr: equalBalancePerPersonInr,
        subtotalInr: totalAmountInr,
      },
    ],
  };
}

export function formatFareSplitShareText(params: {
  title: string;
  split: GroupFareSplitResult;
  mode: "equal" | "weighted";
}): string {
  const { title, split, mode } = params;
  const lines = [
    `*Tripvahan Group Fare Split*`,
    `Trip: ${title}`,
    `Total Fare: ₹${split.totalAmountInr.toLocaleString("en-IN")} (${split.travellersCount} travellers)`,
    `20% Advance: ₹${split.advanceTotalInr.toLocaleString("en-IN")} · 80% Balance: ₹${split.balanceTotalInr.toLocaleString("en-IN")}`,
    ``,
  ];

  if (mode === "weighted" && split.shares.length > 0) {
    split.shares.forEach((s) => {
      lines.push(
        `• ${s.count} × ${s.label}: ₹${s.perShareInr.toLocaleString(
          "en-IN"
        )}/person (Adv ₹${s.advanceShareInr.toLocaleString("en-IN")} + Bal ₹${s.balanceShareInr.toLocaleString("en-IN")})`
      );
    });
  } else {
    lines.push(
      `• Per Person: ₹${split.equalPerPersonInr.toLocaleString(
        "en-IN"
      )} (Adv ₹${split.equalAdvancePerPersonInr.toLocaleString(
        "en-IN"
      )} + Bal ₹${split.equalBalancePerPersonInr.toLocaleString("en-IN")})`
    );
    if (split.remainderInr > 0) {
      lines.push(`• Rounding adjustment: +₹${split.remainderInr} on organizer share`);
    }
  }

  return lines.join("\n");
}

export interface DaySlabBreakdown {
  day: number;
  estimatedKm: number;
  slabKm: number;
  extraKm: number;
  status: "within_slab" | "extra_km";
}

export interface DayWiseSlabResult {
  days: number;
  minKmPerDay: number;
  isPartnerOverride: boolean;
  slabSourceLabel: string;
  oneWayDistanceKm: number;
  billableRouteKm: number;
  minSlabTotalKm: number;
  effectiveBillableKm: number;
  avgKmPerDay: number;
  extraKmTotal: number;
  unusedSlabKm: number;
  ratePerKm: number;
  extraKmExposureInr: number;
  status: "within_slab" | "extra_km";
  perDay: DaySlabBreakdown[];
}

export function computeDayWiseSlab(params: {
  oneWayDistanceKm: number;
  days: number;
  ratePerKm: number;
  minKmPerDay?: number | null;
  slabSourceLabel?: string;
  isRoundTrip?: boolean;
}): DayWiseSlabResult {
  const days = Math.max(1, Math.round(Number(params.days) || 1));
  const rawMinKm = Number(params.minKmPerDay);
  const isPartnerOverride = Number.isFinite(rawMinKm) && rawMinKm > 0 && Math.round(rawMinKm) !== 250;
  const minKmPerDay = Number.isFinite(rawMinKm) && rawMinKm > 0 ? Math.round(rawMinKm) : 250;
  const slabSourceLabel =
    params.slabSourceLabel?.trim() ||
    (isPartnerOverride ? `Partner rate card (${minKmPerDay} km/day)` : `Standard ${minKmPerDay} km/day`);
  const oneWayDistanceKm = Math.max(0, Math.round(Number(params.oneWayDistanceKm) || 0));
  const isRoundTrip = params.isRoundTrip !== false;
  const billableRouteKm = isRoundTrip ? oneWayDistanceKm * 2 : oneWayDistanceKm;
  const minSlabTotalKm = days * minKmPerDay;
  const effectiveBillableKm = Math.max(billableRouteKm, minSlabTotalKm);
  const avgKmPerDay = Math.round(billableRouteKm / days);
  const extraKmTotal = Math.max(0, billableRouteKm - minSlabTotalKm);
  const unusedSlabKm = Math.max(0, minSlabTotalKm - billableRouteKm);
  const ratePerKm = Math.max(0, Number(params.ratePerKm) || 0);
  const extraKmExposureInr = Math.round(extraKmTotal * ratePerKm);

  const baseDayKm = Math.floor(billableRouteKm / days);
  const kmRemainder = billableRouteKm - baseDayKm * days;

  const perDay: DaySlabBreakdown[] = Array.from({ length: days }, (_, idx) => {
    const estimatedKm = baseDayKm + (idx < kmRemainder ? 1 : 0);
    const extraKm = Math.max(0, estimatedKm - minKmPerDay);
    return {
      day: idx + 1,
      estimatedKm,
      slabKm: minKmPerDay,
      extraKm,
      status: extraKm > 0 ? "extra_km" : "within_slab",
    };
  });

  return {
    days,
    minKmPerDay,
    isPartnerOverride,
    slabSourceLabel,
    oneWayDistanceKm,
    billableRouteKm,
    minSlabTotalKm,
    effectiveBillableKm,
    avgKmPerDay,
    extraKmTotal,
    unusedSlabKm,
    ratePerKm,
    extraKmExposureInr,
    status: extraKmTotal > 0 ? "extra_km" : "within_slab",
    perDay,
  };
}
