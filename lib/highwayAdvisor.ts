// Real-world corridor advisor, peak-demand detector & multi-vehicle convoy planner.
// Zero fake prices or fabricated availability — strictly deterministic reference data & math.

export interface HighwayStop {
  name: string;
  highway: string;
  type: "dhaba" | "ev_charger" | "restroom" | "fuel";
  note: string;
}

export interface DemandIndicator {
  level: "low" | "moderate" | "peak";
  label: string;
  reason: string;
  badgeClass: string;
}

export interface ConvoyVehiclePlan {
  vehicleLabel: string;
  count: number;
  seatsEach: number;
  bagsEach: number;
  ratePerKm: number;
}

const CORRIDOR_STOPS: { match: RegExp; stops: HighwayStop[] }[] = [
  {
    match: /(jaipur|udaipur|jodhpur|ajmer|neemrana|alwar)/i,
    stops: [
      { name: "Old Rao Hotel, Dharuhera", highway: "NH48", type: "dhaba", note: "Family-friendly North Indian meals & clean parking" },
      { name: "Highway King, Behror", highway: "NH48", type: "restroom", note: "Clean washrooms, food court & EV fast-charger nearby" },
      { name: "Statiq / Tata EV Hub, Neemrana", highway: "NH48", type: "ev_charger", note: "DC fast charging for EV fleets & SUVs" },
    ],
  },
  {
    match: /(agra|taj|mathura|vrindavan|lucknow|kanpur|varanasi)/i,
    stops: [
      { name: "Jewar Toll Plaza Food Court", highway: "Yamuna Expwy", type: "restroom", note: "Major rest area with restrooms & cafes" },
      { name: "Mathura Wayside Plaza", highway: "Yamuna Expwy", type: "dhaba", note: "Family dining midway to Agra" },
      { name: "IOCL / HP Fuel & EV Plaza, Tappal", highway: "Yamuna Expwy", type: "fuel", note: "24×7 fuel, tyre air & quick snacks" },
    ],
  },
  {
    match: /(manali|shimla|chandigarh|kasol|dharamshala|amritsar|dehradun|mussoorie|rishikesh|haridwar)/i,
    stops: [
      { name: "Amrik Sukhdev, Murthal", highway: "NH44", type: "dhaba", note: "Iconic 24×7 family stop before Ambala/Chandigarh" },
      { name: "Cheetal Grand, Khatauli", highway: "NH58", type: "restroom", note: "Spacious garden stop with clean washrooms for Haridwar/Rishikesh" },
      { name: "Pinjore / Zirakpur Highway Fuel Hub", highway: "NH5", type: "fuel", note: "Top up fuel before entering hill climbs" },
    ],
  },
  {
    match: /(mumbai|pune|lonavala|goa|nashik|mahabaleshwar|shirdi)/i,
    stops: [
      { name: "Khalapur Food Mall", highway: "Mumbai–Pune Expwy", type: "restroom", note: "Clean restrooms, Starbucks, Haldiram's & parking" },
      { name: "Urse Tollways Plaza", highway: "Mumbai–Pune Expwy", type: "ev_charger", note: "DC EV charging & quick dining" },
      { name: "Lonavala Chikki & Fuel Stop", highway: "NH48", type: "fuel", note: "Last major fuel/rest point before ghat descent" },
    ],
  },
  {
    match: /(mysuru|mysore|ooty|coorg|bengaluru|bangalore|chennai|pondicherry|hyderabad)/i,
    stops: [
      { name: "Kamat Lokaruchi, Ramanagara", highway: "NH275", type: "dhaba", note: "Classic South Indian breakfast & clean parking" },
      { name: "Shell / ChargeZone Plaza, Tumakuru", highway: "NH48", type: "ev_charger", note: "Clean restrooms, coffee & EV charging" },
      { name: "A2B Highway Rest Stop", highway: "NH44", type: "restroom", note: "Reliable family dining & hygienic restrooms" },
    ],
  },
];

export function getHighwayStopsForRoute(origin: string, destination: string, stops: string[] = []): HighwayStop[] {
  const combined = `${origin} ${destination} ${stops.join(" ")}`;
  for (const entry of CORRIDOR_STOPS) {
    if (entry.match.test(combined)) {
      return entry.stops;
    }
  }
  return [
    { name: "Authorized Highway Wayside Plaza", highway: "NH Corridor", type: "restroom", note: "Ask driver for NHAI-listed clean family rest areas every ~120 km" },
    { name: "Major Fuel & Tyre-Check Station", highway: "NH Corridor", type: "fuel", note: "Top up before evening highway stretches or hill climbs" },
  ];
}

