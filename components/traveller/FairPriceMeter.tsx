"use client";

import React from "react";
import { Gauge, Tag } from "lucide-react";

interface FairPriceMeterProps {
  totalQuote: number;
  distanceKm: number;
  benchmarkTotal: number;
  startDate?: string;
}

export default function FairPriceMeter({
  totalQuote,
  distanceKm,
  benchmarkTotal,
  startDate,
}: FairPriceMeterProps) {
  if (!totalQuote || totalQuote <= 0) return null;
  const safeBench = benchmarkTotal > 0 ? benchmarkTotal : totalQuote;
  const diffPct = Math.round(((totalQuote - safeBench) / safeBench) * 100);
  const effectivePerKm =
    distanceKm > 0 ? Math.round((totalQuote / distanceKm) * 10) / 10 : null;

  const label =
    diffPct <= -5 ? "Great Deal" : diffPct <= 10 ? "Fair Market Price" : "Above Benchmark";
  const barPct = Math.min(100, Math.max(10, 50 + diffPct));
  const color =
    diffPct <= -5 ? "bg-emerald-600" : diffPct <= 10 ? "bg-[#075E54]" : "bg-amber-500";
  const badgeStyle =
    diffPct <= -5
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : diffPct <= 10
      ? "bg-[#F0FAF6] text-[#075E54] border-[#075E54]/20"
      : "bg-amber-50 text-amber-800 border-amber-200";

  const day = startDate ? new Date(startDate).getDay() : -1;
  const isMidWeek = day >= 2 && day <= 4;

  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${badgeStyle}`}>
          <Gauge className="w-3 h-3" />
          {label}
          {effectivePerKm ? ` · ₹${effectivePerKm}/km` : ""}
        </span>
        {isMidWeek && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 font-semibold">
            <Tag className="w-2.5 h-2.5" /> Mid-Week Travel Window
          </span>
        )}
      </div>
      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${barPct}%` }} />
      </div>
    </div>
  );
}
