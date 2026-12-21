import { NextResponse } from "next/server";
import {
  PARTNER_RATE_CARDS,
  VehicleRateCard,
  estimatePartnerCost,
  inferVehicleTier,
} from "@/lib/routeUtils";
import { resolveRouteIntelligence, parsePromptWithNlp } from "@/lib/aiTripEngine";

export const dynamic = "force-dynamic";

type AssistantEngine = "groq_live" | "gemini_live" | "structured_guide";

interface AssistantHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface QuickAction {
  label: string;
  tab: "explore" | "plan" | "offers" | "bookings" | "requests" | "partner_hub";
}

interface FleetOptionComparison {
  tier: VehicleRateCard["id"];
  label: string;
  short_label: string;
  max_pax: number;
  max_bags: number;
  rate_per_km: number;
  min_km_per_day: number;
  driver_allowance_per_day: number;
  billable_km: number;
  fuel_and_vehicle: number;
  driver_allowance: number;
  estimated_tolls: number;
  total_estimate: number;
  per_person: number;
  fits_group: boolean;
  within_budget: boolean | null;
  recommended: boolean;
  reason: string;
}

function detectIntent(message: string): "app_help" | "budget_analysis" | "trip_draft" {
  const lower = message.toLowerCase();
  const hasHelpWords =
    /\b(how|explain|what is|guide|help|otp|trip sheet|review|advance|balance|razorpay|payment|cancel|atomic|booking work|navigate|where is|partner rate|compliance|document|admin|notification)\b/.test(
      lower
    );
  const hasRoutePattern =
    /\bfrom\b.+\bto\b|\b(delhi|jaipur|agra|manali|shimla|rishikesh|haridwar|goa|mumbai|pune|bangalore|bengaluru|ooty|udaipur|jodhpur|varanasi|chandigarh|lucknow|hyderabad|chennai|kolkata)\b.+\b(to|→|->)\b|\bgolden triangle\b/.test(
      lower
    );
  const hasBudgetOrFleetWords =
    /\b(budget|quotation|quote|compare|better|which cab|which fleet|which vehicle|sedan|suv|innova|tempo|urbania|coach|rate card|per km|₹|rs\.?|inr|cheapest|afford|under|below|within)\b/.test(
      lower
    );

  if (hasHelpWords && !hasRoutePattern) return "app_help";
  if (hasBudgetOrFleetWords && (hasRoutePattern || !/\b(create|schedule)\b/.test(lower))) {
    return "budget_analysis";
  }
  if (hasRoutePattern || /\b(plan|draft|book|trip|itinerary|days?|people|pax|travellers|bags|luggage)\b/.test(lower)) {
    return "trip_draft";
  }
  return "app_help";
}

function extractBudgetInr(text: string): number {
  const cleaned = text.replace(/,/g, "");
  const kMatch = cleaned.match(
    /(?:₹|rs\.?|inr|under|below|within|budget(?:\s*(?:of|is|:))?)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*k\b/i
  );
  if (kMatch) return Math.round(Number(kMatch[1]) * 1000);
  const match = cleaned.match(
    /(?:₹|rs\.?|inr|under|below|within|budget(?:\s*(?:of|is|:))?)\s*(?:₹|rs\.?|inr)?\s*(\d{4,6})\b/i
  );
  if (match) return Math.round(Number(match[1]));
  return 0;
}

function buildQuickActions(message: string, intent: string): QuickAction[] {
  const lower = message.toLowerCase();
  const actions: QuickAction[] = [];

  if (intent === "trip_draft" || lower.includes("plan") || lower.includes("draft") || lower.includes("golden triangle")) {
    actions.push({ label: "Open Plan Trip", tab: "plan" });
  }
  if (lower.includes("quote") || lower.includes("quotation") || lower.includes("offer") || intent === "budget_analysis") {
    actions.push({ label: "View Cab Offers", tab: "offers" });
  }
  if (lower.includes("book") || lower.includes("otp") || lower.includes("trip sheet") || lower.includes("payment") || lower.includes("review")) {
    actions.push({ label: "Open Bookings", tab: "bookings" });
  }
  if (lower.includes("partner") || lower.includes("rate card") || lower.includes("fleet") || lower.includes("document")) {
    actions.push({ label: "Open Partner Hub", tab: "partner_hub" });
  }
  if (actions.length === 0) {
    actions.push(
      { label: "Explore Circuits", tab: "explore" },
      { label: "Open Plan Trip", tab: "plan" },
      { label: "Open Bookings", tab: "bookings" }
    );
  }
  return actions.slice(0, 3);
}

