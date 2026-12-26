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

export interface KnownPlaceCoords {
  lat: number;
  lon: number;
  display_name: string;
}

const KNOWN_INDIAN_PLACES: Array<{ keys: string[]; place: KnownPlaceCoords }> = [
  { keys: ["new delhi", "delhi", "delhi ncr", "ndls"], place: { lat: 28.6139, lon: 77.209, display_name: "New Delhi, Delhi, India" } },
  { keys: ["gurgaon", "gurugram"], place: { lat: 28.4595, lon: 77.0266, display_name: "Gurugram, Haryana, India" } },
  { keys: ["noida"], place: { lat: 28.5355, lon: 77.391, display_name: "Noida, Uttar Pradesh, India" } },
  { keys: ["agra", "taj mahal", "agra fort", "agra & taj mahal"], place: { lat: 27.1751, lon: 78.0421, display_name: "Agra (Taj Mahal), Uttar Pradesh, India" } },
  { keys: ["fatehpur sikri"], place: { lat: 27.0945, lon: 77.6679, display_name: "Fatehpur Sikri, Uttar Pradesh, India" } },
  { keys: ["mathura", "vrindavan", "mathura & vrindavan"], place: { lat: 27.4924, lon: 77.6737, display_name: "Mathura, Uttar Pradesh, India" } },
  { keys: ["bharatpur", "bharatpur bird sanctuary", "keoladeo"], place: { lat: 27.2152, lon: 77.503, display_name: "Bharatpur, Rajasthan, India" } },
  { keys: ["abhaneri", "abhaneri stepwell", "chand baori"], place: { lat: 27.0074, lon: 76.6063, display_name: "Abhaneri (Chand Baori), Rajasthan, India" } },
  { keys: ["jaipur", "jaipur city", "pink city"], place: { lat: 26.9124, lon: 75.7873, display_name: "Jaipur, Rajasthan, India" } },
  { keys: ["udaipur"], place: { lat: 24.5854, lon: 73.7125, display_name: "Udaipur, Rajasthan, India" } },
  { keys: ["jodhpur"], place: { lat: 26.2389, lon: 73.0243, display_name: "Jodhpur, Rajasthan, India" } },
  { keys: ["ajmer", "pushkar"], place: { lat: 26.4499, lon: 74.6399, display_name: "Ajmer, Rajasthan, India" } },
  { keys: ["ranthambore", "sawai madhopur"], place: { lat: 26.0173, lon: 76.5026, display_name: "Ranthambore, Rajasthan, India" } },
  { keys: ["mumbai"], place: { lat: 19.076, lon: 72.8777, display_name: "Mumbai, Maharashtra, India" } },
  { keys: ["pune"], place: { lat: 18.5204, lon: 73.8567, display_name: "Pune, Maharashtra, India" } },
  { keys: ["bengaluru", "bangalore"], place: { lat: 12.9716, lon: 77.5946, display_name: "Bengaluru, Karnataka, India" } },
  { keys: ["mysuru", "mysore"], place: { lat: 12.2958, lon: 76.6394, display_name: "Mysuru, Karnataka, India" } },
  { keys: ["hyderabad"], place: { lat: 17.385, lon: 78.4867, display_name: "Hyderabad, Telangana, India" } },
  { keys: ["chennai"], place: { lat: 13.0827, lon: 80.2707, display_name: "Chennai, Tamil Nadu, India" } },
  { keys: ["kolkata"], place: { lat: 22.5726, lon: 88.3639, display_name: "Kolkata, West Bengal, India" } },
  { keys: ["ahmedabad"], place: { lat: 23.0225, lon: 72.5714, display_name: "Ahmedabad, Gujarat, India" } },
  { keys: ["goa", "panaji"], place: { lat: 15.4909, lon: 73.8278, display_name: "Panaji, Goa, India" } },
  { keys: ["chandigarh"], place: { lat: 30.7333, lon: 76.7794, display_name: "Chandigarh, India" } },
  { keys: ["shimla"], place: { lat: 31.1048, lon: 77.1734, display_name: "Shimla, Himachal Pradesh, India" } },
  { keys: ["manali"], place: { lat: 32.2432, lon: 77.1892, display_name: "Manali, Himachal Pradesh, India" } },
  { keys: ["rishikesh"], place: { lat: 30.0869, lon: 78.2676, display_name: "Rishikesh, Uttarakhand, India" } },
  { keys: ["haridwar"], place: { lat: 29.9457, lon: 78.1642, display_name: "Haridwar, Uttarakhand, India" } },
  { keys: ["dehradun"], place: { lat: 30.3165, lon: 78.0322, display_name: "Dehradun, Uttarakhand, India" } },
  { keys: ["varanasi", "kashi", "banaras"], place: { lat: 25.3176, lon: 82.9739, display_name: "Varanasi, Uttar Pradesh, India" } },
  { keys: ["lucknow"], place: { lat: 26.8467, lon: 80.9462, display_name: "Lucknow, Uttar Pradesh, India" } },
  { keys: ["amritsar"], place: { lat: 31.634, lon: 74.8723, display_name: "Amritsar, Punjab, India" } },
  { keys: ["kochi", "cochin"], place: { lat: 9.9312, lon: 76.2673, display_name: "Kochi, Kerala, India" } },
];

