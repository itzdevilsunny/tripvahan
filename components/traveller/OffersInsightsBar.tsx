"use client";

import React, { useState } from "react";
import { ShieldCheck, Clock, BellRing, Vote, Check } from "lucide-react";
import { Quotation, TripRequest } from "@/lib/types";

interface OffersInsightsBarProps {
  tripRequest: TripRequest;
  quotations: Quotation[];
  shortlistedIds: string[];
  nowMs: number;
}

export default function OffersInsightsBar({
  tripRequest,
  quotations,
  shortlistedIds,
  nowMs,
}: OffersInsightsBarProps) {
  const [nudged, setNudged] = useState(false);

  // #2 Real computed avg reply time from tripRequest.created_at -> quote.created_at
  const reqTime = tripRequest.created_at ? new Date(tripRequest.created_at).getTime() : NaN;
  const replyMinutes = quotations
    .map((q) => {
      const qt = q.created_at ? new Date(q.created_at).getTime() : NaN;
      if (Number.isNaN(reqTime) || Number.isNaN(qt) || qt < reqTime) return null;
      return Math.max(1, Math.round((qt - reqTime) / 60000));
    })
    .filter((v): v is number => v !== null);

  const avgReplyLabel =
    replyMinutes.length > 0
      ? (() => {
          const avg = Math.round(replyMinutes.reduce((a, b) => a + b, 0) / replyMinutes.length);
          return avg < 60 ? `~${avg} min` : `~${Math.round(avg / 60)} hr`;
        })()
      : null;

  const avgRating =
    quotations.length > 0
      ? (
          quotations.reduce((sum, q) => sum + (Number(q.operator_rating) || 0), 0) /
          quotations.length
        ).toFixed(1)
      : null;

  // #10 Expiring quotes count (< 4 hours remaining)
  const expiringSoonCount = quotations.filter((q) => {
    if (!q.created_at || !q.validity_hours) return false;
    const expiresAt = new Date(q.created_at).getTime() + q.validity_hours * 3600000;
    const diff = expiresAt - nowMs;
    return diff > 0 && diff <= 4 * 3600000;
  }).length;

  // #5 Group Quote Voting Poll text for WhatsApp
  const pollCandidates =
    shortlistedIds.length > 0
      ? quotations.filter((q) => shortlistedIds.includes(q.id))
      : quotations.slice(0, 4);

  const handleSharePoll = () => {
    const lines = [
      `Vote for our ${tripRequest.circuit_title} cab!`,
      `(${tripRequest.travellers_count} travellers · ${tripRequest.duration})`,
      "",
      ...pollCandidates.map(
        (q, i) =>
          `${i + 1}. ${q.operator_name} — ${q.vehicle_name} — Rs ${q.total_quote.toLocaleString("en-IN")} (Rs ${Math.round(
            q.total_quote / Math.max(1, tripRequest.travellers_count)
          ).toLocaleString("en-IN")}/pax)`
      ),
      "",
      "Reply with option number (1, 2, 3...) to vote!",
    ];
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleNudgePartners = () => {
    setNudged(true);
    setTimeout(() => setNudged(false), 5000);
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-3.5 shadow-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#075E54] bg-[#DDF7ED] px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Fleets
          </span>
          {avgReplyLabel && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#334155] bg-[#F7F8FA] border border-[#E5EAF0] px-2.5 py-1 rounded-full">
              <Clock className="w-3 h-3 text-[#075E54]" />
              Avg Reply: {avgReplyLabel}
            </span>
          )}
          {avgRating && Number(avgRating) > 0 && (
            <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
              ★ {avgRating} avg operator rating
            </span>
          )}
          {expiringSoonCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">
              <BellRing className="w-3 h-3" />
              {expiringSoonCount} quote{expiringSoonCount > 1 ? "s" : ""} expiring soon
            </span>
          )}
        </div>

        {pollCandidates.length >= 2 ? (
          <button
            type="button"
            onClick={handleSharePoll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
          >
            <Vote className="w-3.5 h-3.5" />
            Share Group Vote Poll
          </button>
        ) : quotations.length === 0 ? (
          <button
            type="button"
            onClick={handleNudgePartners}
            disabled={nudged}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[11px] font-semibold cursor-pointer disabled:opacity-70"
          >
            {nudged ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Request highlighted live!
              </>
            ) : (
              <>
                <BellRing className="w-3.5 h-3.5" />
                Ping Pending Partners
              </>
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}
