"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface DisputeRow {
  id: string;
  booking_id: string;
  booking_code?: string | null;
  category: string;
  description: string;
  status: "open" | "in_review" | "resolved" | "closed";
  admin_notes?: string | null;
  created_at: string;
}

const CATEGORY_LABEL: Record<string, string> = {
  driver_late: "Driver Late",
  wrong_vehicle: "Wrong Vehicle",
  extra_charge: "Extra Charge",
  safety_concern: "Safety Concern",
  other: "Other",
};

export default function AdminDisputesPanel() {
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "in_review" | "resolved">("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadDisputes = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setDisputes([]);
        setLoading(false);
        return;
      }
      const res = await fetch("/api/disputes", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Unable to load disputes.");
        setDisputes([]);
        return;
      }
      setDisputes(Array.isArray(body?.data) ? body.data : []);
    } catch {
      setError("Network error while loading disputes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDisputes();
  }, [loadDisputes]);

  const handleUpdateStatus = async (
    id: string,
    status: "in_review" | "resolved" | "closed"
  ) => {
    setUpdatingId(id);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch("/api/disputes", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id,
          status,
          admin_notes:
            status === "resolved"
              ? "Reviewed and resolved by Tripvahan Admin."
              : status === "in_review"
              ? "Under active review by Tripvahan Admin."
              : "Closed by Admin.",
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Failed to update dispute status.");
        return;
      }
      if (body?.data) {
        setDisputes((prev) => prev.map((d) => (d.id === id ? body.data : d)));
      }
    } catch {
      setError("Network error while updating dispute.");
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered = disputes.filter((d) => (filter === "all" ? true : d.status === filter));
  const openCount = disputes.filter((d) => d.status === "open").length;

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172B2A]">
              Disputes &amp; Issue Desk ({openCount} open)
            </h3>
            <p className="text-[11px] text-[#718096]">
              Review traveller reports submitted via Bookings → Report Issue
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDisputes}
          className="px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] hover:bg-[#DDF7ED] text-[#075E54] text-[11px] font-semibold border border-[#E5EAF0] inline-flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {(["all", "open", "in_review", "resolved"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3 py-1 rounded-full font-semibold border cursor-pointer transition-colors ${
              filter === tab
                ? "bg-[#075E54] text-white border-[#075E54]"
                : "bg-white text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
            }`}
          >
            {tab === "in_review" ? "In Review" : tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-[#718096]">Loading disputes...</div>
      ) : filtered.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#718096] bg-[#F7F8FA] rounded-xl border border-[#E5EAF0]">
          <CheckCircle2 className="w-5 h-5 text-[#075E54] mx-auto mb-1" />
          No {filter === "all" ? "" : `${filter.replace("_", " ")} `}disputes found.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((d) => (
            <div
              key={d.id}
              className="p-3.5 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/60 text-xs space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#172B2A]">
                      {CATEGORY_LABEL[d.category] || d.category}
                    </span>
                    <span className="font-mono text-[10px] text-[#075E54] bg-[#DDF7ED] px-2 py-0.5 rounded-full">
                      #{d.booking_code || d.booking_id.slice(0, 8)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#718096]">
                    {new Date(d.created_at).toLocaleString("en-IN")}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                    d.status === "open"
                      ? "bg-amber-100 text-amber-800"
                      : d.status === "in_review"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-[#DDF7ED] text-[#075E54]"
                  }`}
                >
                  {d.status.replace("_", " ")}
                </span>
              </div>

              <p className="text-[#172B2A] leading-relaxed">{d.description}</p>

              <div className="flex flex-wrap gap-2 pt-1">
                {d.status === "open" && (
                  <button
                    type="button"
                    disabled={updatingId === d.id}
                    onClick={() => handleUpdateStatus(d.id, "in_review")}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E5EAF0] hover:bg-blue-50 text-[#172B2A] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Mark In Review
                  </button>
                )}
                {d.status !== "resolved" && d.status !== "closed" && (
                  <button
                    type="button"
                    disabled={updatingId === d.id}
                    onClick={() => handleUpdateStatus(d.id, "resolved")}
                    className="px-2.5 py-1 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
