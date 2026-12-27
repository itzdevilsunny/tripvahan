"use client";

import React, { useCallback, useEffect, useState } from "react";
import { TrendingUp, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface CategoryRow {
  category: string;
  submitted: number;
  won: number;
}

interface WinRateStats {
  submitted: number;
  won: number;
  pending: number;
  declined: number;
  win_rate_pct: number | null;
  by_category: CategoryRow[];
}

export default function PartnerWinRateCard() {
  const [stats, setStats] = useState<WinRateStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setStats(null);
        return;
      }
      const res = await fetch("/api/partner/win-rate", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to load win-rate analytics.");
        return;
      }
      setStats({
        submitted: Number(json.submitted || 0),
        won: Number(json.won || 0),
        pending: Number(json.pending || 0),
        declined: Number(json.declined || 0),
        win_rate_pct: json.win_rate_pct ?? null,
        by_category: Array.isArray(json.by_category) ? json.by_category : [],
      });
    } catch (err: any) {
      setError(err?.message || "Network error loading win-rate analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-[#075E54]" />
          Quote Win-Rate Analytics (Live)
        </span>
        <button
          type="button"
          onClick={loadStats}
          disabled={loading}
          className="px-2.5 py-1 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error ? (
        <p className="text-[11px] text-amber-800">{error}</p>
      ) : !stats ? (
        <p className="text-[11px] text-[#64748B]">Loading real quote analytics...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="text-base font-bold text-[#172B2A] block">{stats.submitted}</span>
              <span className="text-[10px] text-[#718096]">Submitted</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20">
              <span className="text-base font-bold text-[#075E54] block">{stats.won}</span>
              <span className="text-[10px] text-[#718096]">Won / Booked</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="text-base font-bold text-[#172B2A] block">{stats.pending}</span>
              <span className="text-[10px] text-[#718096]">Pending</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="text-base font-bold text-[#075E54] block">
                {stats.win_rate_pct !== null ? `${stats.win_rate_pct}%` : "—"}
              </span>
              <span className="text-[10px] text-[#718096]">Win Rate</span>
            </div>
          </div>

          {stats.by_category.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-[#E5EAF0]">
              {stats.by_category.slice(0, 4).map((c) => {
                const rate = c.submitted > 0 ? Math.round((c.won / c.submitted) * 100) : 0;
                return (
                  <div
                    key={c.category}
                    className="flex items-center justify-between text-[11px] px-2 py-1 rounded-lg bg-[#F7F8FA]"
                  >
                    <span className="font-medium text-[#172B2A]">{c.category}</span>
                    <span className="text-[#475569]">
                      {c.won}/{c.submitted} won ({rate}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