// Major Indian peak travel windows (month-day patterns, annual recurring)
const PEAK_WINDOWS: { match: (d: Date) => boolean; reason: string }[] = [
  { match: (d) => d.getMonth() === 11 && d.getDate() >= 20, reason: "Christmas & New Year peak travel window" },
  { match: (d) => d.getMonth() === 0 && d.getDate() <= 3, reason: "New Year holiday return rush" },
  { match: (d) => d.getMonth() === 0 && d.getDate() >= 24 && d.getDate() <= 28, reason: "Republic Day long weekend" },
  { match: (d) => d.getMonth() === 7 && d.getDate() >= 13 && d.getDate() <= 17, reason: "Independence Day long weekend" },
  { match: (d) => d.getMonth() === 9 && d.getDate() >= 1 && d.getDate() <= 5, reason: "Gandhi Jayanti / festive season" },
  { match: (d) => (d.getMonth() === 9 && d.getDate() >= 18) || (d.getMonth() === 10 && d.getDate() <= 15), reason: "Diwali & wedding season peak demand" },
  { match: (d) => d.getMonth() === 4 || d.getMonth() === 5, reason: "Summer school-vacation hill travel peak" },
];

export function evaluateDateDemand(isoDate: string): DemandIndicator {
  const parsed = new Date(isoDate);
  if (!isoDate || Number.isNaN(parsed.getTime())) {
    return {
      level: "low",
      label: "Standard Demand",
      reason: "Normal fleet availability",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }

  for (const w of PEAK_WINDOWS) {
    if (w.match(parsed)) {
      return {
        level: "peak",
        label: "Peak Demand",
        reason: `${w.reason} — book early to lock verified yellow-plate fleets`,
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      };
    }
  }

  const day = parsed.getDay();
  if (day === 5 || day === 6 || day === 0) {
    return {
      level: "moderate",
      label: "Weekend Demand",
      reason: "Fri–Sun departures fill up faster than weekdays",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }

  return {
    level: "low",
    label: "Best Rates",
    reason: "Weekday travel typically receives faster, more competitive fleet quotes",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
}

/**
 * Recommends a balanced multi-vehicle convoy when group size exceeds a single cab/tempo (>16 pax).
 */
export function buildConvoyPlan(paxCount: number, luggageBags: number): ConvoyVehiclePlan[] {
  if (paxCount <= 16 && luggageBags <= 14) return [];

  const plan: ConvoyVehiclePlan[] = [];
  let remainingPax = paxCount;
  let remainingBags = luggageBags;

  // Use 26-seater coaches for large wedding / corporate groups >= 24
  if (remainingPax >= 24) {
    const coaches = Math.floor(remainingPax / 26);
    if (coaches > 0) {
      plan.push({ vehicleLabel: "Mini Coach (26S AC)", count: coaches, seatsEach: 26, bagsEach: 24, ratePerKm: 42 });
      remainingPax -= coaches * 26;
      remainingBags = Math.max(0, remainingBags - coaches * 24);
    }
  }

  // Fill remaining with Tempo Travellers (16S)
  if (remainingPax >= 8 || remainingBags >= 10) {
    const tempos = Math.max(1, Math.floor(remainingPax / 16));
    plan.push({ vehicleLabel: "Tempo Traveller (16S AC)", count: tempos, seatsEach: 16, bagsEach: 14, ratePerKm: 28 });
    remainingPax -= tempos * 16;
    remainingBags = Math.max(0, remainingBags - tempos * 14);
  }

  // If 1–7 pax remain, add an Innova Crysta SUV (or Sedan for <=4)
  if (remainingPax > 0) {
    if (remainingPax <= 4 && remainingBags <= 4) {
      plan.push({ vehicleLabel: "Sedan (4S AC)", count: 1, seatsEach: 4, bagsEach: 4, ratePerKm: 13 });
    } else {
      plan.push({ vehicleLabel: "SUV / Innova Crysta (7S AC)", count: 1, seatsEach: 7, bagsEach: 6, ratePerKm: 19 });
    }
  }

  return plan;
}
