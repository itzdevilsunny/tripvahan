"use client";

import React, { useMemo } from "react";
import { Gauge, CheckCircle2, AlertTriangle } from "lucide-react";
import { computeDayWiseSlab } from "@/lib/fareSplitAndSlab";

interface DayWiseSlabCardProps {
  oneWayDistanceKm: number;
  days: number;
  ratePerKm: number;
  minKmPerDay?: number | null;
  slabSourceLabel?: string;
  isRoundTrip?: boolean;
  vehicleLabel?: string;
}

export default function DayWiseSlabCard({
  oneWayDistanceKm,
  days,
  ratePerKm,
  minKmPerDay = 250,
  slabSourceLabel,
  isRoundTrip = true,
  vehicleLabel,
}: DayWiseSlabCardProps) {
  const slab = useMemo(
    () =>
      computeDayWiseSlab({
        oneWayDistanceKm,
        days,
        ratePerKm,
        minKmPerDay,
        slabSourceLabel,
        isRoundTrip,
      }),
    [oneWayDistanceKm, days, ratePerKm, minKmPerDay, slabSourceLabel, isRoundTrip]
  );

  if (oneWayDistanceKm <= 0) return null;

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54]">
            <Gauge className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172B2A]">
              Day-Wise {slab.minKmPerDay} km/day Slab Check
            </h3>
            <p className="text-[11px] text-[#718096]">
              {slab.days} day{slab.days > 1 ? "s" : ""} · {isRoundTrip ? "Round-trip" : "One-way"}{" "}
              {slab.billableRouteKm} km vs. {slab.minSlabTotalKm} km minimum slab
              {vehicleLabel ? ` · ${vehicleLabel}` : ""}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
            slab.status === "extra_km"
              ? "bg-amber-50 text-amber-800 border border-amber-200"
              : "bg-emerald-50 text-emerald-800 border border-emerald-200"
          }`}
        >
          {slab.status === "extra_km" ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                +{slab.extraKmTotal} extra km (~₹{slab.extraKmExposureInr.toLocaleString("en-IN")})
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Within {slab.minKmPerDay} km/day slab</span>
            </>
          )}
        </span>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
          <span className="text-[10px] text-[#718096] uppercase font-semibold block">Avg / Day</span>
          <span className="font-bold text-[#172B2A]">{slab.avgKmPerDay} km</span>
        </div>
        <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
          <span className="text-[10px] text-[#718096] uppercase font-semibold block">Min Slab</span>
          <span className="font-bold text-[#172B2A]">{slab.minSlabTotalKm} km</span>
        </div>
        <div
          className={`p-2.5 rounded-xl border ${
            slab.status === "extra_km"
              ? "bg-amber-50/70 border-amber-200"
              : "bg-[#F0FAF6] border-[#075E54]/20"
          }`}
        >
          <span className="text-[10px] text-[#718096] uppercase font-semibold block">
            {slab.status === "extra_km" ? "Extra km Exposure" : "Unused Buffer"}
          </span>
          <span
            className={`font-bold ${
              slab.status === "extra_km" ? "text-amber-800" : "text-[#075E54]"
            }`}
          >
            {slab.status === "extra_km"
              ? `+${slab.extraKmTotal} km`
              : `${slab.unusedSlabKm} km`}
          </span>
        </div>
      </div>

      {/* Day-by-day bar grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
        {slab.perDay.slice(0, 9).map((d) => {
          const pct = Math.min(100, Math.round((d.estimatedKm / d.slabKm) * 100));
          return (
            <div
              key={d.day}
              className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-1.5 text-[11px]"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#172B2A]">Day {d.day}</span>
                <span
                  className={`font-bold ${
                    d.status === "extra_km" ? "text-amber-800" : "text-[#075E54]"
                  }`}
                >
                  {d.estimatedKm} / {d.slabKm} km
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    d.status === "extra_km" ? "bg-amber-500" : "bg-[#075E54]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {d.extraKm > 0 && (
                <div className="text-[10px] text-amber-800 font-medium">
                  +{d.extraKm} km above slab (~₹{Math.round(d.extraKm * slab.ratePerKm).toLocaleString("en-IN")})
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[10px] text-[#718096]">
        Calculated from live route distance and {slab.slabSourceLabel} (₹{slab.ratePerKm}/km). Extra km above the {slab.minKmPerDay} km/day commercial slab is billed on actual odometer reading.
      </p>
    </section>
  );
}
