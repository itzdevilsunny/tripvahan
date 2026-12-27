"use client";

import React, { useEffect, useMemo, useState } from "react";
import EmptyLegDealsPanel from "./EmptyLegDealsPanel";
import PlaceAutocompleteInput from "@/components/common/PlaceAutocompleteInput";
import { useAuth } from "@/lib/authContext";
import { loadUserProfileExtras, PROFILE_EXTRAS_EVENT } from "@/lib/userProfileExtras";
import {
  Compass,
  ArrowRight,
  ShieldCheck,
  Users,
  BadgeCheck,
  IndianRupee,
  Calendar,
  Mountain,
  Landmark,
  HeartHandshake,
  Briefcase,
  Sun,
} from "lucide-react";

interface CircuitItem {
  title: string;
  route: string;
  origin: string;
  destination: string;
  duration: string;
  days: number;
  distanceKm: number;
  budget: number;
  bestTime: string;
  theme: "Heritage" | "Pilgrimage" | "Hills" | "Family" | "Corporate";
  image: string;
  paxRecommendation: string;
}

interface ExploreViewProps {
  onSelectCircuit: (circuit: {
    origin: string;
    destination: string;
    title: string;
    duration: string;
    distanceKm: number;
    budget: number;
  }) => void;
  onOpenAiPlanner?: () => void;
}

const CIRCUITS: CircuitItem[] = [
  {
    title: "Golden Triangle Circuit",
    route: "Delhi NCR → Agra Fort → Jaipur City",
    origin: "New Delhi",
    destination: "Jaipur",
    duration: "3D / 2N",
    days: 3,
    distanceKm: 680,
    budget: 24500,
    bestTime: "Oct – Mar",
    theme: "Heritage",
    image:
      "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80",
    paxRecommendation: "10–14 Pax · Force Urbania",
  },
  {
    title: "Devbhoomi Pilgrimage",
    route: "Delhi NCR → Haridwar → Rishikesh Ghats",
    origin: "New Delhi",
    destination: "Rishikesh",
    duration: "2D / 1N",
    days: 2,
    distanceKm: 520,
    budget: 16500,
    bestTime: "Sep – Apr",
    theme: "Pilgrimage",
    image:
      "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
    paxRecommendation: "6–7 Pax · Innova Crysta",
  },
  {
    title: "Himachal Valley Express",
    route: "Delhi NCR → Chandigarh → Shimla → Manali",
    origin: "New Delhi",
    destination: "Manali",
    duration: "5D / 4N",
    days: 5,
    distanceKm: 1150,
    budget: 42000,
    bestTime: "Apr – Jul",
    theme: "Hills",
    image:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80",
    paxRecommendation: "12–16 Pax · Tempo Traveller AC",
  },
  {
    title: "Mathura & Vrindavan Weekend",
    route: "Delhi NCR → Mathura → Vrindavan Temples",
    origin: "New Delhi",
    destination: "Mathura",
    duration: "2D / 1N",
    days: 2,
    distanceKm: 360,
    budget: 11200,
    bestTime: "Oct – Mar",
    theme: "Pilgrimage",
    image:
      "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=800&q=80",
    paxRecommendation: "4–6 Pax · Sedan / Ertiga",
  },
  {
    title: "Jim Corbett Family Escape",
    route: "Delhi NCR → Moradabad → Ramnagar Reserve",
    origin: "New Delhi",
    destination: "Jim Corbett",
    duration: "3D / 2N",
    days: 3,
    distanceKm: 540,
    budget: 18500,
    bestTime: "Nov – Jun",
    theme: "Family",
    image:
      "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=800&q=80",
    paxRecommendation: "6–7 Pax · Innova Crysta",
  },
  {
    title: "Udaipur & Jodhpur Royal Loop",
    route: "Jaipur → Ajmer → Jodhpur → Udaipur",
    origin: "Jaipur",
    destination: "Udaipur",
    duration: "5D / 4N",
    days: 5,
    distanceKm: 980,
    budget: 36500,
    bestTime: "Oct – Feb",
    theme: "Corporate",
    image:
      "https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=800&q=80",
    paxRecommendation: "12–18 Pax · Urbania / Mini Coach",
  },
];

const THEMES: { id: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "All", label: "All Corridors", icon: Compass },
  { id: "Family", label: "Family", icon: HeartHandshake },
  { id: "Heritage", label: "Heritage", icon: Landmark },
  { id: "Pilgrimage", label: "Pilgrimage", icon: Sun },
  { id: "Hills", label: "Hills", icon: Mountain },
  { id: "Corporate", label: "Corporate / Offsite", icon: Briefcase },
];

