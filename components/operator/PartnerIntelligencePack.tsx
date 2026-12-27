"use client";

import React from "react";
import { BarChart3, Car, CheckCircle2, IndianRupee } from "lucide-react";
import { Booking, Vehicle } from "@/lib/types";

interface PartnerIntelligencePackProps {
  vehicles: Vehicle[];
  bookings: Booking[];
}

export default function PartnerIntelligencePack({
  vehicles,
  bookings,
}: PartnerIntelligencePackProps) {
  const validBookings = bookings.filter((b) => b.journey_status !== "Cancelled");
  const activeCount = validBookings.filter(
    (b) => b.journey_status !== "Completed"
  ).length;
  const completedCount = validBookings.filter(
    (b) => b.journey_status === "Completed"
  ).length;

  const avgBookingValue =
    validBookings.length > 0
      ? Math.round(
          validBookings.reduce((sum, b) => sum + (Number(b.total_amount) || 0), 0) /
            validBookings.length
        )
      : 0;

  const utilizationPct =
    vehicles.length > 0
      ? Math.min(100, Math.round((activeCount / vehicles.length) * 100))
      : 0;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <div className="bg-white rounded-2xl border border-[#E5EAF0] p-3.5 shadow-xs">
        <div className="flex items-center justify-between text-[11px] text-[#718096]">
          <span>Fleet Utilization</span>
          <Car className="w-3.5 h-3.5 text-[#075E54]" />
        </div>
        <div className="text-lg font-bold text-[#172B2A] mt-1">{utilizationPct}%</div>
        <div className="text-[10px] text-[#718096]">
          {activeCount} active / {vehicles.length} vehicles
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E5EAF0] p-3.5 shadow-xs">
        <div className="flex items-center justify-between text-[11px] text-[#718096]">
          <span>Avg Booking Value</span>
          <IndianRupee className="w-3.5 h-3.5 text-[#075E54]" />
        </div>
        <div className="text-lg font-bold text-[#075E54] mt-1">
          ₹{avgBookingValue.toLocaleString("en-IN")}
        </div>
        <div className="text-[10px] text-[#718096]">
          From {validBookings.length} real booking{validBookings.length === 1 ? "" : "s"}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E5EAF0] p-3.5 shadow-xs">
        <div className="flex items-center justify-between text-[11px] text-[#718096]">
          <span>Completed Trips</span>
          <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54]" />
        </div>
        <div className="text-lg font-bold text-[#172B2A] mt-1">{completedCount}</div>
        <div className="text-[10px] text-[#718096]">Verified history</div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E5EAF0] p-3.5 shadow-xs">
        <div className="flex items-center justify-between text-[11px] text-[#718096]">
          <span>Active Assignments</span>
          <BarChart3 className="w-3.5 h-3.5 text-[#075E54]" />
        </div>
        <div className="text-lg font-bold text-[#172B2A] mt-1">{activeCount}</div>
        <div className="text-[10px] text-[#718096]">Ready for dispatch</div>
      </div>
    </div>
  );
}
