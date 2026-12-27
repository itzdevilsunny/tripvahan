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
type ReplyLanguage = "en" | "hi" | "hinglish";

interface AssistantHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

function detectLanguage(message: string, requested?: string): ReplyLanguage {
  if (requested === "hi" || requested === "hinglish" || requested === "en") {
    return requested;
  }
  if (/[\u0900-\u097F]/.test(message)) {
    return "hi";
  }
  const lower = message.toLowerCase();
  const hinglishHits = (
    lower.match(
      /\b(kaise|kitna|kitne|chahiye|batao|banao|gaadi|gadi|kiraya|sasta|kaunsi|konsi|log|din|raat|mujhe|merko|mera|meri|hum|hamare|jaana|jana|yatra|nahi|kya|hai|hain|tak|se|ke liye|rupaye|budget mein|baje)\b/g
    ) || []
  ).length;
  if (hinglishHits >= 2 || /\b(batao|chahiye|kaunsi|konsi|kitna|kitne|gaadi|gadi|kiraya|sasta)\b/.test(lower)) {
    return "hinglish";
  }
  return "en";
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
    /\b(hotel|hotels|stay|room|rooms|lodge|dharamshala|guest house|accommodation|weather|rain|fog|heat|fuel|petrol|diesel|cng|ev|charging|gps|live location|breadcrumb|invoice|gst|sac|expense|settle|settlement|splitwise|empty leg|return leg|win rate|odometer|calendar|ics|refund|cancellation|how|explain|what is|guide|help|otp|trip sheet|review|advance|balance|razorpay|payment|cancel|atomic|booking work|navigate|where is|partner rate|compliance|document|admin|notification|shortlist|revision|tweak|voucher|sos|safety|driver|kaise|kya hota|samjhao)\b/.test(
      lower
    ) || /(होटल|कमरा|कमरे|रुकने|मौसम|बारिश|कोहरा|पेट्रोल|डीजल|सीएनजी|चार्जिंग|जीपीएस|लोकेशन|इनवॉइस|बिल|खर्च|ओडोमीटर|रिफंड|कैसे|क्या है|ओटीपी|भुगतान|पेमेंट|रिव्यू|ट्रिप शीट|कैंसिल|सहायता|मदद|रेट कार्ड|डॉक्यूमेंट|सुरक्षा|जीएसटी)/.test(message);
  const hasRoutePattern =
    /\bfrom\b.+\bto\b|\b(delhi|jaipur|agra|manali|shimla|rishikesh|haridwar|goa|mumbai|pune|bangalore|bengaluru|ooty|udaipur|jodhpur|varanasi|chandigarh|lucknow|hyderabad|chennai|kolkata|mathura|vrindavan|dehradun|mussoorie|nainital|amritsar|ayodhya|kashi)\b.+\b(to|→|->|tak)\b|\bgolden triangle\b|\bse\b.+\btak\b/.test(
      lower
    ) || /(दिल्ली|जयपुर|आगरा|मनाली|शिमला|हरिद्वार|ऋषिकेश|उदयपुर|जोधपुर|वाराणसी|अयोध्या|मथुरा|वृंदावन|गोवा|मुंबई).+(से|तक|→|->)/.test(message);
  const hasBudgetOrFleetWords =
    /\b(budget|quotation|quote|compare|better|which cab|which fleet|which vehicle|sedan|suv|innova|tempo|urbania|coach|rate card|per km|₹|rs\.?|inr|cheapest|afford|under|below|within|kitna|kitne|kiraya|sasta|kaunsi|konsi|gaadi|gadi)\b/.test(
      lower
    ) || /(बजट|किराया|सस्ता|गाड़ी|कौनसी|कितना|कितने|तुलना|रुपये|कोटेशन)/.test(message);

  if (hasHelpWords && !hasRoutePattern) return "app_help";
  if (hasBudgetOrFleetWords && (hasRoutePattern || !/\b(create|schedule|banao)\b/.test(lower))) {
    return "budget_analysis";
  }
  if (
    hasRoutePattern ||
    /\b(plan|draft|book|trip|itinerary|days?|people|pax|travellers|travelers|bags|luggage|din|log|yatra|banao)\b/.test(lower) ||
    /(प्लान|बनाओ|बुक|यात्रा|दिन|लोग|बैग|सामान|ट्रिप)/.test(message)
  ) {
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

function buildStructuredHelpReply(message: string, lang: ReplyLanguage = "en"): string {
  const lower = message.toLowerCase();

  if (lower.includes("otp") || lower.includes("trip sheet") || message.includes("ओटीपी") || message.includes("ट्रिप शीट")) {
    if (lang === "hi") {
      return [
        "Tripvahan की **ड्राइवर असाइनमेंट और OTP ट्रिप शीट** ऐसे काम करती है:",
        "1. बुकिंग कन्फर्म होते ही **Fleet Partner**, **Partner Hub → Bookings → Driver & Trip Sheet** से ड्राइवर और गाड़ी जोड़ता है।",
        "2. ऐप सुरक्षित **Start OTP** और **End OTP** बनाता है (`Assigned → Ongoing → Completed`)।",
        "3. पिकअप पर ड्राइवर **Start OTP** डालकर यात्रा शुरू करता है और ड्रॉप पर **End OTP** डालकर पूरी करता है।",
        "4. यात्रा **Completed** होने के बाद ही वेरिफाइड पोस्ट-ट्रिप रिव्यू अनलॉक होता है।",
      ].join("\n");
    }
    if (lang === "hinglish") {
      return [
        "Tripvahan ki **Driver Assignment & OTP Trip Sheet** aise kaam karti hai:",
        "1. Booking confirm hone ke baad **Fleet Partner** **Partner Hub → Bookings → Driver & Trip Sheet** me driver aur vehicle assign karta hai.",
        "2. System hashed **Start OTP** aur **End OTP** generate karta hai (`Assigned → Ongoing → Completed`).",
        "3. Pickup par driver traveller se **Start OTP** lekar trip start karta hai aur drop par **End OTP** se complete karta hai.",
        "4. Trip **Completed** hone ke baad hi verified review unlock hota hai.",
      ].join("\n");
    }
    return [
      "Here is how Tripvahan's **Driver Assignment & OTP Trip Sheet** works:",
      "1. Once a booking is confirmed, the **Fleet Partner** assigns the driver and vehicle in **Partner Hub → Bookings → Driver & Trip Sheet**.",
      "2. Tripvahan generates hashed Start & End verification OTPs (`Assigned → Ongoing → Completed`).",
      "3. The driver enters the **Start OTP** from the traveller at pickup to begin the trip, and the **End OTP** at drop-off to complete it.",
      "4. Verified post-trip reviews automatically unlock only after the trip reaches **Completed**.",
    ].join("\n");
  }
  if (
    lower.includes("payment") ||
    lower.includes("advance") ||
    lower.includes("balance") ||
    lower.includes("razorpay") ||
    message.includes("पेमेंट") ||
    message.includes("भुगतान")
  ) {
    if (lang === "hi") {
      return [
        "Tripvahan पर **20% एडवांस और 80% बैलेंस पेमेंट** ऐसे काम करता है:",
        "- कमर्शियल गाड़ी लॉक करने के लिए **20% एडवांस** लिया जाता है और बाकी **80% बैलेंस** साफ-साफ ट्रैक होता है।",
        "- आप **Bookings** टैब में पेमेंट स्टेटस (`Pending Advance`, `Partially Paid`, `Fully Paid`) देख सकते हैं।",
        "- सभी पेमेंट ऑर्डर और वेरिफिकेशन सर्वर-साइड सुरक्षित होते हैं।",
      ].join("\n");
    }
    if (lang === "hinglish") {
      return [
        "Tripvahan par **20% Advance & 80% Balance Payment** aise kaam karta hai:",
        "- Commercial vehicle lock karne ke liye **20% advance** aur baaki **80% balance** transparently track hota hai.",
        "- **Bookings** tab me aap payment status (`Pending Advance`, `Partially Paid`, `Fully Paid`) dekh sakte ho.",
        "- Saari payment verification server-side secure hoti hai.",
      ].join("\n");
    }
    return [
      "Here is how **Advance & Balance Payments** work on Tripvahan:",
      "- Bookings use a **20% advance** to lock the commercial vehicle, with the remaining **80% balance** tracked transparently.",
      "- Travellers can view payment status (`Pending Advance`, `Partially Paid`, `Fully Paid`) inside **Bookings**.",
      "- Payment orders and verification run server-side (no client-side tampering). Note: live Razorpay checkout requires `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` configured on the server.",
    ].join("\n");
  }
  if (
    lower.includes("hotel") ||
    lower.includes("stay") ||
    lower.includes("room") ||
    lower.includes("lodge") ||
    lower.includes("dharamshala") ||
    lower.includes("guest house") ||
    lower.includes("accommodation") ||
    message.includes("होटल") ||
    message.includes("कमरा") ||
    message.includes("रुकने")
  ) {
    const paxMatch = lower.match(/(\d{1,2})\s*(?:people|pax|persons|travellers|travelers|log|लोग)/i);
    const pax = paxMatch ? Math.max(1, Number(paxMatch[1])) : 4;
    const rooms = Math.max(1, Math.ceil(pax / 2));
    const budget = extractBudgetInr(message) || 1500;
    const locMatch = message.match(/(?:near|in|at|around|paas|mein|me|के पास|में)\s+([A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F\s,&-]{2,35}?)(?=\s+(?:under|below|within|for|budget|mein|me|ke|tak|₹|rs\.?|\d)|[?.!,]|$)/i);
    const place = locMatch?.[1]?.trim() || "your destination";
    const tier = budget <= 1800 ? "budget hotels" : budget <= 4000 ? "mid-range hotels" : "hotels";
    const mapsQuery = `${tier} near ${place} under ${budget} INR ${rooms} ${rooms === 1 ? "room" : "rooms"}`;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;
    const estNight = rooms * budget;

    if (lang === "hi") {
      return [
        `**${place}** के पास बजट होटल खोज (${pax} लोगों के लिए **${rooms} कमरे**, अधिकतम **₹${budget.toLocaleString("en-IN")}/रात**):`,
        `- 1 रात का अनुमानित खर्च: **₹${estNight.toLocaleString("en-IN")}** (लगभग ₹${Math.round(estNight / pax).toLocaleString("en-IN")}/व्यक्ति)`,
        `- असली लाइव लिस्टिंग और कीमत देखने के लिए नीचे क्लिक करें:`,
        mapsUrl,
        `- टिप: **Plan Trip → Nearby Budget Hotels Helper** से आप स्टे खर्च को **Cab + Stay Group Fare Split** में भी जोड़ सकते हैं।`,
      ].join("\n");
    }
    if (lang === "hinglish") {
      return [
        `**${place}** ke paas budget hotels (${pax} log ke liye **${rooms} rooms**, max **₹${budget.toLocaleString("en-IN")}/night**):`,
        `- 1 night estimated stay: **₹${estNight.toLocaleString("en-IN")}** (approx ₹${Math.round(estNight / pax).toLocaleString("en-IN")}/person)`,
        `- Live hotel names & rates dekhne ke liye Google Maps kholo:`,
        mapsUrl,
        `- Tip: **Plan Trip → Nearby Budget Hotels Helper** me jaakar **Cab + Stay** split ek saath calculate kar sakte ho.`,
      ].join("\n");
    }
    return [
      `Budget stay guide near **${place}** (${pax} travellers → **${rooms} ${rooms === 1 ? "room" : "rooms"}**, max **₹${budget.toLocaleString("en-IN")}/night**):`,
      `- Estimated 1-night stay total: **₹${estNight.toLocaleString("en-IN")}** (~₹${Math.round(estNight / pax).toLocaleString("en-IN")}/person)`,
      `- Open live listings & real room rates on Google Maps:`,
      mapsUrl,
      `- Tip: Use **Plan Trip → Nearby Budget Hotels Helper** to include stay costs inside your **Cab + Stay Group Fare Split**.`,
    ].join("\n");
  }
  if (
    lower.includes("profile") ||
    lower.includes("dp") ||
    lower.includes("avatar") ||
    lower.includes("address") ||
    lower.includes("location") ||
    lower.includes("draft") ||
    message.includes("प्रोफाइल") ||
    message.includes("पता")
  ) {
    if (lang === "hi") {
      return [
        "**My Profile** (ऊपर दाईं ओर आपके नाम/DP पर क्लिक करें):",
        "- अपनी **Profile DP** (फ़ोटो) अपलोड या हटाएं।",
        "- वैकल्पिक **Contact Number** और **Saved Address** जोड़ें — **Use Live Location** दबाते ही पूरा स्ट्रीट एड्रेस और Google Maps लिंक जुड़ जाता है।",
        "- यहीं आपके **Saved Trip Drafts**, **GST Billing**, और नीचे **Log Out** बटन मिलता है।",
      ].join("\n");
    }
    if (lang === "hinglish") {
      return [
        "**My Profile** (top right me apne naam/DP par click karo):",
        "- Apni **Profile DP** upload ya remove kar sakte ho.",
        "- Optional **Contact Number** aur **Saved Address** add karo — **Use Live Location** dabate hi exact Plus Code + street address aur Google Maps link save ho jata hai.",
        "- Yahin par **Saved Trip Drafts**, **GST Billing**, aur bottom me **Log Out** button milta hai.",
      ].join("\n");
    }
    return [
      "Inside **My Profile** (click your avatar pill in the top right after signing in):",
      "- Upload or remove your circular **Profile DP**.",
      "- Save an optional **Contact Number** and **Saved Address** — click **Use Live Location** to auto-fill your exact Plus Code + full street address with a direct **Open in Google Maps** pin.",
      "- Access your **Saved Trip Drafts**, collapsible **GST Billing Profile**, and bottom **Log Out** button.",
    ].join("\n");
  }
  if (
    lower.includes("sos") ||
    lower.includes("safety") ||
    lower.includes("emergency") ||
    lower.includes("women") ||
    lower.includes("112") ||
    lower.includes("1091") ||
    message.includes("सुरक्षा")
  ) {
    if (lang === "hi") {
      return [
        "**Safety & SOS (Bookings टैब में):**",
        "- एक क्लिक में **WhatsApp Share** या **Copy Safety Details** से गाड़ी का येलो-प्लेट नंबर, ड्राइवर का नाम/फ़ोन और पूरा रूट परिवार को भेजें।",
        "- सीधे कॉल बटन: **Emergency `112`** और **Women Helpline `1091`**।",
      ].join("\n");
    }
    return [
      "**Family & Women Safety / SOS** is built into active bookings inside **Bookings**:",
      "- One-tap **WhatsApp Share** or **Copy Safety Details** sends the yellow-plate number, driver name & phone, and route (never exposing OTPs or payment IDs).",
      "- Direct emergency dial buttons for **Emergency `112`** and **Women Helpline `1091`**.",
    ].join("\n");
  }
  if (lower.includes("invoice") || lower.includes("gst") || lower.includes("sac") || message.includes("इनवॉइस") || message.includes("जीएसटी") || message.includes("बिल")) {
    return lang === "hi"
      ? [
          "**Sequential GST Invoice PDF (Bookings टैब में):**",
          "- हर कन्फर्म/कम्प्लीट बुकिंग पर **GST Invoice PDF** बटन दबाते ही परमाणु क्रम संख्या (जैसे `TV/2026-27/0001`) वाला असली PDF डाउनलोड होता है।",
          "- इसमें **SAC `996412`**, टैक्सेबल राशि और **CGST 2.5% + SGST 2.5% (कुल 5% GST)** का स्पष्ट विवरण होता है।",
        ].join("\n")
      : [
          "**Sequential GST Invoice PDFs** are available on every confirmed/completed booking inside **Bookings**:",
          "- Click **GST Invoice PDF** to generate and download a real PDF with an atomic sequential invoice number (e.g., `TV/2026-27/0001`).",
          "- Includes **SAC `996412`**, taxable fare breakdown, and **CGST 2.5% + SGST 2.5% (5% GST)**.",
        ].join("\n");
  }
  if (lower.includes("gps") || lower.includes("live location") || lower.includes("breadcrumb") || message.includes("जीपीएस") || message.includes("लोकेशन")) {
    return lang === "hi"
      ? [
          "**Live Driver GPS Tracking:**",
          "- यात्रा के दौरान ड्राइवर **Trip Sheet → Live Driver GPS Sharing** से `Start Live` या `Ping Now` दबाकर असली लोकेशन शेयर कर सकता है।",
          "- यात्री को **Bookings → Live Driver Location** कार्ड में ताज़ा समय, स्पीड, **Open Pin (Google Maps)** और **WhatsApp Share** मिलता है।",
        ].join("\n")
      : [
          "**Live Driver GPS Breadcrumbs** connect the driver and traveller in real time:",
          "- During an active trip, the driver enables **Start Live** or clicks **Ping Now** inside the **Trip Sheet** (`EN / हिंदी`).",
          "- Travellers see the latest coordinate, timestamp, speed, **Open Pin (Google Maps)**, and **Share** inside **Bookings → Live Driver Location**.",
        ].join("\n");
  }
  if (lower.includes("weather") || lower.includes("rain") || lower.includes("fog") || lower.includes("fuel") || lower.includes("cng") || lower.includes("ev") || lower.includes("charging") || message.includes("मौसम") || message.includes("पेट्रोल") || message.includes("सीएनजी")) {
    return lang === "hi"
      ? [
          "**Plan Trip** में रूट डालते ही आपको दो लाइव हाइवे टूल्स मिलते हैं:",
          "- **Live Route Weather (Open-Meteo):** बारिश, कोहरा, तेज गर्मी और हवा की असली चेतावनी।",
          "- **Highway Fuel / CNG / EV Stops (OpenStreetMap):** `All`, `Petrol/Diesel`, `CNG`, `EV` फ़िल्टर, Google Maps दिशा और `+ Add Stop` बटन।",
        ].join("\n")
      : [
          "Inside **Plan Trip**, enter your origin and destination to use two live highway tools:",
          "- **Live Route Weather (Open-Meteo):** Real current weather & alerts (heavy rain, fog, extreme heat, wind, mountain cold) for your waypoints.",
          "- **Highway Fuel, CNG & EV Stops (OpenStreetMap Overpass):** Filter by `All`, `Petrol/Diesel`, `CNG`, or `EV`, open Google Maps directions, or click `+` to add as a stop.",
        ].join("\n");
  }
  if (lower.includes("expense") || lower.includes("settle") || lower.includes("splitwise") || message.includes("खर्च")) {
    return lang === "hi"
      ? [
          "**Group Expense Settlement (Bookings टैब में):**",
          "- ग्रुप के साझा खर्च (टोल, खाना, फ्यूल) Supabase में सुरक्षित करें — ऐप अपने आप न्यूनतम **`From → To: ₹Amount`** ट्रांसफर निकालता है।",
          "- एक क्लिक में **Copy** या **WhatsApp** पर सेटलमेंट लिस्ट भेजें।",
        ].join("\n")
      : [
          "**Group Expense Settlement** is available inside every active booking under **Bookings**:",
          "- Log shared group expenses (tolls, meals, fuel) with payer and participants — saved in Supabase.",
          "- Automatically computes the **minimum number of `From → To: ₹Amount` transfers** to settle up, with **Copy** and **WhatsApp** share.",
        ].join("\n");
  }
  if (lower.includes("empty leg") || lower.includes("return leg") || lower.includes("win rate") || lower.includes("odometer")) {
    return [
      "Here are Tripvahan's latest **Partner & Operations** tools:",
      "- **Empty-Leg Return Matches** (`Partner Hub`): automatically pairs active bookings with open reverse-corridor trip requests (`±3 days`).",
      "- **Quote Win-Rate Analytics** (`Partner Hub`): real submitted, won, pending quotes, Win Rate `%`, and category breakdown.",
      "- **Odometer Photo Upload** (`Trip Sheet`, `EN / हिंदी`): upload Start & End odometer photos (`≤ 5 MB`) stored in Supabase Storage.",
    ].join("\n");
  }
  if (lower.includes("rate card") || lower.includes("partner") || message.includes("रेट कार्ड")) {
    return [
      lang === "hi"
        ? "Tripvahan में **Partner Rate Cards** से पारदर्शी किराया तय होता है:"
        : "Here is how **Partner Rate Cards** drive transparent pricing:",
      "- Verified fleet partners save their own **₹/km**, **minimum km/day (250 km/day)**, **driver bata (₹/day)**, **toll factor**, and **night halt** rates in **Partner Hub → Partner Rate Cards**.",
      "- Every saved card stays synced across devices securely for quoting and cost estimates.",
    ].join("\n");
  }
  if (lang === "hi") {
    return [
      "नमस्ते! मैं आपका **Tripvahan Assistant** हूँ। ऐप ऐसे काम करता है:",
      "1. **Plan Trip:** रूट, स्टॉप्स, दिन, यात्री और बैग बताएं — OSRM से असली सड़क दूरी और अनुमानित किराया तुरंत निकलता है।",
      "2. **Cab Offers:** वेरिफाइड येलो-प्लेट पार्टनर्स के कोटेशन की तुलना करें, **Shortlist** करें या **Request Tweak** से बदलाव मांगें।",
      "3. **Bookings:** वाउचर, **EN/हिंदी OTP ट्रिप शीट**, **Safety & SOS** कार्ड और 20% एडवांस / 80% बैलेंस स्टेटस देखें।",
      "4. **Verified Reviews:** यात्रा **Completed** होने के बाद ही असली रिव्यू दिखते और जमा होते हैं।",
      "\nउदाहरण पूछें: *\"3 दिन दिल्ली से जयपुर आगरा होते हुए 6 लोगों के लिए\"* या *\"20000 बजट में कौनसी गाड़ी सही रहेगी?\"*",
    ].join("\n");
  }
  if (lang === "hinglish") {
    return [
      "Hi! Main aapka **Tripvahan Assistant** hoon. App aise kaam karta hai:",
      "1. **Plan Trip:** Route, stops, din, passengers aur bags batao — real road distance (OSRM) aur rate-card fare estimate turant milta hai.",
      "2. **Cab Offers:** Verified yellow-plate partners ke quotes compare karo, **Shortlist** karo ya **Request Tweak** se revision mango.",
      "3. **Bookings:** Voucher, **EN/Hindi OTP Trip Sheet**, **Family Safety & SOS** card aur 20% advance / balance status dekho.",
      "4. **Verified Reviews:** Trip **Completed** hone ke baad hi verified reviews post hote hain.",
      "\nTry karo: *\"3 days Delhi to Jaipur via Agra 6 log budget 20000\"* ya *\"OTP trip sheet kaise kaam karti hai?\"*",
    ].join("\n");
  }
  return [
    "I am your **Tripvahan Assistant**. Here is how the marketplace flows end-to-end:",
    "1. **Plan Trip:** Describe your route, stops, dates, passengers & luggage (or pick the **Golden Triangle** preset). Real road distance and leg breakdowns calculate via OpenStreetMap / OSRM.",
    "2. **Cab Offers:** Verified commercial yellow-plate partners submit binding all-inclusive quotes, which you can **Compare**, **Shortlist**, or ask to tweak via **Request Tweak**.",
    "3. **Bookings:** Confirming a quote atomically locks the vehicle and unlocks your **Voucher**, **EN/हिंदी OTP Trip Sheet**, **Safety & SOS** card, and **20% Advance / Balance** tracker.",
    "4. **Verified Reviews:** Once the trip is marked **Completed** via End OTP, travellers can submit a verified review.",
    "\nTry asking me to **draft a trip** (e.g. *\"3 days Delhi to Jaipur via Agra for 6 people\"*) or **compare cabs for a budget** (e.g. *\"Best cab for Delhi to Manali 5 days 8 pax budget ₹35000\"*).",
  ].join("\n");
}

function languageInstruction(lang: ReplyLanguage): string {
  if (lang === "hi") {
    return "CRITICAL: Reply in natural, friendly Hindi (Devanagari script). Keep numbers, ₹, and Tripvahan feature names clear.";
  }
  if (lang === "hinglish") {
    return "CRITICAL: Reply in friendly, natural Hinglish (Hindi written in Roman script, easy to read for Indian users).";
  }
  return "CRITICAL: Reply in the exact language the user writes in (English, Hindi, Hinglish, Marathi, Gujarati, Tamil, Bengali, Punjabi, etc.). Default to crisp, friendly English if ambiguous.";
}

async function callGroqAssistant(
  message: string,
  history: AssistantHistoryMessage[],
  contextNote: string,
  lang: ReplyLanguage,
  apiKey: string
): Promise<string | null> {
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const systemPrompt = `You are the Tripvahan Assistant — a super helpful, multilingual concierge for Tripvahan, an Indian group outstation cab & commercial fleet marketplace.
${languageInstruction(lang)}
Be concise, warm, practical, accurate, and beginner-friendly.
Never invent fake fleet operators, fake ratings, fake driver names, fake bookings, or fake OTPs.
Complete Tripvahan App Knowledge:
- Explore: Quick inline route search, theme filters (Family, Heritage, Pilgrimage, Hills, Corporate), duration slider, curated Indian outstation circuits, 3-tap Trip Finder, and desktop 'List Your Fleet' button.
- Plan Trip: Interactive Leaflet/OSRM route map, live stop distance ordering, day-wise 250 km/day slab helper, Group Fare Split calculator, Group Share bar (WhatsApp/Clipboard), Printable Group Proposal modal (PDF & WhatsApp), and Save Trip Draft to Settings.
- Cab Offers: Verified yellow-plate partner quotes with expiry countdown, Side-by-Side Quote Comparison Matrix (2–4 quotes), Persistent Shortlist filter ('Shortlisted'), Request Tweak (Quote Revision modal), and Verified Post-Trip Reviews modal (real Supabase /api/reviews).
- Bookings: 5-step progress timeline (Confirmed → Driver Assigned → Ongoing → Completed → Paid & Reviewed), OTP Trip Sheet (bilingual EN/हिंदी), 20% advance & 80% balance tracking, Family & Women Safety SOS Card (WhatsApp share + 112/1091/100/108), tiered cancellation/refund preview (>48h, 24–48h, <24h), One-Click Rebook, and Corporate GST Billing Profile in Settings.
- Partner Hub: Vehicle registration, 5 statutory RTO compliance documents, Supabase-backed Partner Rate Cards (dynamic min_km_per_day slabs), Saved Driver Roster with DL expiry alerts, Quote Templates, Quote Conflict Warning, Earnings & Payout Ledger, Monthly Revenue Target, Fleet Utilization strip, Quote Win-Rate Analytics, and Automated Empty-Leg Return Matches.
- Bookings Advanced: Live Driver GPS Breadcrumbs (watchPosition + Ping Now), Sequential GST Invoice PDFs (SAC 996412, TV/YYYY-YY/0001), Supabase-backed Group Expense Settlement (greedy minimum-transfer math), Start/End Odometer Photo Upload (EN/हिंदी), Add to Calendar (.ics), Share My Ride, EN/हिंदी Printable Summary, and Refund Policy Calculator.
- Plan Trip Live Tools: Open-Meteo Live Route Weather Warnings, OpenStreetMap Overpass Highway Fuel/CNG/EV Stop Lookup, Nearby Budget Hotels Helper (Cab+Stay split), Dynamic min_km_per_day Slab Check, Quick Duration Presets, Luggage Fit Meter, Night-Driving Safety Check, and CO2 Pooling Estimate.
- Admin: Verification console, Marketplace KPI overview strip, expiring-docs filter, and Admin-only top-bar notification bell.
- Reference Rate Cards: Sedan ₹13/km (bata ₹400/day, up to 4 pax), SUV ₹19/km (bata ₹500/day, up to 6 pax), Tempo Traveller ₹28/km (bata ₹700/day, up to 16 pax), Coach ₹42/km (bata ₹1000/day, up to 40 pax), min 250 km/day.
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
  lang: ReplyLanguage,
  apiKey: string
): Promise<string | null> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const transcript = history
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  const prompt = `You are the Tripvahan Assistant for an Indian group outstation cab marketplace.
${languageInstruction(lang)}
Keep replies concise, warm, practical, and honest (never invent fake operators, ratings, bookings, or OTPs).
Features: Explore (search, theme filters, duration slider, 3-tap finder), Plan Trip (OSRM map, stop ordering, 250 km/day slab, fare split, PDF/WhatsApp proposal), Cab Offers (compare matrix, persistent shortlist, Request Tweak revisions, verified reviews), Bookings (5-step timeline, EN/Hindi OTP trip sheet, Safety SOS card, refund preview, one-click rebook, GST billing profile), Partner Hub (vehicles, RTO docs, Supabase rate cards & drivers, earnings CSV ledger, revision inbox), Admin (KPI strip, compliance filter, admin-only notifications).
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
    const requestedLang = typeof body?.language === "string" ? body.language : "auto";
    const detectedLanguage = detectLanguage(message, requestedLang);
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
      reply = await callGroqAssistant(message, history, contextNote, detectedLanguage, groqKey);
      if (reply) engine = "groq_live";
    }
    if (!reply && geminiKey) {
      reply = await callGeminiAssistant(message, history, contextNote, detectedLanguage, geminiKey);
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
        reply = buildStructuredHelpReply(message, detectedLanguage);
      }
    }

    if (draftPlan) {
      draftPlan.engine = engine === "structured_guide" ? "corridor_benchmark" : engine;
    }

    return NextResponse.json({
      success: true,
      intent,
      language: detectedLanguage,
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