const DURATION_BUCKETS = [
  { id: "all", label: "Any Duration" },
  { id: "1-2", label: "1 to 2 Days" },
  { id: "3-4", label: "3 to 4 Days" },
  { id: "5+", label: "5+ Days" },
] as const;

export default function ExploreView({ onSelectCircuit, onOpenAiPlanner }: ExploreViewProps) {
  const { user } = useAuth();
  const [quickOrigin, setQuickOrigin] = useState("");
  const [quickDestination, setQuickDestination] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("tripvahan_recent_searches_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentSearches(parsed.slice(0, 3));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Auto-fill pickup city from user's saved profile address when available
  useEffect(() => {
    if (!user?.id) return;
    const sync = () => {
      const addr = loadUserProfileExtras(user.id).savedAddress || "";
      if (addr && !quickOrigin.trim()) {
        // Extract city cleanly from full street address when comma-separated
        const parts = addr.split(",").map((p) => p.trim()).filter(Boolean);
        const guess = parts.length >= 2 ? parts[parts.length - 2].replace(/\d{6}/g, "").trim() : addr;
        setQuickOrigin(guess || addr);
      }
    };
    sync();
    window.addEventListener(PROFILE_EXTRAS_EVENT, sync);
    return () => window.removeEventListener(PROFILE_EXTRAS_EVENT, sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  const [selectedTheme, setSelectedTheme] = useState<string>("All");
  const [durationBucket, setDurationBucket] = useState<"all" | "1-2" | "3-4" | "5+">("all");

  // Non-intrusive 3-tap guided trip finder (inspired by TravelTriangle intent picker)
  const [finderTheme, setFinderTheme] = useState<CircuitItem["theme"]>("Family");
  const [finderPax, setFinderPax] = useState<"1-4" | "5-7" | "8-14" | "15+">("5-7");
  const [finderDays, setFinderDays] = useState<"1-2" | "3-4" | "5+">("3-4");

  const filteredCircuits = useMemo(() => {
    return CIRCUITS.filter((c) => {
      if (selectedTheme !== "All" && c.theme !== selectedTheme) return false;
      if (durationBucket === "1-2" && c.days > 2) return false;
      if (durationBucket === "3-4" && (c.days < 3 || c.days > 4)) return false;
      if (durationBucket === "5+" && c.days < 5) return false;
      return true;
    });
  }, [selectedTheme, durationBucket]);

  const recommendedCircuit = useMemo(() => {
    const exact = CIRCUITS.find((c) => {
      const themeMatch = c.theme === finderTheme;
      const dayMatch =
        finderDays === "1-2"
          ? c.days <= 2
          : finderDays === "3-4"
          ? c.days >= 3 && c.days <= 4
          : c.days >= 5;
      return themeMatch && dayMatch;
    });
    if (exact) return exact;
    return CIRCUITS.find((c) => c.theme === finderTheme) || CIRCUITS[0];
  }, [finderTheme, finderDays]);

  const recommendedVehicleLabel =
    finderPax === "1-4"
      ? "Executive Sedan"
      : finderPax === "5-7"
      ? "Innova Crysta / SUV"
      : finderPax === "8-14"
      ? "Tempo Traveller / Force Urbania"
      : "AC Mini Coach (26 Seater)";

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const dest = quickDestination.trim();
    if (!dest) {
      onOpenAiPlanner?.();
      return;
    }
    try {
      const next = [dest, ...recentSearches.filter((r) => r.toLowerCase() !== dest.toLowerCase())].slice(0, 3);
      setRecentSearches(next);
      window.localStorage.setItem("tripvahan_recent_searches_v1", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    onSelectCircuit({
      origin: quickOrigin.trim(),
      destination: dest,
      title: quickOrigin.trim() ? `${quickOrigin.trim()} → ${dest}` : dest,
      duration: "3D / 2N",
      distanceKm: 0,
      budget: 0,
    });
  };

  return (
    <div className="max-w-6xl mx-auto pb-24 md:pb-12 px-4 sm:px-6 space-y-8 pt-5">
      {/* Editorial Photo-Backed Hero + Quick Route Search */}
      <section className="relative rounded-3xl overflow-hidden border border-[#E5EAF0]/90 shadow-md bg-[#0B1716]">
        <img
          src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1600&q=80"
          alt="Indian highway road trip"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(7,21,20,0.93) 0%, rgba(10,34,32,0.82) 55%, rgba(7,21,20,0.38) 100%)",
          }}
        />
        <div className="relative z-10 p-6 sm:p-10 md:p-12 space-y-6">
          <div className="max-w-2xl space-y-3 text-white">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200 bg-black/30 border border-white/20 backdrop-blur-xs px-3 py-1 rounded-full">
              Outstation Group Travel · India
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-[2.5rem] font-bold tracking-[-0.025em] leading-[1.12] drop-shadow-sm">
              Compare binding quotes from verified yellow-plate fleet partners.
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-100 leading-relaxed max-w-xl drop-shadow-xs">
              Post your custom route once, compare 3–5 transparent offers side-by-side, and lock your cab with zero surge pricing.
            </p>
          </div>

          {/* Crisp Inline Route Search Bar with Live Place Autocomplete */}
          <form
            onSubmit={handleQuickSearch}
            className="bg-white rounded-2xl p-2 shadow-xl shadow-black/25 border border-white grid grid-cols-1 sm:grid-cols-12 gap-2 max-w-3xl"
          >
            <div className="sm:col-span-4">
              <PlaceAutocompleteInput
                value={quickOrigin}
                onChange={setQuickOrigin}
                placeholder="Pickup city"
                ariaLabel="Pickup city"
                className="w-full pl-9 pr-8 py-3 text-sm font-medium text-[#172B2A] rounded-xl bg-[#F6F7F9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#075E54]/30 transition-colors"
              />
            </div>
            <div className="sm:col-span-5">
              <PlaceAutocompleteInput
                value={quickDestination}
                onChange={setQuickDestination}
                placeholder="Where to? (e.g. Jaipur, Manali, Agra)"
                ariaLabel="Destination city"
                iconClassName="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                className="w-full pl-9 pr-8 py-3 text-sm font-medium text-[#172B2A] rounded-xl bg-[#F6F7F9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#075E54]/30 transition-colors"
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-3 py-3 px-4 rounded-xl bg-[#075E54] hover:bg-[#064e46] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
            >
              <span>Get Quotes</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-200">
              <span className="opacity-80">Recent:</span>
              {recentSearches.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    setQuickDestination(city);
                    onSelectCircuit({
                      origin: quickOrigin.trim(),
                      destination: city,
                      title: quickOrigin.trim() ? `${quickOrigin.trim()} → ${city}` : city,
                      duration: "3D / 2N",
                      distanceKm: 0,
                      budget: 0,
                    });
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white font-medium cursor-pointer transition-colors"
                >
                  {city}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clean Trust Strip */}
        <div className="relative z-10 bg-white/95 backdrop-blur-sm border-t border-[#E5EAF0] px-6 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-0 sm:divide-x sm:divide-[#E5EAF0] text-xs text-[#172B2A]">
          <div className="flex items-center sm:justify-center gap-2 sm:px-3">
            <ShieldCheck className="w-4 h-4 text-[#075E54] shrink-0" />
            <span className="font-semibold">Commercial Yellow-Plate Fleets</span>
          </div>
          <div className="flex items-center sm:justify-center gap-2 sm:px-3">
            <IndianRupee className="w-4 h-4 text-[#075E54] shrink-0" />
            <span className="font-semibold">Partner Rate Cards · Zero Surge</span>
          </div>
          <div className="flex items-center sm:justify-center gap-2 sm:px-3">
            <BadgeCheck className="w-4 h-4 text-[#075E54] shrink-0" />
            <span className="font-semibold">OTP Trip Sheets &amp; 20% Advance</span>
          </div>
        </div>
      </section>

      {/* Theme Pills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-[#172B2A] tracking-tight">
            Explore by Theme &amp; Trip Length
          </h2>
          <span className="text-xs text-[#718096] hidden sm:inline">
            {filteredCircuits.length} verified corridor{filteredCircuits.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {THEMES.map(({ id, label, icon: Icon }) => {
            const active = selectedTheme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedTheme(id)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                  active
                    ? "bg-[#075E54] text-white border-[#075E54] shadow-xs"
                    : "bg-white text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40 hover:text-[#172B2A]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Duration Step Slider (TravelTriangle-inspired) */}
        <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs">
          <div className="relative flex items-center justify-between max-w-2xl mx-auto">
            <div className="absolute left-6 right-6 top-2.5 h-0.5 bg-[#E5EAF0]" />
            {DURATION_BUCKETS.map((b) => {
              const active = durationBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setDurationBucket(b.id)}
                  className="relative z-10 flex flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                      active
                        ? "bg-[#075E54] border-[#075E54] scale-110"
                        : "bg-white border-slate-300 group-hover:border-[#075E54]"
                    }`}
                  >
                    {active && <span className="w-2 h-2 rounded-full bg-white" />}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap transition-colors ${
                      active ? "bg-[#075E54] text-white" : "text-[#475569] group-hover:text-[#075E54]"
                    }`}
                  >
                    {b.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Circuit Cards Grid */}
        {filteredCircuits.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF0] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#172B2A]">No circuits match this filter yet.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedTheme("All");
                setDurationBucket("all");
              }}
              className="text-xs font-semibold text-[#075E54] hover:underline cursor-pointer"
            >
              Show all corridors
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCircuits.map((c) => (
              <article
                key={c.title}
                className="group bg-white rounded-2xl border border-[#E5EAF0] shadow-xs overflow-hidden flex flex-col transition-all hover:shadow-md hover:border-[#075E54]/35"
              >
                <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                  <img
                    src={c.image}
                    alt={c.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="bg-white/95 text-[#172B2A] text-[11px] font-semibold px-2.5 py-0.5 rounded-md shadow-xs">
                      {c.duration}
                    </span>
                    <span className="bg-black/50 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-0.5 rounded-md">
                      {c.theme}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-white text-xs font-medium">
                    <span>{c.distanceKm} km circuit</span>
                    <span className="inline-flex items-center gap-1 bg-black/50 backdrop-blur-xs px-2 py-0.5 rounded-md text-[10px] text-emerald-200">
                      <Calendar className="w-3 h-3" />
                      Best: {c.bestTime}
                    </span>
                  </div>
                </div>

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-[#172B2A] text-base leading-snug">
                      {c.title}
                    </h3>
                    <p className="text-xs text-[#718096]">{c.route}</p>
                    <p className="text-[11px] text-[#075E54] font-medium flex items-center gap-1 pt-0.5">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      {c.paxRecommendation}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E5EAF0]">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#718096] block">
                        Starting from
                      </span>
                      <span className="font-bold text-[#172B2A] text-base">
                        ₹{c.budget.toLocaleString("en-IN")}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectCircuit(c)}
                      className="py-2 px-3.5 bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>Get Quotes</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Non-Intrusive 3-Tap Guided Trip Finder */}
      <section className="bg-white rounded-2xl border border-[#E5EAF0] p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#172B2A] tracking-tight">
            Not sure where to go? Quick 3-Tap Trip Finder
          </h2>
          <p className="text-xs text-[#718096] mt-0.5">
            Pick your trip style, group size, and days to jump straight into a pre-filled quote request.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
              1. Trip Type
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(["Family", "Heritage", "Pilgrimage", "Hills", "Corporate"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFinderTheme(t)}
                  className={`px-2.5 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                    finderTheme === t
                      ? "bg-[#075E54] text-white border-[#075E54]"
                      : "bg-[#F7F8FA] text-[#172B2A] border-[#E5EAF0] hover:border-[#075E54]/40"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
              2. Group Size
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(["1-4", "5-7", "8-14", "15+"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFinderPax(p)}
                  className={`px-2.5 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                    finderPax === p
                      ? "bg-[#075E54] text-white border-[#075E54]"
                      : "bg-[#F7F8FA] text-[#172B2A] border-[#E5EAF0] hover:border-[#075E54]/40"
                  }`}
                >
                  {p} Pax
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
              3. Duration
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(["1-2", "3-4", "5+"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setFinderDays(d)}
                  className={`px-2.5 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                    finderDays === d
                      ? "bg-[#075E54] text-white border-[#075E54]"
                      : "bg-[#F7F8FA] text-[#172B2A] border-[#E5EAF0] hover:border-[#075E54]/40"
                  }`}
                >
                  {d} Days
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#075E54]">
              Suggested Match
            </span>
            <div className="font-bold text-sm text-[#172B2A]">
              {recommendedCircuit.title} ({recommendedCircuit.duration}) · {recommendedVehicleLabel}
            </div>
            <div className="text-[#475569]">
              {recommendedCircuit.route} · Starting from ₹{recommendedCircuit.budget.toLocaleString("en-IN")}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectCircuit(recommendedCircuit)}
            className="shrink-0 py-2.5 px-4 bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Customize &amp; Get Quotes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* #3 One-Way Return / Empty-Leg Corridors */}
      <EmptyLegDealsPanel
        onSelectOneWay={(origin, destination, distanceKm) =>
          onSelectCircuit({
            origin,
            destination,
            distanceKm,
            duration: "1 Day",
            title: `${origin} → ${destination} (One-Way Return)`,
            budget: 0,
          })
        }
      />
    </div>
  );
}
