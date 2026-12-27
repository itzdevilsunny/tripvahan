"use client";

import React, { useState } from "react";
import { ShieldCheck, Phone, Languages, AlertTriangle, Check, Building2 } from "lucide-react";
import { Booking } from "@/lib/types";

interface ChauffeurProfileCardProps {
  booking: Booking;
}

export default function ChauffeurProfileCard({ booking }: ChauffeurProfileCardProps) {
  const [backupRequested, setBackupRequested] = useState(false);

  const handleRequestBackup = () => {
    setBackupRequested(true);
    const msg = [
      `PRIORITY BACKUP CAB REQUEST — Tripvahan`,
      `Booking: #${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Assigned Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      `Locked Fare: Rs ${booking.total_amount.toLocaleString("en-IN")}`,
      `Please dispatch an equivalent yellow-plate backup vehicle urgently.`,
    ].join("\n");
    const target = (booking.operator_phone || "").replace(/[^0-9]/g, "");
    if (target.length >= 10) {
      window.open(`https://wa.me/${target}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="p-3 rounded-xl bg-white border border-[#E5EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      {/* #2 Verified Chauffeur / Operator Dispatch Summary */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-full bg-[#075E54] text-white flex items-center justify-center font-bold text-xs shrink-0">
          {booking.operator_name?.charAt(0) || "C"}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-bold text-[#172B2A] truncate">
              {booking.operator_name}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" />
              Verified Fleet
            </span>
          </div>
          <div className="text-[11px] text-[#718096] flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[#172B2A]">{booking.vehicle_reg}</span>
            <span className="inline-flex items-center gap-1">
              <Languages className="w-3 h-3" /> Hindi / EN
            </span>
          </div>
        </div>
      </div>

      {/* #5 Instant Backup Cab Guarantee & Find Stay Near Drop-off */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {booking.driver_phone && (
          <a
            href={`tel:${booking.driver_phone}`}
            className="px-2.5 py-1.5 rounded-lg bg-[#F0FAF6] text-[#075E54] border border-[#075E54]/20 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Phone className="w-3 h-3" /> Call
          </a>
        )}
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `budget hotels near ${
              booking.circuit_title.split("→").pop()?.trim() || booking.circuit_title
            }`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1.5 rounded-lg bg-[#F6F7F9] hover:bg-[#DDF7ED] text-[#075E54] border border-[#E5EAF0] text-[11px] font-semibold inline-flex items-center gap-1"
          title="Find budget hotels near your drop-off destination on Google Maps"
        >
          <Building2 className="w-3 h-3" /> Stay
        </a>
        <button
          type="button"
          onClick={handleRequestBackup}
          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          title="Priority backup vehicle request if assigned cab breaks down"
        >
          {backupRequested ? (
            <>
              <Check className="w-3 h-3 text-emerald-700" />
              Backup Requested
            </>
          ) : (
            <>
              <AlertTriangle className="w-3 h-3" />
              Backup Cab
            </>
          )}
        </button>
      </div>
    </div>
  );
}
