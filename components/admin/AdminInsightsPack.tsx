"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw, Gauge } from "lucide-react";
import { PARTNER_RATE_CARDS } from "@/lib/routeUtils";

export default function AdminInsightsPack() {
  const [supabaseHealth, setSupabaseHealth] = useState<{ status: string; ms: number } | null>(null);
  const [reviewsHealth, setReviewsHealth] = useState<{ status: number; ms: number } | null>(null);
  const [checking, setChecking] = useState(false);

  const runHealthCheck = useCallback(async () => {
    setChecking(true);
    try {
      const t0 = performance.now();
      const sRes = await fetch("/api/supabase-status");
      const sJson = await sRes.json().catch(() => ({}));
      setSupabaseHealth({ status: sJson.status || String(sRes.status), ms: Math.round(performance.now() - t0) });

      const t1 = performance.now();
      const rRes = await fetch("/api/reviews");
      setReviewsHealth({ status: rRes.status, ms: Math.round(performance.now() - t1) });
    } catch {
      setSupabaseHealth({ status: "error", ms: 0 });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    runHealthCheck();
  }, [runHealthCheck]);

  const cards = Object.values(PARTNER_RATE_CARDS);

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3 text-xs">
      {/* #20 Automated Platform Health Check */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <Activity className="w-4 h-4 text-[#075E54]" />
          Live Platform Health
        </span>
        <button
          type="button"
          onClick={runHealthCheck}
          disabled={checking}
          className="px-2.5 py-1 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${checking ? "animate-spin" : ""}`} />
          Re-check
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
          <span className="text-[#718096] block text-[10px]">Supabase Status</span>
          <span className="font-bold text-[#075E54]">
            {supabaseHealth ? `${supabaseHealth.status} · ${supabaseHealth.ms}ms` : "Checking..."}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
          <span className="text-[#718096] block text-[10px]">Reviews API</span>
          <span className="font-bold text-[#075E54]">
            {reviewsHealth ? `HTTP ${reviewsHealth.status} · ${reviewsHealth.ms}ms` : "Checking..."}
          </span>
        </div>
      </div>

      {/* #21 Reference Rate-Card Benchmarks */}
      <div className="pt-2 border-t border-[#E5EAF0] space-y-1.5">
        <span className="font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <Gauge className="w-4 h-4 text-[#075E54]" />
          Commercial Rate-Card Benchmarks (250 km/day base)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
          {cards.map((c) => (
            <div key={c.id} className="p-2 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="font-bold text-[#172B2A] block">{c.shortLabel}</span>
              <span className="text-[#075E54] font-semibold">₹{c.ratePerKm}/km</span>
              <span className="block text-[#718096]">Bata ₹{c.driverAllowancePerDay}/d</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
