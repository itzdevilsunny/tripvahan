"use client";

import React, { useMemo } from "react";
import { Download, IndianRupee, Receipt, Wallet, CheckCircle2 } from "lucide-react";
import { Booking } from "@/lib/types";

interface PartnerEarningsLedgerProps {
  bookings: Booking[];
}

export default function PartnerEarningsLedger({ bookings }: PartnerEarningsLedgerProps) {
  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.journey_status !== "Cancelled");
    const completed = active.filter((b) => b.journey_status === "Completed");
    const totalBookings = active.length;
    const completedRevenue = completed.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);
    const totalPipeline = active.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);

    const advanceCollected = active.reduce((sum, b) => {
      const paid = Number(b.advance_paid_inr || 0);
      if (paid > 0) return sum + paid;
      if (b.payment_status === "partially_paid" || b.payment_status === "fully_paid") {
        return sum + Math.round(Number(b.total_amount || 0) * 0.2);
      }
      return sum;
    }, 0);

    const balancePending = active.reduce((sum, b) => {
      if (b.payment_status === "fully_paid") return sum;
      if (typeof b.balance_due_inr === "number" && b.balance_due_inr >= 0) {
        return sum + b.balance_due_inr;
      }
      const paid = Number(b.advance_paid_inr || 0);
      return sum + Math.max(0, Number(b.total_amount || 0) - paid);
    }, 0);

    // 5% GST inclusive portion (SAC 996412) on total active pipeline
    const taxableBase = Math.round(totalPipeline / 1.05);
    const estimatedGst = totalPipeline - taxableBase;

    return {
      totalBookings,
      completedCount: completed.length,
      completedRevenue,
      totalPipeline,
      advanceCollected,
      balancePending,
      estimatedGst,
    };
  }, [bookings]);

  const handleExportCsv = () => {
    const headers = [
      "Booking Code",
      "Route",
      "Traveler",
      "Vehicle",
      "Reg No",
      "Status",
      "Payment Status",
      "Total INR",
      "Advance Paid INR",
      "Balance Due INR",
      "Est GST 5% INR",
    ];
    const rows = bookings.map((b) => {
      const total = Number(b.total_amount || 0);
      const gst = total - Math.round(total / 1.05);
      return [
        b.booking_code,
        `"${String(b.circuit_title || "").replace(/"/g, '""')}"`,
        `"${String(b.traveler_name || "").replace(/"/g, '""')}"`,
        `"${String(b.vehicle_name || "").replace(/"/g, '""')}"`,
        b.vehicle_reg,
        b.journey_status,
        b.payment_status || "pending_advance",
        total,
        Number(b.advance_paid_inr || 0),
        Number(b.balance_due_inr ?? Math.max(0, total - Number(b.advance_paid_inr || 0))),
        gst,
      ].join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tripvahan-partner-ledger-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54]">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-[#172B2A] text-sm">Earnings &amp; Payout Ledger</h3>
            <p className="text-[11px] text-[#718096]">
              Live summary computed from your assigned bookings in Supabase (SAC 996412 · 5% GST estimate).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={bookings.length === 0}
          className="px-3 py-1.5 rounded-xl border border-[#E5EAF0] hover:border-[#075E54]/40 bg-[#F7F8FA] hover:bg-white text-[#172B2A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5 text-[#075E54]" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
            Total Bookings
          </span>
          <div className="text-lg font-black text-[#172B2A]">{stats.totalBookings}</div>
          <span className="text-[10px] text-[#718096]">{stats.completedCount} completed</span>
        </div>

        <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 space-y-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#075E54] flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Completed Rev.
          </span>
          <div className="text-lg font-black text-[#075E54]">
            ₹{stats.completedRevenue.toLocaleString("en-IN")}
          </div>
          <span className="text-[10px] text-[#718096]">Closed trips</span>
        </div>

        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
            <IndianRupee className="w-3 h-3" /> 20% Advance Paid
          </span>
          <div className="text-lg font-black text-emerald-800">
            ₹{stats.advanceCollected.toLocaleString("en-IN")}
          </div>
          <span className="text-[10px] text-emerald-700/80">Collected</span>
        </div>

        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
            80% Balance Due
          </span>
          <div className="text-lg font-black text-amber-900">
            ₹{stats.balancePending.toLocaleString("en-IN")}
          </div>
          <span className="text-[10px] text-amber-800/80">Pending settlement</span>
        </div>

        <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-0.5 col-span-2 md:col-span-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#718096] flex items-center gap-1">
            <Receipt className="w-3 h-3" /> Est. GST (5%)
          </span>
          <div className="text-lg font-black text-[#172B2A]">
            ₹{stats.estimatedGst.toLocaleString("en-IN")}
          </div>
          <span className="text-[10px] text-[#718096]">SAC 996412</span>
        </div>
      </div>
    </section>
  );
}
