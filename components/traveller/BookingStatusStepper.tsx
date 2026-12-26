"use client";

import React, { useState, useEffect } from "react";
import { Check, Share2, Tag } from "lucide-react";
import { Booking } from "@/lib/types";

interface BookingStatusStepperProps {
  booking: Booking;
}

const STAGES = ["Confirmed", "Driver Assigned", "En Route", "Completed"] as const;

function resolveStageIndex(booking: Booking): number {
  const s = String(booking.journey_status || "").toLowerCase();
  if (s === "completed") return 3;
  if (s === "ongoing") return 2;
  if (s === "dispatched" || Boolean(booking.driver_phone)) return 1;
  return 0;
}

const TAG_KEY_PREFIX = "tripvahan_booking_tag_v1_";

export default function BookingStatusStepper({ booking }: BookingStatusStepperProps) {
  const activeIdx = resolveStageIndex(booking);
  const [costTag, setCostTag] = useState("");
  const [editingTag, setEditingTag] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`${TAG_KEY_PREFIX}${booking.id}`);
      if (saved) setCostTag(saved);
    } catch {
      // ignore storage errors
    }
  }, [booking.id]);

  const handleSaveTag = () => {
    const clean = costTag.trim().slice(0, 40);
    setCostTag(clean);
    setEditingTag(false);
    try {
      if (clean) window.localStorage.setItem(`${TAG_KEY_PREFIX}${booking.id}`, clean);
      else window.localStorage.removeItem(`${TAG_KEY_PREFIX}${booking.id}`);
    } catch {
      // ignore storage errors
    }
  };

  // #7 Read-only safe live status share (never exposes OTPs or payment IDs)
  const handleShareStatus = () => {
    const stageLabel = STAGES[activeIdx];
    const lines = [
      `Tripvahan Live Trip Status: ${stageLabel}`,
      `Route: ${booking.circuit_title}`,
      booking.vehicle_reg ? `Vehicle (Yellow Plate): ${booking.vehicle_reg}` : "",
      booking.operator_name ? `Operator: ${booking.operator_name}` : "",
      booking.driver_phone ? `Driver Phone: ${booking.driver_phone}` : "",
      booking.start_date || booking.pickup_date ? `Date: ${booking.start_date || booking.pickup_date}` : "",
      costTag ? `Department / Tag: ${costTag}` : "",
    ].filter(Boolean);
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener,noreferrer");
  };

  if (String(booking.journey_status || "").toLowerCase() === "cancelled") {
    return null;
  }

  return (
    <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2.5">
      {/* #7 Horizontal Lifecycle Stepper */}
      <div className="grid grid-cols-4 gap-1">
        {STAGES.map((label, idx) => {
          const done = idx <= activeIdx;
          const current = idx === activeIdx;
          return (
            <div key={label} className="flex flex-col items-center text-center gap-1">
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                  done
                    ? current
                      ? "bg-[#075E54] text-white ring-2 ring-[#DDF7ED]"
                      : "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-500"
                }`}
              >
                {done && !current ? <Check className="w-3 h-3" /> : idx + 1}
              </div>
              <span
                className={`text-[9px] sm:text-[10px] leading-tight ${
                  done ? "font-semibold text-[#172B2A]" : "text-[#718096]"
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* #9 Corporate Cost-Center Tag + #7 Share Live Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E5EAF0]">
        {editingTag ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={costTag}
              onChange={(e) => setCostTag(e.target.value)}
              placeholder="e.g. Sales Offsite / Family"
              className="px-2 py-1 rounded-lg border border-[#E5EAF0] bg-white text-[11px] text-[#172B2A] focus:outline-none focus:border-[#075E54] w-36"
            />
            <button
              type="button"
              onClick={handleSaveTag}
              className="px-2 py-1 rounded-lg bg-[#075E54] text-white text-[10px] font-semibold cursor-pointer"
            >
              Save
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditingTag(true)}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#475569] hover:text-[#075E54] cursor-pointer"
          >
            <Tag className="w-3 h-3 text-[#075E54]" />
            <span>{costTag ? `Tag: ${costTag}` : "Add Dept / Purpose tag"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleShareStatus}
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#075E54] hover:underline cursor-pointer"
        >
          <Share2 className="w-3 h-3" />
          Share Live Status
        </button>
      </div>
    </div>
  );
}
