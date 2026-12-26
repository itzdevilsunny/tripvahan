"use client";

import React, { useState } from "react";
import { CalendarDays, Plus, Trash2, Share2, Sun, Sunset, Moon } from "lucide-react";

interface DaySlot {
  morning: string;
  afternoon: string;
  evening: string;
}

interface DayItineraryBuilderProps {
  origin: string;
  destination: string;
  stops: string[];
  days: number;
}

export default function DayItineraryBuilder({
  origin,
  destination,
  stops,
  days,
}: DayItineraryBuilderProps) {
  const safeDays = Math.min(Math.max(1, days), 7);
  const [schedule, setSchedule] = useState<DaySlot[]>(() =>
    Array.from({ length: safeDays }, (_, i) => {
      if (i === 0) {
        return {
          morning: `Pickup from ${origin || "Origin"} & depart`,
          afternoon: stops[0] ? `Sightseeing at ${stops[0]}` : "Highway lunch stop & drive",
          evening: i === safeDays - 1 ? `Reach ${destination || "Destination"}` : "Hotel check-in & rest",
        };
      }
      if (i === safeDays - 1) {
        return {
          morning: `Local sightseeing in ${destination || "Destination"}`,
          afternoon: "Lunch & return journey begins",
          evening: `Drop-off at ${origin || "Origin"}`,
        };
      }
      return {
        morning: stops[i] ? `Explore ${stops[i]}` : "Morning sightseeing",
        afternoon: "Local lunch & transfer",
        evening: "Evening leisure & night halt",
      };
    })
  );

  const updateSlot = (dayIdx: number, slot: keyof DaySlot, value: string) => {
    setSchedule((prev) =>
      prev.map((row, idx) => (idx === dayIdx ? { ...row, [slot]: value } : row))
    );
  };

  const addDay = () => {
    if (schedule.length >= 10) return;
    setSchedule((prev) => [
      ...prev,
      { morning: "Morning sightseeing", afternoon: "Lunch & transit", evening: "Night halt" },
    ]);
  };

  const removeDay = (dayIdx: number) => {
    if (schedule.length <= 1) return;
    setSchedule((prev) => prev.filter((_, idx) => idx !== dayIdx));
  };

  const handleShareItinerary = () => {
    const lines = [
      `Tripvahan Day-by-Day Plan: ${origin} → ${destination}`,
      ...schedule.flatMap((d, i) => [
        "",
        `Day ${i + 1}:`,
        `• Morning: ${d.morning || "-"}`,
        `• Afternoon: ${d.afternoon || "-"}`,
        `• Evening: ${d.evening || "-"}`,
      ]),
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener,noreferrer");
  };

  return (
    <details className="group rounded-2xl border border-[#E5EAF0] bg-white overflow-hidden">
      <summary className="px-4 py-3 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5 text-[#075E54]" />
          Day-by-Day Visual Itinerary ({schedule.length} {schedule.length === 1 ? "Day" : "Days"})
        </span>
        <span className="text-[11px] font-medium text-[#075E54] group-open:hidden">Plan</span>
        <span className="text-[11px] font-medium text-[#718096] hidden group-open:inline">Hide</span>
      </summary>
      <div className="p-3.5 pt-2 border-t border-[#E5EAF0] space-y-3">
        {schedule.map((slot, idx) => (
          <div key={idx} className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#075E54]">Day {idx + 1}</span>
              {schedule.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeDay(idx)}
                  aria-label={`Remove Day ${idx + 1}`}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="text-[10px] text-[#475569] space-y-1">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Sun className="w-3 h-3 text-amber-500" /> Morning
                </span>
                <input
                  type="text"
                  value={slot.morning}
                  onChange={(e) => updateSlot(idx, "morning", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-[11px] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
              </label>
              <label className="text-[10px] text-[#475569] space-y-1">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Sunset className="w-3 h-3 text-orange-500" /> Afternoon
                </span>
                <input
                  type="text"
                  value={slot.afternoon}
                  onChange={(e) => updateSlot(idx, "afternoon", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-[11px] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
              </label>
              <label className="text-[10px] text-[#475569] space-y-1">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Moon className="w-3 h-3 text-indigo-500" /> Evening
                </span>
                <input
                  type="text"
                  value={slot.evening}
                  onChange={(e) => updateSlot(idx, "evening", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-[11px] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
              </label>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={addDay}
            disabled={schedule.length >= 10}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Add Day
          </button>
          <button
            type="button"
            onClick={handleShareItinerary}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> Share on WhatsApp
          </button>
        </div>
      </div>
    </details>
  );
}