/**
 * Last-resort coordinate lookup for major Indian metros and popular Golden Triangle /
 * Rajasthan / UP tourist stops when public Nominatim is rate-limited (429) or unreachable.
 */
export function lookupKnownIndianCoords(rawQuery: string): KnownPlaceCoords | null {
  const normalized = String(rawQuery || "")
    .toLowerCase()
    .replace(/,\s*india\b/g, "")
    .replace(/\(.*?\)/g, "")
    .trim();
  if (!normalized) return null;

  for (const entry of KNOWN_INDIAN_PLACES) {
    if (entry.keys.some((k) => normalized === k || normalized.includes(k))) {
      return entry.place;
    }
  }
  return null;
}

const INDIAN_STATES_AND_UTS: Array<{ code: string; name: string; aliases: string[]; fees: Record<VehicleRateCard["id"], number> }> = [
  { code: "DL", name: "Delhi", aliases: ["delhi", "new delhi"], fees: { sedan: 100, suv: 100, tempo: 300, coach: 500 } },
  { code: "UP", name: "Uttar Pradesh", aliases: ["uttar pradesh"], fees: { sedan: 150, suv: 250, tempo: 650, coach: 1200 } },
  { code: "RJ", name: "Rajasthan", aliases: ["rajasthan"], fees: { sedan: 250, suv: 400, tempo: 1100, coach: 1800 } },
  { code: "HR", name: "Haryana", aliases: ["haryana"], fees: { sedan: 100, suv: 150, tempo: 450, coach: 800 } },
  { code: "HP", name: "Himachal Pradesh", aliases: ["himachal pradesh"], fees: { sedan: 300, suv: 450, tempo: 1200, coach: 2000 } },
  { code: "UK", name: "Uttarakhand", aliases: ["uttarakhand", "uttaranchal"], fees: { sedan: 200, suv: 300, tempo: 850, coach: 1500 } },
  { code: "PB", name: "Punjab", aliases: ["punjab"], fees: { sedan: 150, suv: 250, tempo: 700, coach: 1200 } },
  { code: "CH", name: "Chandigarh", aliases: ["chandigarh"], fees: { sedan: 100, suv: 150, tempo: 400, coach: 700 } },
  { code: "MH", name: "Maharashtra", aliases: ["maharashtra"], fees: { sedan: 200, suv: 350, tempo: 900, coach: 1600 } },
  { code: "GA", name: "Goa", aliases: ["goa"], fees: { sedan: 250, suv: 400, tempo: 1000, coach: 1800 } },
  { code: "KA", name: "Karnataka", aliases: ["karnataka"], fees: { sedan: 200, suv: 350, tempo: 950, coach: 1700 } },
  { code: "TN", name: "Tamil Nadu", aliases: ["tamil nadu"], fees: { sedan: 200, suv: 300, tempo: 850, coach: 1500 } },
  { code: "KL", name: "Kerala", aliases: ["kerala"], fees: { sedan: 200, suv: 350, tempo: 900, coach: 1600 } },
  { code: "GJ", name: "Gujarat", aliases: ["gujarat"], fees: { sedan: 180, suv: 280, tempo: 750, coach: 1400 } },
  { code: "MP", name: "Madhya Pradesh", aliases: ["madhya pradesh"], fees: { sedan: 150, suv: 250, tempo: 700, coach: 1300 } },
  { code: "WB", name: "West Bengal", aliases: ["west bengal"], fees: { sedan: 150, suv: 250, tempo: 700, coach: 1200 } },
  { code: "TS", name: "Telangana", aliases: ["telangana"], fees: { sedan: 180, suv: 280, tempo: 750, coach: 1300 } },
  { code: "AP", name: "Andhra Pradesh", aliases: ["andhra pradesh"], fees: { sedan: 180, suv: 280, tempo: 750, coach: 1300 } },
  { code: "JK", name: "Jammu and Kashmir", aliases: ["jammu and kashmir", "jammu & kashmir"], fees: { sedan: 250, suv: 400, tempo: 1100, coach: 1800 } },
];

