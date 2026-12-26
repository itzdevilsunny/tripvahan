"use client";

import React, { useMemo } from "react";
import { Download, Receipt } from "lucide-react";
import { Booking } from "@/lib/types";
import { loadGstBillingProfile } from "@/lib/gstBillingProfile";

interface BookingStatementBarProps {
  bookings: Booking[];
}

export default function BookingStatementBar({ bookings }: BookingStatementBarProps) {
  const billable = useMemo(
    () => bookings.filter((b) => b.journey_status !== "Cancelled"),
    [bookings]
  );

  const summary = useMemo(() => {
    const totalInr = billable.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);
    const taxableInr = Math.round(totalInr / 1.05);
    const gstInr = totalInr - taxableInr;
    return { count: billable.length, totalInr, taxableInr, gstInr };
  }, [billable]);

  if (billable.length === 0) return null;

  const handleExportCsv = () => {
    const gstProfile = loadGstBillingProfile();
    const header = [
      "Booking Code",
      "Route",
      "Pickup Date",
      "Duration",
      "Operator",
      "Vehicle",
      "Plate",
      "Status",
      "Taxable Value (INR)",
      "GST 5% (INR)",
      "Total Fare (INR)",
      "Buyer Company",
      "Buyer GSTIN",
    ];
    const rows = billable.map((b) => {
      const total = Number(b.total_amount || 0);
      const taxable = Math.round(total / 1.05);
      const gst = total - taxable;
      return [
        b.booking_code,
        b.circuit_title,
        b.pickup_date || b.start_date || "",
        b.duration,
        b.operator_name,
        b.vehicle_name,
        b.vehicle_reg,
        b.journey_status,
        String(taxable),
        String(gst),
        String(total),
        gstProfile?.companyName || "",
        gstProfile?.gstin || "",
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tripvahan-statement-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl p-4 border border-[#E5EAF0] shadow-xs flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54] shrink-0">
          <Receipt className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#172B2A]">
            Trip Expense Statement ({summary.count} booking{summary.count > 1 ? "s" : ""})
          </p>
          <p className="text-[11px] text-[#718096] truncate">
            Total ₹{summary.totalInr.toLocaleString("en-IN")} · Taxable ₹
            {summary.taxableInr.toLocaleString("en-IN")} · Est. GST (5%) ₹
            {summary.gstInr.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleExportCsv}
        className="px-3 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Export CSV</span>
      </button>
    </div>
  );
}
