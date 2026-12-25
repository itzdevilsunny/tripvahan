"use client";

import React from "react";
import { ShieldAlert, PhoneCall, Share2, Copy } from "lucide-react";
import { Booking } from "@/lib/types";
import { openWhatsAppWithText } from "@/lib/shareItinerary";
import { useToast } from "@/components/common/ToastProvider";

interface SafetySosCardProps {
  booking: Booking;
}

export function buildSafetyShareText(booking: Booking): string {
  const lines = [
    `*Tripvahan Live Trip Safety Details*`,
    `Booking Ref: #${booking.booking_code}`,
    `Route: ${booking.circuit_title}`,
    `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
    `Fleet Partner: ${booking.operator_name}`,
    ...(booking.driver_phone ? [`Driver Phone: ${booking.driver_phone}`] : []),
    ...(!booking.driver_phone && booking.operator_phone
      ? [`Operator Phone: ${booking.operator_phone}`]
      : []),
    `Duration: ${booking.duration}`,
    `Live Status: ${booking.journey_status}`,
    ``,
    `Emergency Helplines (India): 112 (Emergency) · 1091 (Women Helpline)`,
  ];
  return lines.join("\n");
}

export default function SafetySosCard({ booking }: SafetySosCardProps) {
  const { showToast } = useToast();
  const shareText = buildSafetyShareText(booking);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast("Safety details copied to clipboard!", "success");
    } catch {
      showToast("Could not copy automatically — use WhatsApp Share.", "info");
    }
  };

  return (
    <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-rose-900">
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="text-xs font-bold">Family &amp; Women Safety / SOS</span>
        </div>
        <div className="flex items-center gap-1.5">
          <a
            href="tel:112"
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
            title="Call National Emergency Helpline 112"
          >
            <PhoneCall className="w-3 h-3" />
            <span>112</span>
          </a>
          <a
            href="tel:1091"
            className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
            title="Call Women Helpline 1091"
          >
            <PhoneCall className="w-3 h-3" />
            <span>1091</span>
          </a>
        </div>
      </div>

      <p className="text-[11px] text-rose-900/80 leading-snug">
        Share yellow-plate <strong className="font-mono text-rose-950">{booking.vehicle_reg}</strong>, route &amp; live status with family or trusted contacts (no OTPs or payment details shared).
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => openWhatsAppWithText(shareText)}
          className="px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>WhatsApp Safety Share</span>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-900 border border-rose-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-rose-600" />
          <span>Copy Details</span>
        </button>
      </div>
    </div>
  );
}
