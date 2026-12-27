"use client";

import React, { useState } from "react";
import { CalendarPlus, Share2, ShieldAlert, Printer, ChevronDown, ChevronUp, FileDown } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Booking } from "@/lib/types";

interface BookingUtilityPackProps {
  booking: Booking;
}

function toIcsDate(dateStr?: string): string {
  const clean = (dateStr || "").replace(/[^0-9]/g, "");
  if (clean.length >= 8) return `${clean.slice(0, 8)}T063000`;
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}T063000`;
}

function getRefundEstimate(startDate?: string, totalAmount = 0, paidAmount?: number) {
  const basePaid = Number(paidAmount && paidAmount > 0 ? paidAmount : Math.round(totalAmount * 0.2));
  if (!startDate) {
    return {
      hoursLeft: null as number | null,
      tier: "Standard Policy",
      pct: 90,
      estRefund: Math.round(basePaid * 0.9),
      basePaid,
    };
  }
  const pickupMs = new Date(`${startDate}T06:30:00`).getTime();
  if (Number.isNaN(pickupMs)) {
    return {
      hoursLeft: null,
      tier: "Standard Policy",
      pct: 90,
      estRefund: Math.round(basePaid * 0.9),
      basePaid,
    };
  }
  const hoursLeft = Math.round((pickupMs - Date.now()) / (1000 * 60 * 60));
  if (hoursLeft >= 48) {
    return { hoursLeft, tier: "48h+ before pickup", pct: 90, estRefund: Math.round(basePaid * 0.9), basePaid };
  }
  if (hoursLeft >= 24) {
    return { hoursLeft, tier: "24–48h before pickup", pct: 50, estRefund: Math.round(basePaid * 0.5), basePaid };
  }
  return { hoursLeft, tier: "Under 24h / started", pct: 0, estRefund: 0, basePaid };
}

export default function BookingUtilityPack({ booking }: BookingUtilityPackProps) {
  const [showRefund, setShowRefund] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const handleDownloadInvoice = async () => {
    setDownloadingPdf(true);
    setPdfError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/bookings/${booking.id}/invoice`, { headers });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setPdfError(json.error || "Unable to generate GST invoice PDF.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Tripvahan-GST-Invoice-${booking.booking_code}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setPdfError(err?.message || "Network error downloading GST invoice.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportIcs = () => {
    const start = toIcsDate(booking.start_date || booking.pickup_date);
    const end = toIcsDate(booking.return_date || booking.start_date || booking.pickup_date);
    const summary = `Tripvahan: ${booking.circuit_title} (#${booking.booking_code})`;
    const desc = [
      `Booking Code: #${booking.booking_code}`,
      `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      `Operator: ${booking.operator_name}`,
      booking.driver_phone ? `Driver Phone: ${booking.driver_phone}` : "",
      `Total Fare: Rs ${booking.total_amount.toLocaleString("en-IN")}`,
    ]
      .filter(Boolean)
      .join("\\n");

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Tripvahan//Outstation Bookings//EN",
      "BEGIN:VEVENT",
      `UID:${booking.id}@tripvahan.app`,
      `DTSTAMP:${toIcsDate()}Z`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${summary.replace(/,/g, "\\,")}`,
      `DESCRIPTION:${desc.replace(/,/g, "\\,")}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tripvahan-${booking.booking_code}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShareRideStatus = () => {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      booking.circuit_title || "India"
    )}`;
    const lines = [
      `Live Ride Details — Tripvahan #${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Date: ${booking.start_date || booking.pickup_date || "Confirmed"}`,
      `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      booking.driver_phone ? `Driver: ${booking.driver_phone}` : `Partner: ${booking.operator_name}`,
      `Status: ${booking.journey_status}`,
      `Map: ${mapsUrl}`,
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener,noreferrer");
  };

  const handlePrintSummary = () => {
    const win = window.open("", "_blank", "width=760,height=680");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Tripvahan Summary #${booking.booking_code}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; color: #172B2A; padding: 28px; max-width: 680px; margin: 0 auto; }
            h1 { margin: 0 0 4px; color: #075E54; font-size: 22px; }
            .sub { color: #64748B; font-size: 12px; margin-bottom: 18px; }
            .box { border: 1px solid #CBD5E1; border-radius: 12px; padding: 16px; margin-bottom: 14px; }
            .row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #E2E8F0; font-size: 13px; }
            .row:last-child { border-bottom: none; }
            .lbl { color: #475569; }
            .val { font-weight: 700; text-align: right; }
            @media print { button { display: none; } }
          </style>
        </head>
        <body>
          <h1>Tripvahan — Trip Summary / यात्रा सारांश</h1>
          <div class="sub">Booking #${booking.booking_code} · Printed on ${new Date().toLocaleDateString("en-IN")}</div>
          <div class="box">
            <div class="row"><span class="lbl">Route / मार्ग</span><span class="val">${booking.circuit_title}</span></div>
            <div class="row"><span class="lbl">Date / तिथि</span><span class="val">${booking.start_date || booking.pickup_date || "Confirmed"}</span></div>
            <div class="row"><span class="lbl">Vehicle / वाहन</span><span class="val">${booking.vehicle_name} (${booking.vehicle_reg})</span></div>
            <div class="row"><span class="lbl">Fleet Partner / ऑपरेटर</span><span class="val">${booking.operator_name}</span></div>
            <div class="row"><span class="lbl">Driver Phone / चालक नंबर</span><span class="val">${booking.driver_phone || booking.operator_phone || "Assigned on dispatch"}</span></div>
            <div class="row"><span class="lbl">Locked Fare / कुल किराया</span><span class="val">₹${booking.total_amount.toLocaleString("en-IN")}</span></div>
            <div class="row"><span class="lbl">Status / स्थिति</span><span class="val">${booking.journey_status}</span></div>
          </div>
          <button onclick="window.print()" style="padding:10px 18px;background:#075E54;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:600;">Print / Save PDF</button>
        </body>
      </html>
    `);
    win.document.close();
  };

  const refund = getRefundEstimate(
    booking.start_date || booking.pickup_date,
    booking.total_amount,
    booking.advance_paid_inr ?? undefined
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleExportIcs}
          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <CalendarPlus className="w-3.5 h-3.5" /> Add to Calendar
        </button>

        <button
          type="button"
          onClick={handleShareRideStatus}
          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" /> Share My Ride
        </button>

        <button
          type="button"
          onClick={handlePrintSummary}
          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Printer className="w-3.5 h-3.5" /> EN/हिंदी Print
        </button>

        <button
          type="button"
          onClick={handleDownloadInvoice}
          disabled={downloadingPdf}
          className="px-2.5 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
        >
          <FileDown className="w-3.5 h-3.5" /> {downloadingPdf ? "Generating..." : "GST Invoice PDF"}
        </button>

        <button
          type="button"
          onClick={() => setShowRefund((v) => !v)}
          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-50 border border-[#E5EAF0] text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <ShieldAlert className="w-3.5 h-3.5" /> Refund Policy
          {showRefund ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {pdfError && (
        <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
          {pdfError}
        </div>
      )}

      {showRefund && (
        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-950 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">Estimated Cancellation Refund ({refund.tier})</span>
            <span className="font-bold text-[#075E54]">
              ₹{refund.estRefund.toLocaleString("en-IN")} ({refund.pct}% of ₹{refund.basePaid.toLocaleString("en-IN")})
            </span>
          </div>
          <p className="text-[10px] text-amber-900/80 leading-snug">
            Standard policy estimate: 48h+ before pickup → 90% refund of advance; 24–48h → 50%; under 24h → non-refundable.
            {refund.hoursLeft !== null && refund.hoursLeft > 0 ? ` (~${refund.hoursLeft}h until pickup)` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