export interface StatePermitBreakdownItem {
  code: string;
  name: string;
  estimated_fee_inr: number;
}

export interface TollPermitEstimate {
  states_visited: string[];
  crossed_states: string[];
  estimated_fastag_tolls_inr: number;
  estimated_state_permit_inr: number;
  total_tolls_and_permits_inr: number;
  permit_breakdown: StatePermitBreakdownItem[];
}

export function inferIndianStateFromName(displayName: string): { code: string; name: string; fees: Record<VehicleRateCard["id"], number> } | null {
  const lower = String(displayName || "").toLowerCase();
  if (!lower) return null;
  for (const state of INDIAN_STATES_AND_UTS) {
    if (state.aliases.some((alias) => lower.includes(alias))) {
      return state;
    }
  }
  return null;
}

/**
 * Estimates FASTag highway tolls and commercial interstate border entry taxes/permits
 * from resolved route states and vehicle tier.
 * Clearly indicative reference values — final tolls/permits depend on exact plaza & permit type.
 */
export function estimateTollsAndPermits(params: {
  placeDisplayNames: string[];
  oneWayDistanceKm: number;
  isRoundTrip?: boolean;
  tier: VehicleRateCard["id"];
}): TollPermitEstimate {
  const seenCodes = new Set<string>();
  const orderedStates: Array<{ code: string; name: string; fees: Record<VehicleRateCard["id"], number> }> = [];

  for (const raw of params.placeDisplayNames) {
    const matched = inferIndianStateFromName(raw);
    if (matched && !seenCodes.has(matched.code)) {
      seenCodes.add(matched.code);
      orderedStates.push(matched);
    }
  }

  // First state is origin state; subsequent unique states require interstate entry permit/tax
  const crossed = orderedStates.slice(1);
  const permitBreakdown: StatePermitBreakdownItem[] = crossed.map((s) => ({
    code: s.code,
    name: s.name,
    estimated_fee_inr: s.fees[params.tier] ?? 200,
  }));
  const estimatedStatePermitInr = permitBreakdown.reduce((sum, item) => sum + item.estimated_fee_inr, 0);

  const totalKm = params.isRoundTrip ? Math.max(0, params.oneWayDistanceKm) * 2 : Math.max(0, params.oneWayDistanceKm);
  const rateCard = PARTNER_RATE_CARDS[params.tier];
  const estimatedFastagTollsInr = Math.round(totalKm * rateCard.tollFactorPerKm);

  return {
    states_visited: orderedStates.map((s) => s.name),
    crossed_states: crossed.map((s) => s.name),
    estimated_fastag_tolls_inr: estimatedFastagTollsInr,
    estimated_state_permit_inr: estimatedStatePermitInr,
    total_tolls_and_permits_inr: estimatedFastagTollsInr + estimatedStatePermitInr,
    permit_breakdown: permitBreakdown,
  };
}
