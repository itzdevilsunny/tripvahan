"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, ExternalLink, MapPin, BedDouble, Moon, IndianRupee } from "lucide-react";

interface NearbyBudgetHotelsCardProps {
  destination: string;
  stops: string[];
  totalPax: number;
  tripDays: number;
  cabEstimateTotal: number;
  includeStayInSplit: boolean;
  onIncludeStayChange: (checked: boolean) => void;
  onStayTotalChange: (stayTotalInr: number) => void;
}

function getBudgetTierLabel(perNightInr: number): string {
  if (perNightInr <= 1800) return "budget hotels";
  if (perNightInr <= 4000) return "mid-range hotels";
  return "hotels";
}

export default function NearbyBudgetHotelsCard({
  destination,
  stops,
  totalPax,
  tripDays,
  cabEstimateTotal,
  includeStayInSplit,
  onIncludeStayChange,
  onStayTotalChange,
}: NearbyBudgetHotelsCardProps) {
  const venueSuggestions = useMemo(() => {
    const raw = [destination, ...stops].map((s) => s.trim()).filter(Boolean);
    const seen = new Set<string>();
    return raw.filter((item) => {
      const k = item.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [destination, stops]);

  const [targetVenue, setTargetVenue] = useState<string>(destination || "");
  const [budgetPerNight, setBudgetPerNight] = useState<number>(1500);
  const [rooms, setRooms] = useState<number>(() => Math.max(1, Math.ceil(Math.max(1, totalPax) / 2)));
  const [nights, setNights] = useState<number>(() => Math.max(1, tripDays - 1));

  // Sync default venue when destination changes and user hasn't picked a custom stop
  useEffect(() => {
    if (!targetVenue.trim() && destination.trim()) {
      setTargetVenue(destination.trim());
    }
  }, [destination, targetVenue]);

  // Keep default rooms sensible when passenger count changes
  useEffect(() => {
    setRooms(Math.max(1, Math.ceil(Math.max(1, totalPax) / 2)));
  }, [totalPax]);

  // Keep default nights sensible when trip duration changes
  useEffect(() => {
    setNights(Math.max(1, tripDays - 1));
  }, [tripDays]);

  const safeBudget = Math.max(0, Math.round(Number(budgetPerNight) || 0));
  const safeRooms = Math.max(1, Math.round(Number(rooms) || 1));
  const safeNights = Math.max(1, Math.round(Number(nights) || 1));
  const safePax = Math.max(1, Math.round(Number(totalPax) || 1));

  const stayTotal = safeRooms * safeNights * safeBudget;
  const perPersonStay = Math.round(stayTotal / safePax);
  const combinedTotal = Math.round(Math.max(0, cabEstimateTotal) + stayTotal);
  const combinedPerPerson = Math.round(combinedTotal / safePax);

  useEffect(() => {
    onStayTotalChange(stayTotal);
  }, [stayTotal, onStayTotalChange]);

  const cleanVenue = targetVenue.trim() || destination.trim() || "India";
  const tierLabel = getBudgetTierLabel(safeBudget);
  const mapsSearchQuery = `${tierLabel} near ${cleanVenue} under ${safeBudget} INR ${safeRooms} ${
    safeRooms === 1 ? "room" : "rooms"
  }`;
  const mapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    mapsSearchQuery
  )}`;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#DDF7ED] text-[#075E54] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172B2A] leading-tight">
              Nearby Budget Hotels Helper
            </h3>
            <p className="text-[11px] text-[#718096]">
              Estimate group stay from your own budget &amp; open live listings on Google Maps
            </p>
          </div>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F6F7F9] border border-[#E5EAF0] text-[#475569]">
          Planning Estimate Only
        </span>
      </div>

      {/* Venue / Stop selector */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-[#475569] flex items-center gap-1">
          <MapPin className="w-3 h-3 text-[#075E54]" />
          Target Venue / Stop / Destination
        </label>
        <input
          type="text"
          value={targetVenue}
          onChange={(e) => setTargetVenue(e.target.value)}
          placeholder="e.g. Jaipur, Agra & Taj Mahal"
          className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F6F7F9] focus:bg-white text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
        />
        {venueSuggestions.length > 1 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {venueSuggestions.map((venue) => {
              const active = targetVenue.trim().toLowerCase() === venue.toLowerCase();
              return (
                <button
                  key={venue}
                  type="button"
                  onClick={() => setTargetVenue(venue)}
                  className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#075E54] text-white border-[#075E54]"
                      : "bg-[#F6F7F9] text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
                  }`}
                >
                  {venue}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* User-entered budget, rooms & nights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1 text-[11px] text-[#475569]">
          <span className="font-semibold flex items-center gap-1">
            <IndianRupee className="w-3 h-3 text-[#075E54]" />
            Max Budget / Night (₹)
          </span>
          <input
            type="number"
            min={0}
            step={100}
            value={budgetPerNight}
            onChange={(e) => setBudgetPerNight(Math.max(0, Number(e.target.value) || 0))}
            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F6F7F9] focus:bg-white text-xs font-semibold text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
        </label>

        <label className="space-y-1 text-[11px] text-[#475569]">
          <span className="font-semibold flex items-center gap-1">
            <BedDouble className="w-3 h-3 text-[#075E54]" />
            Rooms
          </span>
          <input
            type="number"
            min={1}
            max={50}
            value={rooms}
            onChange={(e) => setRooms(Math.max(1, Number(e.target.value) || 1))}
            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F6F7F9] focus:bg-white text-xs font-semibold text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
        </label>

        <label className="space-y-1 text-[11px] text-[#475569]">
          <span className="font-semibold flex items-center gap-1">
            <Moon className="w-3 h-3 text-[#075E54]" />
            Nights
          </span>
          <input
            type="number"
            min={1}
            max={30}
            value={nights}
            onChange={(e) => setNights(Math.max(1, Number(e.target.value) || 1))}
            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F6F7F9] focus:bg-white text-xs font-semibold text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
        </label>
      </div>

      {/* Stay Estimate Summary */}
      <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-[#172B2A]">
            Est. Stay Total ({safeRooms} {safeRooms === 1 ? "room" : "rooms"} × {safeNights}{" "}
            {safeNights === 1 ? "night" : "nights"} × ₹{safeBudget.toLocaleString("en-IN")})
          </div>
          <div className="text-[11px] text-[#475569]">
            Per-person stay share ({safePax} pax):{" "}
            <strong className="text-[#075E54]">₹{perPersonStay.toLocaleString("en-IN")}</strong>
          </div>
        </div>
        <div className="text-right">
          <span className="text-lg font-bold text-[#075E54]">
            ₹{stayTotal.toLocaleString("en-IN")}
          </span>
        </div>
      </div>

      {/* Optional Cab + Stay Split Toggle + Google Maps CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-[#172B2A] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeStayInSplit}
            onChange={(e) => onIncludeStayChange(e.target.checked)}
            className="w-4 h-4 accent-[#075E54] rounded cursor-pointer"
          />
          <span className="font-medium">Include estimated stay in Group Fare Split</span>
        </label>

        <a
          href={mapsSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold transition-colors shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open in Google Maps
        </a>
      </div>

      {includeStayInSplit && (
        <div className="px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E5EAF0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#334155]">
          <span>
            Combined Est. <strong>Cab + Stay</strong>: ₹{Math.round(cabEstimateTotal).toLocaleString("en-IN")} + ₹
            {stayTotal.toLocaleString("en-IN")} ={" "}
            <strong className="text-[#075E54]">₹{combinedTotal.toLocaleString("en-IN")}</strong>
          </span>
          <span className="font-semibold text-[#075E54]">
            ₹{combinedPerPerson.toLocaleString("en-IN")}/person
          </span>
        </div>
      )}

      <p className="text-[10px] text-[#718096]">
        No hotel names or prices are fabricated here — Google Maps opens live listings matching your budget, venue &amp; room count.
      </p>
    </div>
  );
}
