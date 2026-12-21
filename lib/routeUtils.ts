export interface VehicleRateCard {
  id: "sedan" | "suv" | "tempo" | "coach";
  label: string;
  shortLabel: string;
  examples: string;
  maxPax: number;
  maxBags: number;
  ratePerKm: number;
  minKmPerDay: number;
  driverAllowancePerDay: number;
  tollFactorPerKm: number;
}

export const PARTNER_RATE_CARDS: Record<VehicleRateCard["id"], VehicleRateCard> = {
  sedan: {
    id: "sedan",
    label: "Sedan (Dzire / Etios)",
    shortLabel: "Sedan",
    examples: "Swift Dzire, Toyota Etios",
    maxPax: 4,
    maxBags: 4,
    ratePerKm: 13,
    minKmPerDay: 250,
    driverAllowancePerDay: 400,
    tollFactorPerKm: 1.4,
  },
  suv: {
    id: "suv",
    label: "SUV (Innova Crysta)",
    shortLabel: "SUV",
    examples: "Innova Crysta, Ertiga",
    maxPax: 7,
    maxBags: 6,
    ratePerKm: 19,
    minKmPerDay: 250,
    driverAllowancePerDay: 500,
    tollFactorPerKm: 1.7,
  },
  tempo: {
    id: "tempo",
    label: "Tempo Traveller (12-17S)",
    shortLabel: "Tempo Traveller",
    examples: "Force Urbania / Tempo",
    maxPax: 16,
    maxBags: 14,
    ratePerKm: 28,
    minKmPerDay: 250,
    driverAllowancePerDay: 700,
    tollFactorPerKm: 2.3,
  },
  coach: {
    id: "coach",
    label: "Executive Coach (19-26S)",
    shortLabel: "Coach",
    examples: "BharatBenz Mini Bus",
    maxPax: 26,
    maxBags: 24,
    ratePerKm: 42,
    minKmPerDay: 250,
    driverAllowancePerDay: 1000,
    tollFactorPerKm: 3.0,
  },
};

export function inferVehicleTier(pax: number, bags: number): VehicleRateCard["id"] {
  if (pax <= 4 && bags <= 4) return "sedan";
  if (pax <= 7 && bags <= 6) return "suv";
  if (pax <= 16 && bags <= 14) return "tempo";
  return "coach";
}

export function parseTripDays(duration: string): number {
  const match = String(duration || "").match(/(\d+)\s*day/i);
  if (match) return Math.max(1, Number(match[1]));
  return 1;
}

export interface PartnerCostEstimate {
  tier: VehicleRateCard["id"];
  rateCard: VehicleRateCard;
  days: number;
  oneWayKm: number;
  actualKm: number;
  billableKm: number;
  fuelAndVehicle: number;
  driverAllowance: number;
  estimatedTolls: number;
  total: number;
  rangeMin: number;
  rangeMax: number;
}

export interface SavedPartnerRateCard {
  id: string;
  operator_id: string;
  vehicle_id?: string | null;
  vehicle_category: VehicleRateCard["id"];
  rate_per_km: number;
  min_km_per_day: number;
  driver_allowance_per_day: number;
  toll_factor_per_km?: number;
  night_charge_per_night?: number;
  state_permit_notes?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface RateCardValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: {
    vehicle_category: VehicleRateCard["id"];
    vehicle_id: string | null;
    rate_per_km: number;
    min_km_per_day: number;
    driver_allowance_per_day: number;
    toll_factor_per_km: number;
    night_charge_per_night: number;
    state_permit_notes: string | null;
    is_active: boolean;
  };
}

const VALID_RATE_CATEGORIES = new Set<VehicleRateCard["id"]>(["sedan", "suv", "tempo", "coach"]);

