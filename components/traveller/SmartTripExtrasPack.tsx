"use client";

import React, { useState } from "react";
import { Leaf, Luggage, Moon, StickyNote, CalendarClock } from "lucide-react";

interface SmartTripExtrasPackProps {
  distanceKm: number;
  totalPax: number;
  totalBags: number;
  pickupTime: string;
  matchedVehicle: string;
  onSelectDurationPreset: (label: string, days: number) => void;
}

const DURATION_PRESETS = [
  { label: "Same Day", days: 1 },
  { label: "2 Days, 1 Night", days: 2 },
  { label: "3 Days, 2 Nights", days: 3 },
  { label: "5 Days, 4 Nights", days: 5 },
  { label: "7 Days, 6 Nights", days: 7 },
];

function getMaxBagsForVehicle(veh: string): number {
  const v = veh.toLowerCase();
  if (v.includes("coach") || v.includes("bus")) return 24;
  if (v.includes("tempo") || v.includes("urbania")) return 14;
  if (v.includes("suv") || v.includes("innova") || v.includes("ertiga")) return 6;
  return 4;
}

function isNightDeparture(pickupTime: string): boolean {
  const match = pickupTime.match(/(\d{1,2}):?(\d{2})?\s*(AM|PM)?/i);
  if (!match) return false;
  let hr = Number(match[1]);
  const ampm = (match[3] || "").toUpperCase();
  if (ampm === "PM" && hr < 12) hr += 12;
  if (ampm === "AM" && hr === 12) hr = 0;
  return hr >= 22 || hr < 5;
}

export default function SmartTripExtrasPack({
  distanceKm,
  totalPax,
  totalBags,
  pickupTime,
  matchedVehicle,
  onSelectDurationPreset,
}: SmartTripExtrasPackProps) {
  const [driverNote, setDriverNote] = useState("");
  const maxBags = getMaxBagsForVehicle(matchedVehicle);
  const luggagePct = Math.min(100, Math.round((totalBags / Math.max(1, maxBags)) * 100));
  const luggageOver = totalBags > maxBags;
  const nightAlert = isNightDeparture(pickupTime);

  // Rough transparent estimate: ~0.18 kg CO2/km for shared vehicle vs ~0.14 kg/km per solo car
  const safeDist = Math.max(0, Number(distanceKm) || 0);
  const safePax = Math.max(1, totalPax);
  const soloCarsNeeded = Math.max(1, Math.ceil(safePax / 2));
  const savedKg =
    safeDist > 0 ? Math.max(0, Math.round(safeDist * (soloCarsNeeded * 0.14 - 0.18))) : 0;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      {/* #3 Quick Trip Duration Presets */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1">
          <CalendarClock className="w-3.5 h-3.5 text-[#075E54]" />
          Quick Duration Presets
        </span>
        <div className="flex flex-wrap gap-1.5">
          {DURATION_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectDurationPreset(p.label, p.days)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F6F7F9] hover:bg-[#DDF7ED] border border-[#E5EAF0] hover:border-[#075E54]/40 text-[#172B2A] cursor-pointer transition-colors"
            >
              {p.days === 1 ? "Same Day" : `${p.days}D / ${p.days - 1}N`}
            </button>
          ))}
        </div>
      </div>

      {/* #2 Luggage Fit Meter */}
      <div className="space-y-1 pt-2 border-t border-[#E5EAF0]">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[#475569] inline-flex items-center gap-1">
            <Luggage className="w-3.5 h-3.5 text-[#075E54]" />
            Luggage Fit ({totalBags} / {maxBags} bags est.)
          </span>
          <span className={`font-semibold ${luggageOver ? "text-amber-700" : "text-[#075E54]"}`}>
            {luggageOver ? "Add Roof Carrier" : "Fits Comfortably"}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              luggageOver ? "bg-amber-500" : "bg-[#075E54]"
            }`}
            style={{ width: `${luggagePct}%` }}
          />
        </div>
      </div>

      {/* #1 Night-Driving Safety Check (conditional) */}
      {nightAlert && (
        <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900 flex items-start gap-2">
          <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
          <span>
            <strong>Night Departure Advisory:</strong> Pickup between 10 PM – 5 AM — share live trip status with family &amp; confirm a rested highway chauffeur.
          </span>
        </div>
      )}

      {/* #4 Eco / Group Pooling Estimate */}
      {savedKg > 0 && safePax >= 3 && (
        <div className="px-3 py-2 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 text-[11px] text-[#075E54] flex items-center gap-2">
          <Leaf className="w-3.5 h-3.5 shrink-0" />
          <span>
            Pooling {safePax} travellers in one cab saves ~<strong>{savedKg} kg CO₂</strong> vs driving {soloCarsNeeded} separate cars.
          </span>
        </div>
      )}

      {/* #5 Quick Notes for Fleet Partner */}
      <div className="pt-2 border-t border-[#E5EAF0] space-y-1">
        <label className="text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1">
          <StickyNote className="w-3.5 h-3.5 text-[#075E54]" />
          Special Note for Fleet Partner (optional)
        </label>
        <input
          type="text"
          value={driverNote}
          onChange={(e) => setDriverNote(e.target.value)}
          placeholder="e.g. Pickup from Gate 2, senior citizens in group, extra legroom..."
          className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F6F7F9] focus:bg-white text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
        />
      </div>
    </div>
  );
}
