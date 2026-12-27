"use client";

import React, { useState } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";

interface QuoteMarginCardProps {
  totalQuote: number;
  driverAllowance: number;
  tollsAmount: number;
  distanceKm: number;
}

export default function QuoteMarginCard({
  totalQuote,
  driverAllowance,
  tollsAmount,
  distanceKm,
}: QuoteMarginCardProps) {
  const [fuelCostPerKm, setFuelCostPerKm] = useState(8);
  const safeDistance = Math.max(0, Number(distanceKm) || 0);
  const estFuel = Math.round(safeDistance * fuelCostPerKm);
  const totalCost = estFuel + Math.max(0, driverAllowance) + Math.max(0, tollsAmount);
  const netProfit = Math.round(totalQuote - totalCost);
  const marginPct = totalQuote > 0 ? Math.round((netProfit / totalQuote) * 100) : 0;
  const healthy = netProfit >= 0;

  return (
    <div
      className={`p-3 rounded-xl border text-[11px] space-y-2 ${
        healthy ? "bg-[#F0FAF6] border-[#075E54]/25" : "bg-rose-50 border-rose-200"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-bold inline-flex items-center gap-1 ${
            healthy ? "text-[#075E54]" : "text-rose-700"
          }`}
        >
          {healthy ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
          Private Partner Margin Estimate
        </span>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            healthy ? "bg-[#DDF7ED] text-[#075E54]" : "bg-rose-100 text-rose-700"
          }`}
        >
          {marginPct}% margin
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[#475569]">
        <span>
          Est. Fuel ({safeDistance} km ×{" "}
          <input
            type="number"
            min={1}
            max={40}
            value={fuelCostPerKm}
            onChange={(e) => setFuelCostPerKm(Math.max(1, Number(e.target.value) || 1))}
            aria-label="Estimated fuel cost per km"
            className="w-11 px-1 py-0.5 rounded border border-[#CBD5E1] bg-white text-[#172B2A] text-center font-semibold"
          />
          /km): ₹{estFuel.toLocaleString("en-IN")}
        </span>
        <span className={`font-bold ${healthy ? "text-[#075E54]" : "text-rose-700"}`}>
          Net: {healthy ? "+" : ""}₹{netProfit.toLocaleString("en-IN")}
        </span>
      </div>
      <p className="text-[10px] text-[#64748B]">
        Only visible to you — never shared with travellers. Helps avoid underbidding.
      </p>
    </div>
  );
}