export function validateRateCardInput(input: any): RateCardValidationResult {
  const errors: string[] = [];
  const rawCategory = String(input?.vehicle_category || "").trim().toLowerCase() as VehicleRateCard["id"];
  if (!VALID_RATE_CATEGORIES.has(rawCategory)) {
    errors.push("vehicle_category must be one of: sedan, suv, tempo, coach");
  }

  const ratePerKm = Number(input?.rate_per_km);
  if (!Number.isFinite(ratePerKm) || ratePerKm <= 0 || ratePerKm > 500) {
    errors.push("rate_per_km must be greater than 0 and at most 500");
  }

  const minKmPerDay = Number(input?.min_km_per_day ?? 250);
  if (!Number.isFinite(minKmPerDay) || minKmPerDay < 0 || minKmPerDay > 1000) {
    errors.push("min_km_per_day must be between 0 and 1000");
  }

  const driverAllowance = Number(input?.driver_allowance_per_day ?? 0);
  if (!Number.isFinite(driverAllowance) || driverAllowance < 0 || driverAllowance > 10000) {
    errors.push("driver_allowance_per_day must be between 0 and 10000");
  }

  const tollFactor = Number(input?.toll_factor_per_km ?? PARTNER_RATE_CARDS[rawCategory]?.tollFactorPerKm ?? 1.5);
  if (!Number.isFinite(tollFactor) || tollFactor < 0 || tollFactor > 50) {
    errors.push("toll_factor_per_km must be between 0 and 50");
  }

  const nightCharge = Number(input?.night_charge_per_night ?? 0);
  if (!Number.isFinite(nightCharge) || nightCharge < 0 || nightCharge > 5000) {
    errors.push("night_charge_per_night must be between 0 and 5000");
  }

  const vehicleIdRaw = input?.vehicle_id ? String(input.vehicle_id).trim() : "";
  const notesRaw = input?.state_permit_notes ? String(input.state_permit_notes).trim().slice(0, 280) : "";

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    sanitized: {
      vehicle_category: rawCategory,
      vehicle_id: vehicleIdRaw || null,
      rate_per_km: Math.round(ratePerKm * 100) / 100,
      min_km_per_day: Math.round(minKmPerDay),
      driver_allowance_per_day: Math.round(driverAllowance * 100) / 100,
      toll_factor_per_km: Math.round(tollFactor * 100) / 100,
      night_charge_per_night: Math.round(nightCharge * 100) / 100,
      state_permit_notes: notesRaw || null,
      is_active: input?.is_active !== false,
    },
  };
}

export function estimatePartnerCost(params: {
  oneWayDistanceKm: number;
  duration: string;
  circuitType: string;
  tier: VehicleRateCard["id"];
  customRateCard?: Partial<Pick<VehicleRateCard, "ratePerKm" | "minKmPerDay" | "driverAllowancePerDay" | "tollFactorPerKm">> & {
    nightChargePerNight?: number;
  };
}): PartnerCostEstimate {
  const baseCard = PARTNER_RATE_CARDS[params.tier] || PARTNER_RATE_CARDS.suv;
  const rateCard: VehicleRateCard = {
    ...baseCard,
    ratePerKm:
      typeof params.customRateCard?.ratePerKm === "number" && params.customRateCard.ratePerKm > 0
        ? params.customRateCard.ratePerKm
        : baseCard.ratePerKm,
    minKmPerDay:
      typeof params.customRateCard?.minKmPerDay === "number" && params.customRateCard.minKmPerDay >= 0
        ? params.customRateCard.minKmPerDay
        : baseCard.minKmPerDay,
    driverAllowancePerDay:
      typeof params.customRateCard?.driverAllowancePerDay === "number" &&
      params.customRateCard.driverAllowancePerDay >= 0
        ? params.customRateCard.driverAllowancePerDay
        : baseCard.driverAllowancePerDay,
    tollFactorPerKm:
      typeof params.customRateCard?.tollFactorPerKm === "number" &&
      params.customRateCard.tollFactorPerKm >= 0
        ? params.customRateCard.tollFactorPerKm
        : baseCard.tollFactorPerKm,
  };
  const days = parseTripDays(params.duration);
  const nights = Math.max(0, days - 1);
  const isRoundTrip = /round|circuit|multi/i.test(params.circuitType);
  const actualKm = isRoundTrip ? params.oneWayDistanceKm * 2 : params.oneWayDistanceKm;
  const minBillableKm = days * rateCard.minKmPerDay;
  const billableKm = Math.max(actualKm, minBillableKm);

  const fuelAndVehicle = Math.round(billableKm * rateCard.ratePerKm);
  const nightCharges = Math.round(nights * (params.customRateCard?.nightChargePerNight || 0));
  const driverAllowance = Math.round(days * rateCard.driverAllowancePerDay) + nightCharges;
  const estimatedTolls = Math.round(actualKm * rateCard.tollFactorPerKm);
  const total = fuelAndVehicle + driverAllowance + estimatedTolls;

  return {
    tier: rateCard.id,
    rateCard,
    days,
    oneWayKm: params.oneWayDistanceKm,
    actualKm,
    billableKm,
    fuelAndVehicle,
    driverAllowance,
    estimatedTolls,
    total,
    rangeMin: Math.round((total * 0.92) / 100) * 100,
    rangeMax: Math.round((total * 1.1) / 100) * 100,
  };
}

