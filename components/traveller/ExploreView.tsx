"use client";

import React from "react";
import {
  Compass,
  ArrowRight,
  ShieldCheck,
  Users,
  BadgeCheck,
  IndianRupee,
} from "lucide-react";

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

export default function ExploreView({ onSelectCircuit, onOpenAiPlanner }: ExploreViewProps) {
  const circuits = [
    {
      title: "Golden Triangle Circuit",
      route: "Delhi NCR → Agra Fort → Jaipur City",
      origin: "Delhi NCR",
      destination: "Jaipur",
      duration: "3D / 2N",
      distanceKm: 680,
      budget: 24500,
      image:
        "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80",
      paxRecommendation: "10–14 Pax · Force Urbania",
      tag: "Heritage",
    },
    {
      title: "Devbhoomi Pilgrimage",
      route: "Delhi NCR → Haridwar → Rishikesh Ghats",
      origin: "Delhi NCR",
      destination: "Rishikesh",
      duration: "2D / 1N",
      distanceKm: 520,
      budget: 16500,
      image:
        "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
      paxRecommendation: "6–7 Pax · Innova Crysta",
      tag: "Pilgrimage",
    },
    {
      title: "Himachal Valley Express",
      route: "Delhi NCR → Chandigarh → Shimla → Manali",
      origin: "Delhi NCR",
      destination: "Manali",
      duration: "5D / 4N",
      distanceKm: 1150,
      budget: 42000,
      image:
        "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80",
      paxRecommendation: "12–16 Pax · Tempo Traveller AC",
      tag: "Highland",
    },
  ];

  return (
    <div className="max-w-6xl mx-auto pb-24 md:pb-12 px-4 sm:px-6 space-y-8 pt-5">
      {/* Editorial Photo-Backed Marketplace Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-[#E5EAF0] shadow-xs bg-slate-900">
        <img
          src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1600&q=80"
          alt="Indian highway road trip"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="relative z-10 p-6 sm:p-10 md:p-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-xl space-y-3 text-white">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-200">
              Outstation Group Travel · India
            </p>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight leading-tight">
              Book verified commercial cabs with fixed, upfront quotes.
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Share your route once and compare binding offers from registered yellow-plate fleet operators—no surge pricing or hidden extras.
            </p>
          </div>

          {onOpenAiPlanner && (
            <button
              type="button"
              onClick={onOpenAiPlanner}
              className="shrink-0 self-start md:self-auto px-5 py-3 rounded-xl bg-white hover:bg-emerald-50 text-[#075E54] text-sm font-semibold flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>Plan a Custom Trip</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Clean Trust Strip */}
        <div className="relative z-10 bg-white/95 backdrop-blur-xs border-t border-[#E5EAF0] px-6 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#172B2A]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#075E54] shrink-0" />
            <span className="font-medium">Commercial Yellow-Plate Fleets</span>
          </div>
          <div className="flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-[#075E54] shrink-0" />
            <span className="font-medium">Partner Rate Cards · Zero Surge</span>
          </div>
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-[#075E54] shrink-0" />
            <span className="font-medium">OTP Trip Sheets &amp; 20% Advance</span>
          </div>
        </div>
      </section>

      {/* Popular Tourist Circuits */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#172B2A] tracking-tight">
              Popular Outstation Circuits
            </h2>
            <p className="text-xs text-[#718096] mt-0.5">
              Start with a verified route benchmark and customize stops, dates, or group size.
            </p>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#718096]">
            <Compass className="w-3.5 h-3.5 text-[#075E54]" />
            Verified corridors
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {circuits.map((c, i) => (
            <article
              key={i}
              className="group bg-white rounded-2xl border border-[#E5EAF0] shadow-xs overflow-hidden flex flex-col transition-all hover:shadow-md hover:border-[#075E54]/35"
            >
              <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                <img
                  src={c.image}
                  alt={c.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="bg-white/95 text-[#172B2A] text-[11px] font-semibold px-2.5 py-0.5 rounded-md shadow-xs">
                    {c.duration}
                  </span>
                  <span className="bg-black/45 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-0.5 rounded-md">
                    {c.tag}
                  </span>
                </div>
                <div className="absolute bottom-3 left-3.5 right-3.5 text-white text-xs font-medium">
                  {c.distanceKm} km circuit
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
                    <span className="text-[11px] text-[#718096] block">Indicative fare</span>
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
      </section>
    </div>
  );
}
