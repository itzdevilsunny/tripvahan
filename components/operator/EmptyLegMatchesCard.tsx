"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Repeat, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface EmptyLegMatch {
  id: string;
  booking_code: string;
  vehicle_name: string;
  vehicle_reg: string;
  return_trip_code: string;
  corridor: string;
  booking_date: string | null;
  return_date: string | null;
  travellers_count: number;
  matched_vehicle_class: string;
  target_budget: number;
}

export default function EmptyLegMatchesCard() {
  const [matches, setMatches] = useState<EmptyLegMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setMatches([]);
        return;
      }
      const res = await fetch("/api/empty-leg-matches", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to load return matches.");
        return;
      }
      setMatches(Array.isArray(json.matches) ? json.matches : []);
    } catch (err: any) {
      setError(err?.message || "Network error loading return matches.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <Repeat className="w-4 h-4 text-[#075E54]" />
          Automated Empty-Leg Return Matches
        </span>
        <button
          type="button"
          onClick={loadMatches}
          disabled={loading}
          className="px-2.5 py-1 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error ? (
        <p className="text-[11px] text-amber-800">{error}</p>
      ) : matches.length === 0 ? (
        <p className="text-[11px] text-[#64748B]">
          No live reverse-corridor matches found right now. Matches appear automatically when open trip requests overlap your active booking return dates (±3 days).
        </p>
      ) : (
        <div className="space-y-1.5">
          {matches.map((m) => (
            <div
              key={m.id}
              className="p-2.5 rounded-xl bg-[#F0FAF6]/70 border border-[#075E54]/20 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <div>
                <span className="font-bold text-[#172B2A] block">
                  {m.corridor} · #{m.return_trip_code}
                </span>
                <span className="text-[10px] text-[#475569]">
                  Pairs with #{m.booking_code} ({m.vehicle_name} · {m.vehicle_reg}) ·{" "}
                  {m.travellers_count} pax · {m.return_date || "Flexible"}
                </span>
              </div>
              <span className="font-bold text-[#075E54]">
                Est. ₹{m.target_budget.toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