function buildFleetComparison(params: {
  oneWayKm: number;
  days: number;
  pax: number;
  bags: number;
  budget: number;
  circuitType: string;
}): FleetOptionComparison[] {
  const tierOrder: VehicleRateCard["id"][] = ["sedan", "suv", "tempo", "coach"];
  const recommendedTier = inferVehicleTier(params.pax, params.bags);

  return tierOrder.map((tier) => {
    const card = PARTNER_RATE_CARDS[tier];
    const est = estimatePartnerCost({
      oneWayDistanceKm: Math.max(50, params.oneWayKm),
      duration: `${Math.max(1, params.days)} Days`,
      circuitType: params.circuitType,
      tier,
    });
    const fitsGroup = params.pax <= card.maxPax && params.bags <= card.maxBags;
    const withinBudget = params.budget > 0 ? est.total <= params.budget : null;
    const recommended = tier === recommendedTier;

    let reason = fitsGroup
      ? `Fits ${params.pax} pax & ${params.bags} bags comfortably (up to ${card.maxPax}S / ${card.maxBags} bags).`
      : `Capacity limit (${card.maxPax}S / ${card.maxBags} bags) is tight for ${params.pax} pax / ${params.bags} bags.`;
    if (recommended) {
      reason = `Best match: ${reason}`;
    } else if (withinBudget === false && params.budget > 0) {
      reason += ` Above your ₹${params.budget.toLocaleString("en-IN")} budget by ₹${(est.total - params.budget).toLocaleString("en-IN")}.`;
    }

    return {
      tier,
      label: card.label,
      short_label: card.shortLabel,
      max_pax: card.maxPax,
      max_bags: card.maxBags,
      rate_per_km: card.ratePerKm,
      min_km_per_day: card.minKmPerDay,
      driver_allowance_per_day: card.driverAllowancePerDay,
      billable_km: est.billableKm,
      fuel_and_vehicle: est.fuelAndVehicle,
      driver_allowance: est.driverAllowance,
      estimated_tolls: est.estimatedTolls,
      total_estimate: est.total,
      per_person: Math.round(est.total / Math.max(1, params.pax)),
      fits_group: fitsGroup,
      within_budget: withinBudget,
      recommended,
      reason,
    };
  });
}

