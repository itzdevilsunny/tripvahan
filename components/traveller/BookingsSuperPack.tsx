"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert, Phone, Camera, Share2, Percent, MapPin, AlertTriangle, Check } from "lucide-react";
import { Booking } from "@/lib/types";

interface BookingsSuperPackProps {
  booking: Booking;
}

export default function BookingsSuperPack({ booking }: BookingsSuperPackProps) {
  const storageKey = `tripvahan_bk_super_v1_${booking.id}`;
  const [albumUrl, setAlbumUrl] = useState("");
  const [pickupNote, setPickupNote] = useState("");
  const [splitPct, setSplitPct] = useState("50");
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.albumUrl) setAlbumUrl(parsed.albumUrl);
      if (parsed.pickupNote) setPickupNote(parsed.pickupNote);
    } catch {
      // ignore
    }
  }, [storageKey]);

  const persist = (next: { albumUrl: string; pickupNote: string }) => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const pctNum = Math.min(100, Math.max(0, Number(splitPct) || 0));
  const customShareInr = Math.round((Number(booking.total_amount || 0) * pctNum) / 100);

  const handleCopyGroupMicroSummary = () => {
    const text = [
      `Tripvahan Trip Card — #${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Date: ${booking.start_date || booking.pickup_date || "Confirmed"}`,
      `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      albumUrl ? `Group Photos: ${albumUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const handleReportDeviation = () => {
    const msg = [
      `Tripvahan Issue Report — #${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Locked Fare: Rs ${booking.total_amount.toLocaleString("en-IN")}`,
      `Issue: Overcharging / Route Deviation check requested.`,
    ].join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <details className="group rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/60 overflow-hidden">
      <summary className="px-3 py-2 text-[11px] font-semibold text-[#172B2A] hover:bg-[#F0FAF6] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-[#075E54]" />
          Highway Helplines, Pickup RSVP, Photos &amp; % Split
        </span>
        <span className="text-[10px] font-semibold text-[#075E54] group-open:hidden">Open</span>
        <span className="text-[10px] font-semibold text-[#718096] hidden group-open:inline">Hide</span>
      </summary>

      <div className="p-3 border-t border-[#E5EAF0] bg-white space-y-3 text-[11px]">
        {/* #11 Pickup Check-In PIN Reminder */}
        {booking.journey_status === "Confirmed" && (
          <div className="p-2 rounded-lg bg-[#F0FAF6] border border-[#075E54]/20 text-[10px] text-[#075E54]">
            <strong>Pre-Pickup Check:</strong> Verify yellow-plate <strong>{booking.vehicle_reg}</strong> and share your <strong>Start OTP</strong> only after boarding.
          </div>
        )}

        {/* #13 24x7 Highway Emergency Directory */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "NHAI 1033", tel: "1033" },
            { label: "Emergency 112", tel: "112" },
            { label: "Ambulance 108", tel: "108" },
            { label: "Women 1091", tel: "1091" },
          ].map((h) => (
            <a
              key={h.tel}
              href={`tel:${h.tel}`}
              className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-semibold text-[10px] inline-flex items-center gap-1"
            >
              <Phone className="w-2.5 h-2.5" /> {h.label}
            </a>
          ))}
        </div>

        {/* #8 Member RSVP / Pickup Point Collector */}
        <div className="space-y-1">
          <label className="text-[10px] font-semibold text-[#475569] inline-flex items-center gap-1">
            <MapPin className="w-3 h-3 text-[#075E54]" /> Group Pickup Points / RSVP Note
          </label>
          <input
            type="text"
            value={pickupNote}
            onChange={(e) => {
              setPickupNote(e.target.value);
              persist({ albumUrl, pickupNote: e.target.value });
            }}
            placeholder="e.g. Amit: Rajiv Chowk 6:30 AM · Neha: Dwarka Sec 14"
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
          />
        </div>

        {/* #9 Group Photo Album Link */}
        <div className="space-y-1">
          <label className="text-[10px] font-semibold text-[#475569] inline-flex items-center gap-1">
            <Camera className="w-3 h-3 text-[#075E54]" /> Shared Photo Album Link (optional)
          </label>
          <input
            type="url"
            value={albumUrl}
            onChange={(e) => {
              setAlbumUrl(e.target.value);
              persist({ albumUrl: e.target.value, pickupNote });
            }}
            placeholder="https://photos.google.com/..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
          />
        </div>

        {/* #10 Custom % Split Helper */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0]">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#475569]">
            <Percent className="w-3 h-3 text-[#075E54]" /> Custom Share %:
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(e.target.value)}
              className="w-16 px-2 py-0.5 rounded border border-[#E5EAF0] bg-white text-[11px] text-right font-semibold"
            />
            <span className="text-[11px] font-bold text-[#075E54]">
              = ₹{customShareInr.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        {/* #7 Copy Safe Group Micro-Card & #14 Report Deviation */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyGroupMicroSummary}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedShare ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
            {copiedShare ? "Copied!" : "Copy Read-Only Trip Card"}
          </button>
          <button
            type="button"
            onClick={handleReportDeviation}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E5EAF0] text-amber-800 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3" /> Report Fare / Route Issue
          </button>
        </div>
      </div>
    </details>
  );
}
