"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Users, Layers, Luggage, ArrowLeftRight, Plus, Trash2 } from "lucide-react";

interface SavedMember {
  id: string;
  name: string;
  age: string;
}

interface TripPlanningSuperPackProps {
  distanceKm: number;
  startDate: string;
  destination: string;
  estimatedTotal: number;
  isRoundTrip: boolean;
}

const FESTIVALS: Array<{ date: string; name: string }> = [
  { date: "01-26", name: "Republic Day" },
  { date: "03-14", name: "Holi" },
  { date: "08-15", name: "Independence Day" },
  { date: "10-02", name: "Gandhi Jayanti" },
  { date: "10-20", name: "Diwali Season" },
  { date: "12-25", name: "Christmas / New Year" },
];

const MASTER_KEY = "tripvahan_master_travellers_v1";

function getPackingList(dest: string): string[] {
  const d = dest.toLowerCase();
  if (/manali|shimla|mussoorie|nainital|darjeeling|leh|ladakh|spiti/.test(d)) {
    return ["Thermal wear", "Light jacket", "Motion sickness tabs", "ID proof", "Power bank"];
  }
  if (/goa|kochi|mumbai|pondicherry|beach|kovalam/.test(d)) {
    return ["Sunscreen", "Sunglasses", "Flip-flops", "Light cotton clothes", "ID proof"];
  }
  if (/haridwar|rishikesh|varanasi|ayodhya|tirupati|shirdi|mathura|vrindavan/.test(d)) {
    return ["Modest attire", "Water bottle", "Comfortable footwear", "Cash for temple offerings", "ID proof"];
  }
  return ["Government ID proofs", "Water bottle", "Phone charger & power bank", "Basic first-aid kit", "Snacks"];
}

export default function TripPlanningSuperPack({
  distanceKm,
  startDate,
  destination,
  estimatedTotal,
  isRoundTrip,
}: TripPlanningSuperPackProps) {
  const [members, setMembers] = useState<SavedMember[]>([]);
  const [mName, setMName] = useState("");
  const [mAge, setMAge] = useState("");
  const [convoyAddOn, setConvoyAddOn] = useState("");
  const [packed, setPacked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(MASTER_KEY);
      if (raw) setMembers(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveMembers = (next: SavedMember[]) => {
    setMembers(next);
    try {
      window.localStorage.setItem(MASTER_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const monthDay = (startDate || "").slice(5, 10);
  const festivalMatch = FESTIVALS.find((f) => f.date === monthDay);
  const dayOfWeek = startDate ? new Date(startDate).getDay() : -1;
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6;

  const oneWayEst = isRoundTrip ? Math.round(estimatedTotal * 0.58) : estimatedTotal;
  const roundTripEst = isRoundTrip ? estimatedTotal : Math.round(estimatedTotal * 1.72);
  const packItems = getPackingList(destination);

  return (
    <details className="group bg-white rounded-2xl border border-[#E5EAF0] shadow-xs overflow-hidden">
      <summary className="px-4 py-3 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span>More Planning Tools (Convoy, Master List, Packing &amp; One-Way vs Round)</span>
        <span className="text-[11px] text-[#075E54] group-open:hidden">Show</span>
        <span className="text-[11px] text-[#718096] hidden group-open:inline">Hide</span>
      </summary>

      <div className="p-4 pt-3 border-t border-[#E5EAF0] space-y-4 text-xs">
        {/* #3 Festival / Long-Weekend Demand Alert */}
        {(festivalMatch || isWeekend) && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              <strong>{festivalMatch ? `${festivalMatch.name} Peak Period` : "Weekend Demand"}:</strong>{" "}
              Book early to lock lower yellow-plate quotes before fleet supply tightens.
            </span>
          </div>
        )}

        {/* #4 Return-Trip vs One-Way Side-by-Side Comparison */}
        {distanceKm > 0 && estimatedTotal > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <div className={`p-2.5 rounded-xl border ${!isRoundTrip ? "bg-[#F0FAF6] border-[#075E54]/30" : "bg-[#F7F8FA] border-[#E5EAF0]"}`}>
              <span className="text-[10px] text-[#718096] inline-flex items-center gap-1">
                <ArrowLeftRight className="w-3 h-3" /> One-Way Est.
              </span>
              <span className="block text-sm font-bold text-[#172B2A] mt-0.5">
                ₹{oneWayEst.toLocaleString("en-IN")}
              </span>
            </div>
            <div className={`p-2.5 rounded-xl border ${isRoundTrip ? "bg-[#F0FAF6] border-[#075E54]/30" : "bg-[#F7F8FA] border-[#E5EAF0]"}`}>
              <span className="text-[10px] text-[#718096] inline-flex items-center gap-1">
                <ArrowLeftRight className="w-3 h-3" /> Round-Trip Est.
              </span>
              <span className="block text-sm font-bold text-[#075E54] mt-0.5">
                ₹{roundTripEst.toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        )}

        {/* #1 Multi-Vehicle Convoy Quote Bundle */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-[#075E54]" />
            Multi-Vehicle Convoy Bundle (optional)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {["None", "+1 Sedan", "+1 Innova Crysta", "+1 Tempo 12S"].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setConvoyAddOn(opt === "None" ? "" : opt)}
                className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${
                  (convoyAddOn || "None") === opt
                    ? "bg-[#075E54] text-white border-[#075E54]"
                    : "bg-[#F7F8FA] text-[#475569] border-[#E5EAF0]"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {/* #2 Saved Master Traveller Profiles */}
        <div className="space-y-2 pt-2 border-t border-[#E5EAF0]">
          <span className="text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-[#075E54]" />
            Saved Traveller Master List (Family / Office)
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              placeholder="Name"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
            />
            <input
              type="number"
              min={1}
              max={110}
              value={mAge}
              onChange={(e) => setMAge(e.target.value)}
              placeholder="Age"
              className="w-16 px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!mName.trim()) return;
                saveMembers([...members, { id: `m_${Date.now()}`, name: mName.trim(), age: mAge || "—" }]);
                setMName("");
                setMAge("");
              }}
              className="p-1.5 rounded-lg bg-[#075E54] text-white cursor-pointer"
              aria-label="Add saved traveller"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {members.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0FAF6] border border-[#075E54]/20 text-[11px] text-[#075E54]"
                >
                  {m.name} ({m.age})
                  <button
                    type="button"
                    onClick={() => saveMembers(members.filter((x) => x.id !== m.id))}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* #5 Smart Packing List by Destination */}
        <div className="space-y-1.5 pt-2 border-t border-[#E5EAF0]">
          <span className="text-[11px] font-semibold text-[#475569] inline-flex items-center gap-1">
            <Luggage className="w-3.5 h-3.5 text-[#075E54]" />
            Suggested Packing Checklist {destination ? `(${destination})` : ""}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {packItems.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setPacked((p) => ({ ...p, [item]: !p[item] }))}
                className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${
                  packed[item]
                    ? "bg-[#DDF7ED] text-[#075E54] border-[#075E54]/40 line-through"
                    : "bg-[#F7F8FA] text-[#475569] border-[#E5EAF0]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
}
