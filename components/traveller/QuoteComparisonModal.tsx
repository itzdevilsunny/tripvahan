"use client";

import React, { useEffect, useMemo } from "react";
import {
  X,
  ShieldCheck,
  Star,
  Award,
  CheckCircle2,
  Users,
  IndianRupee,
  ArrowRight,
  Scale,
} from "lucide-react";
import { Quotation, TripRequest } from "@/lib/types";

interface QuoteComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotes: Quotation[];
  tripRequest: TripRequest;
  onSelectQuotation: (quotation: Quotation) => void;
}

function parseTripDays(duration?: string): number {
  if (!duration) return 1;
  const match = duration.match(/(\d+)\s*[dD]/);
  return match ? Math.max(1, parseInt(match[1], 10)) : 1;
}

function inferVehicleCapacity(category: string, name: string): { pax: number; bags: number } {
  const s = `${category} ${name}`.toLowerCase();
  if (s.includes("coach") || s.includes("bus") || s.includes("mini")) return { pax: 26, bags: 24 };
  if (s.includes("urbania") || s.includes("tempo") || s.includes("traveller")) return { pax: 14, bags: 14 };
  if (s.includes("innova") || s.includes("crysta") || s.includes("ertiga") || s.includes("suv")) return { pax: 7, bags: 6 };
  return { pax: 4, bags: 3 };
}

function inferDefaultExtraKmRate(category: string, name: string): number {
  const s = `${category} ${name}`.toLowerCase();
  if (s.includes("coach") || s.includes("bus")) return 42;
  if (s.includes("urbania") || s.includes("tempo") || s.includes("traveller")) return 28;
  if (s.includes("innova") || s.includes("crysta") || s.includes("suv")) return 19;
  return 13;
}

