"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { dataService } from "@/lib/dataService";
import { Booking } from "@/lib/types";

interface QuoteConflictBannerProps {
  startDate?: string;
  endDate?: string;
  vehicleReg?: string;
}

function datesOverlap(aStart?: string, aEnd?: string, bStart?: string, bEnd?: string): boolean {
  if (!aStart || !bStart) return false;
  const s1 = new Date(aStart).getTime();
  const e1 = new Date(aEnd || aStart).getTime();
  const s2 = new Date(bStart).getTime();
  const e2 = new Date(bEnd || bStart).getTime();
  if ([s1, e1, s2, e2].some((t) => Number.isNaN(t))) return false;
  return s1 <= e2 && s2 <= e1;
}

export default function QuoteConflictBanner({
  startDate,
  endDate,
  vehicleReg,
}: QuoteConflictBannerProps) {
  const [conflicts, setConflicts] = useState<Booking[]>([]);

  useEffect(() => {
    let active = true;
    async function check() {
      if (!startDate) {
        setConflicts([]);
        return;
      }
      const list = await dataService.getBookings();
      if (!active) return;
      const matches = list.filter((b) => {
        if (b.journey_status === "Cancelled" || b.journey_status === "Completed") return false;
        const overlaps = datesOverlap(startDate, endDate, b.start_date || b.pickup_date, b.return_date || b.start_date || b.pickup_date);
        if (!overlaps) return false;
        if (!vehicleReg) return true;
        return (b.vehicle_reg || "").toLowerCase() === vehicleReg.toLowerCase();
      });
      setConflicts(matches);
    }
    check();
    return () => {
      active = false;
    };
  }, [startDate, endDate, vehicleReg]);

  if (conflicts.length === 0) return null;

  return (
    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-950 flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
      <div>
        <strong className="block">Schedule Conflict Warning ({conflicts.length})</strong>
        <span className="text-amber-900/90">
          {vehicleReg ? `Vehicle ${vehicleReg}` : "Your fleet"} already has booking{" "}
          <strong>#{conflicts[0].booking_code}</strong> ({conflicts[0].circuit_title}) overlapping{" "}
          {startDate}. Consider selecting another vehicle to avoid double-booking.
        </span>
      </div>
    </div>
  );
}
