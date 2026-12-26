"use client";

import React, { useMemo } from "react";
import { CalendarDays, Car } from "lucide-react";
import { Booking, Vehicle } from "@/lib/types";

interface FleetAvailabilityBoardProps {
  vehicles: Vehicle[];
  bookings: Booking[];
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseBookingDays(duration?: string): number {
  const match = String(duration || "").match(/(\d+)\s*day/i);
  return match ? Math.max(1, Number(match[1])) : 1;
}

export default function FleetAvailabilityBoard({
  vehicles,
  bookings,
}: FleetAvailabilityBoardProps) {
  const days = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Array.from({ length: 14 }, (_, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      return {
        key: toDayKey(d),
        shortDay: d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2),
        dayNum: d.getDate(),
        month: d.toLocaleDateString("en-IN", { month: "short" }),
      };
    });
  }, []);

  const occupancyMap = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) {
      if (b.journey_status === "Cancelled") continue;
      const rawStart = b.pickup_date || b.start_date;
      if (!rawStart) continue;
      const start = new Date(rawStart);
      if (Number.isNaN(start.getTime())) continue;
      start.setHours(0, 0, 0, 0);
      const numDays = parseBookingDays(b.duration);
      const reg = String(b.vehicle_reg || "").toUpperCase().trim();
      for (let i = 0; i < numDays; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        map.set(`${reg}__${toDayKey(d)}`, b);
      }
    }
    return map;
  }, [bookings]);

  if (vehicles.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[#DDF7ED] text-[#075E54]">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#172B2A]">
              Fleet Availability (Next 14 Days)
            </h3>
            <p className="text-[11px] text-[#718096]">
              Computed live from your active confirmed bookings
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-medium text-[#475569]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#DDF7ED] border border-[#075E54]/30" />
            Free
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#075E54]" />
            Booked
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[10px] border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="text-left font-semibold text-[#718096] pr-2 min-w-[130px]">
                Vehicle
              </th>
              {days.map((d) => (
                <th key={d.key} className="text-center font-medium text-[#475569] min-w-[30px]">
                  <div className="text-[9px] text-[#94A3B8]">{d.shortDay}</div>
                  <div className="font-bold text-[#172B2A]">{d.dayNum}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => {
              const reg = String(v.registration_number || "").toUpperCase().trim();
              return (
                <tr key={v.id}>
                  <td className="pr-2 py-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#172B2A] truncate max-w-[150px]">
                      <Car className="w-3 h-3 text-[#075E54] shrink-0" />
                      <span className="truncate">{v.name}</span>
                    </div>
                    <div className="text-[9px] font-mono text-[#718096]">{reg}</div>
                  </td>
                  {days.map((d) => {
                    const booking = occupancyMap.get(`${reg}__${d.key}`);
                    return (
                      <td key={d.key} className="text-center">
                        <div
                          title={
                            booking
                              ? `Booked #${booking.booking_code}: ${booking.circuit_title}`
                              : `Available (${d.dayNum} ${d.month})`
                          }
                          className={`h-6 rounded-md flex items-center justify-center font-bold transition-colors ${
                            booking
                              ? "bg-[#075E54] text-white"
                              : "bg-[#DDF7ED]/70 text-[#075E54] border border-[#075E54]/15"
                          }`}
                        >
                          {booking ? "B" : ""}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
