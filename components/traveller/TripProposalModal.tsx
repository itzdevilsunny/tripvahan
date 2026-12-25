"use client";

import React, { useEffect } from "react";
import { X, Printer, Share2, ShieldCheck, Route, Users, Calendar } from "lucide-react";
import { computeDayWiseSlab, computeGroupFareSplit } from "@/lib/fareSplitAndSlab";
import { buildPlanShareText, openWhatsAppWithText } from "@/lib/shareItinerary";
import { loadGstBillingProfile } from "@/lib/gstBillingProfile";

interface TripProposalModalProps {
  isOpen: boolean;
  onClose: () => void;
  origin: string;
  destination: string;
  stops: string[];
  circuitType: string;
  startDate: string;
  endDate: string;
  duration: string;
  pickupTime: string;
  pickupAddress: string;
  totalPax: number;
  adults: number;
  childrenCount: number;
  seniors: number;
  luggageBags: number;
  matchedVehicle: string;
  distanceKm: number;
  days: number;
  ratePerKm: number;
  minKmPerDay: number;
  estimatedTotal: number;
  rangeMin: number;
  rangeMax: number;
  amenities: string[];
}

export default function TripProposalModal(props: TripProposalModalProps) {
  const { isOpen, onClose } = props;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isRoundTrip = !props.circuitType.toLowerCase().includes("one-way");
  const slab = computeDayWiseSlab({
    oneWayDistanceKm: props.distanceKm,
    days: props.days,
    ratePerKm: props.ratePerKm,
    minKmPerDay: props.minKmPerDay,
    isRoundTrip,
  });
  const split = computeGroupFareSplit({
    totalAmountInr: props.estimatedTotal,
    travellersCount: props.totalPax,
  });
  const gstProfile = loadGstBillingProfile();
  const routeChain = [props.origin, ...props.stops, props.destination].filter(Boolean).join(" → ");
  const shareText = buildPlanShareText({
    origin: props.origin,
    destination: props.destination,
    stops: props.stops,
    circuitType: props.circuitType,
    startDate: props.startDate,
    endDate: props.endDate,
    duration: props.duration,
    travellersCount: props.totalPax,
    luggageBags: props.luggageBags,
    distanceKm: props.distanceKm,
    matchedVehicle: props.matchedVehicle,
    estimateMin: props.rangeMin,
    estimateMax: props.rangeMax,
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Printable Trip Proposal"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E5EAF0] shadow-2xl my-auto print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:rounded-none">
        {/* Sticky Top Bar (hidden on print) */}
        <div className="sticky top-0 z-10 bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-2 print:hidden">
          <span className="text-sm font-bold truncate">Tripvahan Group Trip Proposal</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openWhatsAppWithText(shareText)}
              className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close proposal modal"
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Proposal Body */}
        <div className="p-6 sm:p-8 space-y-5 text-[#172B2A] print:p-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5EAF0]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black tracking-tight text-[#075E54]">TRIPVAHAN</span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54]">
                  Group Proposal
                </span>
              </div>
              <p className="text-xs text-[#718096] mt-0.5">
                Commercial Outstation Charter · Fixed Rate-Card Estimate
              </p>
            </div>
            <div className="sm:text-right text-xs text-[#718096]">
              <div>Prepared: {new Date().toLocaleDateString("en-IN")}</div>
              <div className="font-semibold text-[#172B2A]">{props.circuitType}</div>
            </div>
          </div>

          {gstProfile && (gstProfile.companyName || gstProfile.gstin) && (
            <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] text-xs space-y-0.5">
              <div className="font-bold text-[#172B2A]">
                Prepared For: {gstProfile.companyName || "Group Organizer"}
              </div>
              {gstProfile.gstin && (
                <div className="font-mono text-[11px] text-[#475569]">GSTIN: {gstProfile.gstin}</div>
              )}
              {gstProfile.billingAddress && (
                <div className="text-[11px] text-[#718096]">{gstProfile.billingAddress}</div>
              )}
            </div>
          )}

          {/* Route Summary */}
          <div className="p-4 rounded-2xl border border-[#E5EAF0] space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#075E54]">
              <Route className="w-3.5 h-3.5" />
              Itinerary Route
            </div>
            <h2 className="text-base sm:text-lg font-bold leading-snug">{routeChain}</h2>
            <div className="flex flex-wrap gap-4 text-xs text-[#475569] pt-1">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#075E54]" />
                {props.startDate} to {props.endDate} ({props.duration})
              </span>
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[#075E54]" />
                {props.totalPax} Pax ({props.adults}A / {props.childrenCount}C / {props.seniors}S) · {props.luggageBags} Bags
              </span>
            </div>
            {props.pickupAddress && (
              <p className="text-[11px] text-[#718096]">
                Pickup: {props.pickupAddress} at {props.pickupTime}
              </p>
            )}
          </div>

          {/* 2-Column Distance Slab & Fare Split */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-1.5 text-xs">
              <div className="font-bold text-[#172B2A] uppercase tracking-wider text-[11px]">
                {props.minKmPerDay} km/day Slab Summary
              </div>
              <div className="flex justify-between">
                <span className="text-[#718096]">Recommended Vehicle</span>
                <span className="font-semibold">{props.matchedVehicle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#718096]">Billable Route Distance</span>
                <span className="font-semibold">{slab.billableRouteKm} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#718096]">Minimum Slab ({slab.days}D × {slab.minKmPerDay})</span>
                <span className="font-semibold">{slab.minSlabTotalKm} km</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#E5EAF0]">
                <span className="text-[#718096]">Extra km Exposure</span>
                <span className="font-bold text-[#075E54]">
                  {slab.extraKmTotal > 0
                    ? `+${slab.extraKmTotal} km (~₹${slab.extraKmExposureInr.toLocaleString("en-IN")})`
                    : "Within slab (₹0)"}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F0FAF6] border border-[#075E54]/20 space-y-1.5 text-xs">
              <div className="font-bold text-[#075E54] uppercase tracking-wider text-[11px]">
                Indicative Fare &amp; Group Split
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Partner Quote Range</span>
                <span className="font-semibold">
                  ₹{props.rangeMin.toLocaleString("en-IN")} – ₹{props.rangeMax.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-[#475569]">Estimated Total</span>
                <span className="text-lg font-black text-[#075E54]">
                  ₹{props.estimatedTotal.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#075E54]/20">
                <span className="text-[#475569]">Per Person ({split.travellersCount} pax)</span>
                <span className="font-bold text-[#172B2A]">
                  ₹{split.equalPerPersonInr.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#475569]">
                <span>20% Advance / 80% Balance</span>
                <span>
                  ₹{split.equalAdvancePerPersonInr.toLocaleString("en-IN")} / ₹{split.equalBalancePerPersonInr.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {props.amenities.length > 0 && (
            <div className="p-3.5 rounded-xl border border-[#E5EAF0] space-y-1.5 text-xs">
              <div className="font-bold text-[#172B2A] text-[11px] uppercase tracking-wider">
                Requested Requirements
              </div>
              <div className="flex flex-wrap gap-1.5">
                {props.amenities.map((a) => (
                  <span
                    key={a}
                    className="px-2.5 py-1 rounded-full bg-[#F7F8FA] border border-[#E5EAF0] text-[11px] text-[#172B2A]"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#E5EAF0] flex items-start gap-2 text-[10px] text-[#718096] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#075E54] shrink-0 mt-0.5" />
            <p>
              This proposal is an indicative estimate computed from live road distances and commercial partner rate cards (₹{props.ratePerKm}/km). Final binding pricing is locked when a verified yellow-plate fleet partner submits a quotation and the booking is confirmed on Tripvahan.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