function buildStructuredHelpReply(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("otp") || lower.includes("trip sheet")) {
    return [
      "Here is how Tripvahan's **Driver Assignment & OTP Trip Sheet** works:",
      "1. Once a booking is confirmed, the **Fleet Partner** assigns the driver and vehicle in **Partner Hub → Bookings → Driver & Trip Sheet**.",
      "2. Tripvahan generates hashed Start & End verification OTPs (`Assigned → Ongoing → Completed`).",
      "3. The driver enters the **Start OTP** from the traveller at pickup to begin the trip, and the **End OTP** at drop-off to complete it.",
      "4. Verified post-trip reviews automatically unlock only after the trip reaches **Completed**.",
    ].join("\n");
  }
  if (lower.includes("payment") || lower.includes("advance") || lower.includes("balance") || lower.includes("razorpay")) {
    return [
      "Here is how **Advance & Balance Payments** work on Tripvahan:",
      "- Bookings use a **20% advance** to lock the commercial vehicle, with the remaining **80% balance** tracked transparently.",
      "- Travellers can view payment status (`Pending Advance`, `Partially Paid`, `Fully Paid`) inside **Bookings**.",
      "- Payment orders and verification run server-side (no client-side tampering). Note: live Razorpay checkout requires `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` configured on the server.",
    ].join("\n");
  }
  if (lower.includes("rate card") || lower.includes("partner")) {
    return [
      "Here is how **Partner Rate Cards** drive transparent pricing:",
      "- Instead of forcing travellers to guess a target budget, verified fleet partners save their own **₹/km**, **minimum km/day (e.g., 250 km/day)**, **driver bata (₹/day)**, **toll factor**, and **night halt** rates in **Partner Hub → Partner Rate Cards**.",
      "- Custom cards persist in **Supabase PostgreSQL** with RLS so partners only manage their own cards, clearly labeled **`Saved in DB`** vs. **`Default Reference`**.",
    ].join("\n");
  }
  return [
    "I am your **Tripvahan Assistant**. Here is how the marketplace flows end-to-end:",
    "1. **Plan Trip:** Describe your route, stops, dates, passengers & luggage (or pick the **Golden Triangle** preset). Real road distance and leg breakdowns calculate via OpenStreetMap / OSRM.",
    "2. **Cab Offers:** Verified commercial yellow-plate partners submit binding all-inclusive quotes based on rate cards (₹/km + min km/day + driver bata + tolls).",
    "3. **Bookings:** Confirming a quote atomically locks the vehicle, declines competing quotes, and unlocks your **Voucher**, **OTP Trip Sheet**, and **20% Advance / Balance** tracker.",
    "4. **Verified Reviews:** Once the trip is marked **Completed** via End OTP, travellers can submit a verified review.",
    "\nTry asking me to **draft a trip** (e.g. *\"3 days Delhi to Jaipur via Agra for 6 people\"*) or **compare cabs for a budget** (e.g. *\"Best cab for Delhi to Manali 5 days 8 pax budget ₹35000\"*).",
  ].join("\n");
}

async function callGroqAssistant(
  message: string,
  history: AssistantHistoryMessage[],
  contextNote: string,
  apiKey: string
): Promise<string | null> {
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const systemPrompt = `You are the Tripvahan Assistant for an Indian group outstation cab & fleet marketplace.
Be concise, practical, accurate, and beginner-friendly.
Never invent fake fleet operators, fake ratings, fake driver names, or fake bookings.
Tripvahan app structure:
- Tabs: Explore (popular circuits like Golden Triangle), Plan Trip (map, stop ordering, partner-driven fare estimates), Cab Offers (compare quotes), Bookings (vouchers, OTP trip sheet Assigned->Ongoing->Completed, 20% advance/balance payment, post-trip verified reviews unlocked after Completed), Partner Hub (vehicles, compliance docs, Partner Rate Cards stored in Supabase), Admin (verification & admin-only top-bar notification bell).
- Pricing uses fixed commercial rate cards: Sedan ₹13/km (bata ₹400/day), SUV ₹19/km (bata ₹500/day), Tempo Traveller ₹28/km (bata ₹700/day), Coach ₹42/km (bata ₹1000/day), min 250 km/day.
${contextNote}`;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 450,
        messages: [
          { role: "system", content: systemPrompt },
          ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: message },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" && content.trim() ? content.trim() : null;
  } catch {
    return null;
  }
}