export function formatDurationHours(hours: number): string {
  const safe = Math.max(0, hours);
  const h = Math.floor(safe);
  const m = Math.round((safe - h) * 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function haversineRoadEstimateKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 1.25);
}

/**
 * Computes a recommended pickup -> destination order for intermediate stops
 * by projecting each stop onto the origin->destination corridor vector.
 * Falls back to distance from pickup if origin & destination overlap.
 */
export function orderStopsAlongCorridor<
  T extends { name: string; coords: [number, number] }
>(
  origin: [number, number],
  destination: [number, number],
  stops: T[]
): T[] {
  if (stops.length <= 1) return [...stops];

  const [oLat, oLon] = origin;
  const [dLat, dLon] = destination;
  const vLat = dLat - oLat;
  const vLon = dLon - oLon;
  const vLenSq = vLat * vLat + vLon * vLon;

  return [...stops].sort((a, b) => {
    if (vLenSq < 1e-6) {
      const distA = haversineRoadEstimateKm(oLat, oLon, a.coords[0], a.coords[1]);
      const distB = haversineRoadEstimateKm(oLat, oLon, b.coords[0], b.coords[1]);
      return distA - distB;
    }
    const projA = ((a.coords[0] - oLat) * vLat + (a.coords[1] - oLon) * vLon) / vLenSq;
    const projB = ((b.coords[0] - oLat) * vLat + (b.coords[1] - oLon) * vLon) / vLenSq;
    if (Math.abs(projA - projB) > 0.03) return projA - projB;
    const distA = haversineRoadEstimateKm(oLat, oLon, a.coords[0], a.coords[1]);
    const distB = haversineRoadEstimateKm(oLat, oLon, b.coords[0], b.coords[1]);
    return distA - distB;
  });
}

export interface CorridorSuggestion {
  name: string;
  tag: string;
  approxFromOriginKm?: number;
}

/**
 * Returns helpful suggested stops along popular Indian corridors
 * (starting with the Golden Triangle Delhi NCR <-> Agra <-> Jaipur).
 */
export function getCorridorStopSuggestions(
  origin: string,
  destination: string,
  existingStops: string[]
): CorridorSuggestion[] {
  const combined = `${origin} ${destination}`.toLowerCase();
  const existing = existingStops.map((s) => s.toLowerCase());
  const isNotAdded = (candidate: string) =>
    !existing.some((e) => e.includes(candidate.toLowerCase().split(" ")[0]));

  if (
    (combined.includes("delhi") || combined.includes("noida") || combined.includes("gurgaon")) &&
    (combined.includes("jaipur") || combined.includes("agra"))
  ) {
    const candidates: CorridorSuggestion[] = [
      { name: "Mathura & Vrindavan", tag: "Heritage", approxFromOriginKm: 180 },
      { name: "Agra & Taj Mahal", tag: "Must-see", approxFromOriginKm: 233 },
      { name: "Fatehpur Sikri", tag: "On-route", approxFromOriginKm: 270 },
      { name: "Bharatpur Bird Sanctuary", tag: "Detour", approxFromOriginKm: 285 },
      { name: "Abhaneri Stepwell", tag: "On-route", approxFromOriginKm: 375 },
    ];
    return candidates.filter((c) => isNotAdded(c.name));
  }

  return [];
}
