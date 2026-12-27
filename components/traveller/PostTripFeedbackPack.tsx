"use client";

import React, { useState } from "react";
import { Receipt, Heart, Search } from "lucide-react";
import { Booking } from "@/lib/types";

interface PostTripFeedbackPackProps {
  booking: Booking;
}

const TIP_OPTIONS = [0, 100, 200, 500];

export default function PostTripFeedbackPack({ booking }: PostTripFeedbackPackProps) {
  const [tip, setTip] = useState(0);

  const handleShareReceipt = () => {
    const lines = [
      `Tripvahan Trip Receipt — #${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      `Locked Fare: Rs ${booking.total_amount.toLocaleString("en-IN")}`,
      tip > 0 ? `Optional Chauffeur Tip: Rs ${tip}` : "",
      `Status: ${booking.journey_status}`,
    ].filter(Boolean);
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener,noreferrer");
  };

  const handleLostAndFound = () => {
    const msg = [
      `Lost & Found Inquiry — Tripvahan #${booking.booking_code}`,
      `Route: ${booking.circuit_title} (${booking.vehicle_reg})`,
      `Hi ${booking.operator_name}, we may have left an item in the vehicle. Please check with the driver.`,
    ].join("\n");
    const phone = (booking.operator_phone || booking.driver_phone || "").replace(/[^0-9]/g, "");
    const target = phone.length >= 10 ? `https://wa.me/${phone}?text=` : `https://wa.me/?text=`;
    window.open(`${target}${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
      {/* #7 Optional Driver Tip Helper */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 text-[#475569] font-medium">
          <Heart className="w-3 h-3 text-rose-500" />
          Tip:
        </span>
        {TIP_OPTIONS.map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setTip(amt)}
            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer transition-colors ${
              tip === amt
                ? "bg-[#075E54] text-white border-[#075E54]"
                : "bg-white text-[#475569] border-[#E5EAF0]"
            }`}
          >
            {amt === 0 ? "None" : `₹${amt}`}
          </button>
        ))}
      </div>

      {/* #6 Share Receipt + #8 Lost & Found */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleShareReceipt}
          className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54] font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <Receipt className="w-3 h-3" /> Receipt
        </button>
        <button
          type="button"
          onClick={handleLostAndFound}
          className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E5EAF0] text-amber-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <Search className="w-3 h-3" /> Lost Item
        </button>
      </div>
    </div>
  );
}