async function callGeminiAssistant(
  message: string,
  history: AssistantHistoryMessage[],
  contextNote: string,
  apiKey: string
): Promise<string | null> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const transcript = history
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  const prompt = `You are the Tripvahan Assistant for an Indian group outstation cab marketplace.
Keep replies concise, practical, and honest (never invent fake operators, ratings, or bookings).
Pricing reference: Sedan ₹13/km (₹400/day bata), SUV ₹19/km (₹500/day bata), Tempo Traveller ₹28/km (₹700/day bata), Coach ₹42/km (₹1000/day bata), min 250 km/day.
${contextNote}
${transcript ? `Conversation so far:\n${transcript}\n` : ""}User: ${message}
Assistant:`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 450 },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const message = String(body?.message || "").trim();
    if (!message) {
      return NextResponse.json(
        { error: "Please enter a question or trip description." },
        { status: 400 }
      );
    }
    if (message.length > 1000) {
      return NextResponse.json(
        { error: "Message cannot exceed 1,000 characters." },
        { status: 400 }
      );
    }

    const history: AssistantHistoryMessage[] = Array.isArray(body?.history)
      ? body.history
          .filter(
            (m: any) =>
              m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
          )
          .slice(-8)
      : [];

    const activeCtx = body?.active_trip_context || null;
    const intent = detectIntent(message);
    const quickActions = buildQuickActions(message, intent);

    let draftPlan: any = null;
    let fleetComparison: FleetOptionComparison[] | null = null;
    let contextNote = "";

    if (intent === "trip_draft" || intent === "budget_analysis") {
      const nlp = parsePromptWithNlp(message);
      const isGoldenTriangle = /golden triangle/i.test(message);
      const hasParsedRoute =
        !nlp.needsClarification && nlp.parsedData?.origin && nlp.parsedData?.destination;

      const origin = hasParsedRoute
        ? nlp.parsedData.origin
        : isGoldenTriangle
        ? "New Delhi"
        : String(activeCtx?.origin || "").trim();
      const destination = hasParsedRoute
        ? nlp.parsedData.destination
        : isGoldenTriangle
        ? "Jaipur"
        : String(activeCtx?.destination || "").trim();

      if (origin && destination) {
        const rawStops = isGoldenTriangle
          ? ["Agra & Taj Mahal", "Fatehpur Sikri"]
          : hasParsedRoute
          ? []
          : Array.isArray(activeCtx?.stops)
          ? activeCtx.stops
          : [];

        const paxMatch = message.match(/(\d+)\s*(?:people|pax|travellers|travelers|persons|adults|members)\b/i);
        const daysMatch = message.match(/(\d+)\s*(?:days?|d)\b/i);
        const bagsMatch = message.match(/(\d+)\s*(?:bags?|luggage|suitcases?|trolleys?)\b/i);

        const days = hasParsedRoute
          ? Math.max(1, nlp.parsedData.days_count || 3)
          : daysMatch
          ? Math.max(1, Number(daysMatch[1]))
          : Math.max(1, Number(String(activeCtx?.duration || "").match(/(\d+)\s*day/i)?.[1] || 3));
        const adults = hasParsedRoute
          ? Math.max(1, nlp.parsedData.adults_count || 4)
          : paxMatch
          ? Math.max(1, Number(paxMatch[1]))
          : Math.max(1, Number(activeCtx?.travellers_count || 4));
        const children = hasParsedRoute ? Math.max(0, nlp.parsedData.children_count || 0) : 0;
        const seniors = hasParsedRoute ? Math.max(0, nlp.parsedData.seniors_count || 0) : 0;
        const pax = adults + children + seniors;
        const bags = hasParsedRoute
          ? Math.max(0, nlp.parsedData.luggage_bags ?? pax)
          : bagsMatch
          ? Math.max(0, Number(bagsMatch[1]))
          : pax;
        const budget =
          extractBudgetInr(message) ||
          (hasParsedRoute ? Number(nlp.parsedData.target_budget || 0) : Number(activeCtx?.target_budget || 0));
        const isOneWay = hasParsedRoute ? nlp.parsedData.is_one_way : false;
        const circuitType = isOneWay
          ? "One-Way Outstation"
          : days > 1
          ? "Multi-day circuit"
          : "Round Trip";

        const routeIntel = await resolveRouteIntelligence(origin, destination, isOneWay, rawStops);
        const roundTripKm = routeIntel.distance_km;
        const oneWayKm = isOneWay ? roundTripKm : Math.max(50, Math.round(roundTripKm / 2));

        fleetComparison = buildFleetComparison({
          oneWayKm,
          days,
          pax,
          bags,
          budget,
          circuitType,
        });

        const rec = fleetComparison.find((f) => f.recommended) || fleetComparison[1];
        const nights = Math.max(0, days - 1);
        const durationStr = days > 1 ? `${days} Days, ${nights} Nights` : "1 Day";

        draftPlan = {
          origin,
          destination,
          stops: rawStops.length > 0 ? rawStops : routeIntel.intermediate_stops,
          circuit_type: circuitType,
          duration: durationStr,
          days_count: days,
          distance_km: roundTripKm,
          duration_hours: routeIntel.duration_hours,
          formatted_travel_time: routeIntel.formatted_travel_time,
          travellers_count: pax,
          adults_count: adults,
          children_count: children,
          seniors_count: seniors,
          luggage_bags: bags,
          target_budget: budget > 0 ? budget : rec.total_estimate,
          indicative_budget_min: Math.round((rec.total_estimate * 0.92) / 100) * 100,
          indicative_budget_max: Math.round((rec.total_estimate * 1.1) / 100) * 100,
          matched_vehicle_class: rec.label,
          amenities: ["Dual AC & Reclining Pushback Seats"],
          itinerary_highlights: [
            `Day 1: Pickup from ${origin} → ${(rawStops[0] || routeIntel.intermediate_stops[0] || destination)}`,
            ...(days > 2 ? [`Day 2–${days - 1}: Sightseeing across ${destination} & en-route stops`] : []),
            ...(days > 1 ? [`Day ${days}: Return / drop-off at ${isOneWay ? destination : origin}`] : []),
          ],
          engine: "structured_guide",
          user_facts: { origin, destination, passengers: pax, luggage_bags: bags, budget },
          ai_suggestions: { suggested_stops: rawStops.length > 0 ? rawStops : routeIntel.intermediate_stops },
        };

        contextNote = `Analyzed route: ${origin} → ${destination} (${durationStr}, ${pax} pax, ${bags} bags, ~${roundTripKm} km, ${budget > 0 ? `stated budget ₹${budget}` : "no stated budget"}). Recommended fleet: ${rec.label} at approx ₹${rec.total_estimate} (₹${rec.per_person}/person). Mention this concisely.`;
      }
    }

    // Call Groq primary -> Gemini secondary -> structured guide fallback
    const groqKey = process.env.GROQ_API_KEY || null;
    const geminiKey = process.env.GEMINI_API_KEY || null;
    let reply: string | null = null;
    let engine: AssistantEngine = "structured_guide";

    if (groqKey) {
      reply = await callGroqAssistant(message, history, contextNote, groqKey);
      if (reply) engine = "groq_live";
    }
    if (!reply && geminiKey) {
      reply = await callGeminiAssistant(message, history, contextNote, geminiKey);
      if (reply) engine = "gemini_live";
    }
    if (!reply) {
      if (draftPlan && fleetComparison) {
        const rec = fleetComparison.find((f) => f.recommended) || fleetComparison[1];
        const budgetLine =
          draftPlan.user_facts.budget > 0
            ? rec.within_budget
              ? `It fits **within your ₹${draftPlan.user_facts.budget.toLocaleString("en-IN")} budget**.`
              : `Note: ₹${rec.total_estimate.toLocaleString("en-IN")} is above your ₹${draftPlan.user_facts.budget.toLocaleString("en-IN")} budget — consider fewer days or comparing offers in Cab Offers.`
            : "This estimate uses Tripvahan's default commercial rate cards (₹/km + min 250 km/day + driver bata + estimated tolls).";
        reply = `I drafted **${draftPlan.origin} → ${draftPlan.destination}** (${draftPlan.duration}, ${draftPlan.travellers_count} travellers, ${draftPlan.luggage_bags} bags, ~${draftPlan.distance_km} km).\n\n**Recommended Fleet:** ${rec.label} (~₹${rec.total_estimate.toLocaleString("en-IN")} total · ₹${rec.per_person.toLocaleString("en-IN")}/person). ${budgetLine}\n\nClick **Fill Trip Form** below to load this directly into Plan Trip.`;
      } else {
        reply = buildStructuredHelpReply(message);
      }
    }

    if (draftPlan) {
      draftPlan.engine = engine === "structured_guide" ? "corridor_benchmark" : engine;
    }

    return NextResponse.json({
      success: true,
      intent,
      engine,
      reply,
      draft_plan: draftPlan,
      fleet_comparison: fleetComparison,
      quick_actions: quickActions,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        error: err?.message || "Assistant request failed",
        message: "Tripvahan Assistant encountered an error. Please try again.",
      },
      { status: 500 }
    );
  }
}
