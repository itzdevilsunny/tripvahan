"use client";

import React, { useEffect, useState } from "react";
import { Target, Copy, Check } from "lucide-react";
import { Booking } from "@/lib/types";

interface PartnerGrowthPackProps {
  bookings: Booking[];
}

const GOAL_KEY = "tripvahan_partner_goal_v1";

export default function PartnerGrowthPack({ bookings }: PartnerGrowthPackProps) {
  const [goal, setGoal] = useState(100000);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(GOAL_KEY));
      if (Number.isFinite(saved) && saved > 0) setGoal(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateGoal = (val: number) => {
    const clean = Math.max(10000, Math.round(val || 10000));
    setGoal(clean);
    try {
      window.localStorage.setItem(GOAL_KEY, String(clean));
    } catch {
      // ignore storage errors
    }
  };

  const confirmedRevenue = bookings
    .filter((b) => b.journey_status !== "Cancelled")
    .reduce((sum, b) => sum + (Number(b.total_amount) || 0), 0);

  const pct = Math.min(100, Math.round((confirmedRevenue / Math.max(1, goal)) * 100));
  const latestBooking = bookings.find((b) => b.journey_status !== "Cancelled");

  const handleCopyDispatch = (b: Booking) => {
    const text = [
      `DRIVER DISPATCH — #${b.booking_code}`,
      `Route: ${b.circuit_title}`,
      `Date: ${b.start_date || b.pickup_date || "TBD"}`,
      `Vehicle: ${b.vehicle_name} (${b.vehicle_reg})`,
      `Customer: ${b.traveler_name}`,
    ].join("\n");
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(b.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      {/* #10 Monthly Revenue Goal Tracker (real bookings sum) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <Target className="w-4 h-4 text-[#075E54]" />
          Monthly Revenue Target
        </span>
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="text-[#718096]">Goal ₹</span>
          <input
            type="number"
            min={10000}
            step={10000}
            value={goal}
            onChange={(e) => updateGoal(Number(e.target.value))}
            className="w-24 px-2 py-1 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-xs font-semibold text-[#172B2A] text-right focus:outline-none focus:border-[#075E54]"
          />
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[11px]">
          <span className="text-[#475569]">
            Booked: <strong className="text-[#075E54]">₹{confirmedRevenue.toLocaleString("en-IN")}</strong>
          </span>
          <span className="font-bold text-[#075E54]">{pct}%</span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full rounded-full bg-[#075E54] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* #9 Quick Copy Driver Dispatch Card */}
      {latestBooking && (
        <div className="pt-2 border-t border-[#E5EAF0] flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#475569] truncate">
            Latest: <strong>#{latestBooking.booking_code}</strong> · {latestBooking.circuit_title}
          </span>
          <button
            type="button"
            onClick={() => handleCopyDispatch(latestBooking)}
            className="px-2.5 py-1 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            {copiedId === latestBooking.id ? (
              <>
                <Check className="w-3 h-3" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" /> Copy Driver Dispatch
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