export default function QuoteComparisonModal({
  isOpen,
  onClose,
  quotes,
  tripRequest,
  onSelectQuotation,
}: QuoteComparisonModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const paxCount = Math.max(1, tripRequest.travellers_count || 1);
  const bagCount = Math.max(0, tripRequest.luggage_bags || 0);
  const days = parseTripDays(tripRequest.duration);
  const oneWayKm = Math.max(0, tripRequest.distance_km || 0);
  const isOneWay = String(tripRequest.circuit_type || "").toLowerCase().includes("one-way");
  const routeKm = isOneWay ? oneWayKm : oneWayKm * 2;
  const minSlabKm = days * 250;
  const billableKm = Math.max(routeKm, minSlabKm, 1);

  const enriched = useMemo(() => {
    return quotes.map((q) => {
      const cap = inferVehicleCapacity(q.vehicle_category || "", q.vehicle_name || "");
      const fitsPax = cap.pax >= paxCount;
      const fitsBags = cap.bags >= bagCount;
      const fitsGroup = fitsPax && fitsBags;
      const perPerson = Math.round(q.total_quote / paxCount);
      const effectivePerKm = Math.round((q.total_quote / billableKm) * 10) / 10;
      const inclusionsBonus = (q.inclusions?.length || 0) * 0.4;
      const valueScore = effectivePerKm - inclusionsBonus;
      const baseRatePerKm =
        q.base_vehicle_fuel_rate > 0
          ? Math.round((q.base_vehicle_fuel_rate / billableKm) * 10) / 10
          : effectivePerKm;
      const extraKmMatch = `${q.operator_note || ""} ${(q.exclusions || []).join(" ")}`.match(
        /₹\s*(\d+(?:\.\d+)?)\s*\/\s*km/i
      );
      const extraKmRate = extraKmMatch
        ? `₹${extraKmMatch[1]}/km`
        : `~₹${inferDefaultExtraKmRate(q.vehicle_category || "", q.vehicle_name || "")}/km (std)`;

      return {
        quote: q,
        cap,
        fitsGroup,
        perPerson,
        effectivePerKm,
        baseRatePerKm,
        valueScore,
        extraKmRate,
        wasteSeats: fitsGroup ? cap.pax - paxCount : Number.POSITIVE_INFINITY,
      };
    });
  }, [quotes, paxCount, bagCount, billableKm]);

  const lowestTotalId = useMemo(() => {
    if (enriched.length === 0) return null;
    return enriched.reduce((best, cur) =>
      cur.quote.total_quote < best.quote.total_quote ? cur : best
    ).quote.id;
  }, [enriched]);

  const bestValueId = useMemo(() => {
    if (enriched.length === 0) return null;
    return enriched.reduce((best, cur) =>
      cur.valueScore < best.valueScore ? cur : best
    ).quote.id;
  }, [enriched]);

  const bestFitId = useMemo(() => {
    const fitting = enriched.filter((e) => e.fitsGroup);
    if (fitting.length === 0) return null;
    return fitting.reduce((best, cur) => {
      if (cur.wasteSeats !== best.wasteSeats) return cur.wasteSeats < best.wasteSeats ? cur : best;
      return cur.quote.total_quote < best.quote.total_quote ? cur : best;
    }).quote.id;
  }, [enriched]);

  if (!isOpen || quotes.length < 2) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Compare Fleet Quotations Side-by-Side"
    >
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] overflow-y-auto border border-[#E5EAF0] shadow-2xl my-auto animate-in fade-in duration-200">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Scale className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Side-by-Side Quote Comparison ({quotes.length})
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {tripRequest.circuit_title} · {paxCount} pax · {days}D · ~{billableKm} km billable basis
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Comparison Table */}
        <div className="p-4 sm:p-6 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5EAF0] align-top">
                <th className="w-40 py-3 pr-3 text-left text-[11px] uppercase tracking-wider text-[#718096] font-semibold">
                  Comparison Metric
                </th>
                {enriched.map(({ quote }) => {
                  const isLowest = quote.id === lowestTotalId;
                  const isBestValue = quote.id === bestValueId;
                  const isBestFit = quote.id === bestFitId;
                  return (
                    <th key={quote.id} className="px-3 py-3 text-left align-top min-w-[180px]">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1 min-h-[20px]">
                          {isLowest && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <IndianRupee className="w-2.5 h-2.5" />
                              Lowest Total
                            </span>
                          )}
                          {isBestValue && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              <Award className="w-2.5 h-2.5" />
                              Best Value
                            </span>
                          )}
                          {isBestFit && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                              <Users className="w-2.5 h-2.5" />
                              Best Capacity Fit
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-[#172B2A] leading-snug">
                          {quote.operator_name}
                        </div>
                        <div className="text-[11px] text-[#718096] font-normal">
                          {quote.vehicle_name}
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E5EAF0]">
              {/* Total Fare */}
              <tr className="bg-[#F0FAF6]/70">
                <td className="py-3 pr-3 font-semibold text-[#172B2A]">Total Fare (INR)</td>
                {enriched.map(({ quote, perPerson }) => (
                  <td key={quote.id} className="px-3 py-3">
                    <div
                      className={`text-lg font-black ${
                        quote.id === lowestTotalId ? "text-[#075E54]" : "text-[#172B2A]"
                      }`}
                    >
                      ₹{quote.total_quote.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[11px] text-[#718096]">
                      ₹{perPerson.toLocaleString("en-IN")} / passenger
                    </div>
                  </td>
                ))}
              </tr>

              {/* Effective ₹/km */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">₹ / km (effective)</td>
                {enriched.map(({ quote, effectivePerKm, baseRatePerKm }) => (
                  <td key={quote.id} className="px-3 py-3">
                    <div className="font-bold text-[#172B2A]">₹{effectivePerKm}/km</div>
                    <div className="text-[10px] text-[#718096]">
                      Base fuel ~₹{baseRatePerKm}/km
                    </div>
                  </td>
                ))}
              </tr>

              {/* Min km/day */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Min km / day</td>
                {enriched.map(({ quote }) => (
                  <td key={quote.id} className="px-3 py-3 text-[#172B2A] font-medium">
                    250 km/day <span className="text-[10px] text-[#718096] block">(std commercial slab)</span>
                  </td>
                ))}
              </tr>

              {/* Driver Bata */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Driver Bata</td>
                {enriched.map(({ quote }) => (
                  <td key={quote.id} className="px-3 py-3 font-semibold text-[#172B2A]">
                    ₹{(quote.driver_night_allowance || 0).toLocaleString("en-IN")}
                  </td>
                ))}
              </tr>

              {/* Extra km Rate */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Extra km Rate</td>
                {enriched.map(({ quote, extraKmRate }) => (
                  <td key={quote.id} className="px-3 py-3 text-[#172B2A] font-medium">
                    {extraKmRate}
                  </td>
                ))}
              </tr>

              {/* Tolls / Permits */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Tolls / Permits</td>
                {enriched.map(({ quote }) => (
                  <td key={quote.id} className="px-3 py-3 font-semibold text-[#172B2A]">
                    ₹{(quote.tolls_state_permit_taxes || 0).toLocaleString("en-IN")}
                  </td>
                ))}
              </tr>

              {/* Vehicle Model / Year */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Vehicle Model / Year</td>
                {enriched.map(({ quote, cap, fitsGroup }) => (
                  <td key={quote.id} className="px-3 py-3">
                    <div className="font-semibold text-[#172B2A]">
                      {quote.vehicle_name} · {quote.model_year || "N/A"}
                    </div>
                    <div className="text-[10px] text-[#718096] font-mono">
                      {quote.vehicle_reg}
                    </div>
                    <div
                      className={`text-[10px] font-semibold mt-0.5 ${
                        fitsGroup ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {fitsGroup
                        ? `✓ Fits ${paxCount} pax / ${bagCount} bags (~${cap.pax} seats)`
                        : `⚠ Tight fit (~${cap.pax} seats / ${cap.bags} bags)`}
                    </div>
                  </td>
                ))}
              </tr>

              {/* Verified Status */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Verified Status</td>
                {enriched.map(({ quote }) => (
                  <td key={quote.id} className="px-3 py-3">
                    <div className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{quote.badge || "Verified Partner"}</span>
                    </div>
                    {quote.operator_rating > 0 && (
                      <div className="flex items-center gap-1 text-[11px] text-amber-600 font-semibold mt-0.5">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>{quote.operator_rating}</span>
                        {quote.reviews_count > 0 && (
                          <span className="text-[#718096] font-normal">({quote.reviews_count})</span>
                        )}
                      </div>
                    )}
                  </td>
                ))}
              </tr>

              {/* Key Inclusions */}
              <tr>
                <td className="py-3 pr-3 font-medium text-[#718096]">Inclusions</td>
                {enriched.map(({ quote }) => (
                  <td key={quote.id} className="px-3 py-3 align-top">
                    <ul className="space-y-1">
                      {(quote.inclusions || []).slice(0, 3).map((inc, idx) => (
                        <li key={idx} className="flex items-start gap-1 text-[11px] text-[#172B2A]">
                          <CheckCircle2 className="w-3 h-3 text-[#075E54] shrink-0 mt-0.5" />
                          <span>{inc}</span>
                        </li>
                      ))}
                      {(!quote.inclusions || quote.inclusions.length === 0) && (
                        <li className="text-[11px] text-[#718096]">Standard commercial charter</li>
                      )}
                    </ul>
                  </td>
                ))}
              </tr>

              {/* Action Buttons */}
              <tr>
                <td className="py-4 pr-3 font-semibold text-[#172B2A]">Action</td>
                {enriched.map(({ quote }) => (
                  <td key={quote.id} className="px-3 py-4">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectQuotation(quote);
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <span>Accept / Book Quote</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer Note */}
        <div className="px-5 py-3 bg-[#F7F8FA] border-t border-[#E5EAF0] flex items-center justify-between gap-3 text-[11px] text-[#718096]">
          <span>
            Live quotation data from Supabase PostgreSQL. Extra km &amp; min-slab labels show standard commercial benchmarks when not specified in operator notes.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-[#E5EAF0] bg-white hover:bg-slate-50 text-[#172B2A] font-semibold cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
