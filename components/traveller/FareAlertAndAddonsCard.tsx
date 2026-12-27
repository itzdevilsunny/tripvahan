"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellOff, ExternalLink, Fuel, Baby, PawPrint, Accessibility, Luggage } from "lucide-react";

interface FareAlert {
  id: string;
  route: string;
  targetInr: number;
}

interface FareAlertAndAddonsCardProps {
  origin: string;
  destination: string;
  stops: string[];
  estimatedTotal: number;
  selectedAddons: string[];
  onToggleAddon: (addon: string) => void;
}

const ALERT_KEY = "tripvahan_fare_alerts_v1";

const ADDON_OPTIONS = [
  { id: "Child Seat", label: "Child Seat", icon: Baby },
  { id: "Pet-Friendly Cab", label: "Pet-Friendly", icon: PawPrint },
  { id: "Wheelchair Assist", label: "Wheelchair", icon: Accessibility },
  { id: "Extra Roof Carrier", label: "Extra Carrier", icon: Luggage },
];

export default function FareAlertAndAddonsCard({
  origin,
  destination,
  stops,
  estimatedTotal,
  selectedAddons,
  onToggleAddon,
}: FareAlertAndAddonsCardProps) {
  const [alerts, setAlerts] = useState<FareAlert[]>([]);
  const [alertTarget, setAlertTarget] = useState<string>("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ALERT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setAlerts(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistAlerts = (next: FareAlert[]) => {
    setAlerts(next);
    try {
      window.localStorage.setItem(ALERT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const routeLabel = `${origin.trim()} → ${destination.trim()}`;
  const existingAlert = alerts.find((a) => a.route === routeLabel);

  const handleToggleAlert = () => {
    if (existingAlert) {
      persistAlerts(alerts.filter((a) => a.route !== routeLabel));
      return;
    }
    const target = Number(alertTarget) || Math.round(Math.max(1000, estimatedTotal * 0.9));
    persistAlerts([{ id: `fa_${Date.now()}`, route: routeLabel, targetInr: target }, ...alerts].slice(0, 6));
    setAlertTarget("");
  };

  // #5 Full Multi-Stop Route in Google Maps
  const cleanOrigin = origin.trim() || "New Delhi";
  const cleanDest = destination.trim() || "Jaipur";
  const cleanStops = stops.map((s) => s.trim()).filter(Boolean);
  const gmapsParams = new URLSearchParams({
    api: "1",
    origin: cleanOrigin,
    destination: cleanDest,
  });
  if (cleanStops.length > 0) {
    gmapsParams.set("waypoints", cleanStops.join("|"));
  }
  const fullRouteMapsUrl = `https://www.google.com/maps/dir/?${gmapsParams.toString()}`;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      {/* #5 Full Multi-Stop Google Maps Preview */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5EAF0]">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#172B2A]">Full Multi-Stop Route &amp; Extras</p>
          <p className="text-[11px] text-[#718096] inline-flex items-center gap-1 mt-0.5">
            <Fuel className="w-3 h-3 text-[#075E54]" />
            Interstate rates vary by state diesel/CNG tariffs &amp; hill climbs
          </p>
        </div>
        <a
          href={fullRouteMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[11px] font-semibold shrink-0 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open Full Route in Maps
        </a>
      </div>

      {/* #2 Optional Add-On Selector */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-[#475569] block">Special Add-Ons (optional)</span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {ADDON_OPTIONS.map(({ id, label, icon: Icon }) => {
            const active = selectedAddons.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onToggleAddon(id)}
                className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#075E54] text-white border-[#075E54]"
                    : "bg-[#F6F7F9] text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* #1 In-App Fare Alert */}
      <div className="pt-2 border-t border-[#E5EAF0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {!existingAlert && (
            <input
              type="number"
              min={500}
              step={500}
              value={alertTarget}
              onChange={(e) => setAlertTarget(e.target.value)}
              placeholder={`Target ₹ (e.g. ${Math.round(estimatedTotal * 0.9)})`}
              className="w-40 px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F6F7F9] text-[11px] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
            />
          )}
          {existingAlert && (
            <span className="text-[11px] font-medium text-[#075E54] truncate">
              Alert set for ≤ ₹{existingAlert.targetInr.toLocaleString("en-IN")} on this route
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleToggleAlert}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer transition-colors shrink-0 ${
            existingAlert
              ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
              : "bg-white border-[#075E54]/30 text-[#075E54] hover:bg-[#DDF7ED]/60"
          }`}
        >
          {existingAlert ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
          {existingAlert ? "Remove Fare Alert" : "Save Fare Alert"}
        </button>
      </div>
    </div>
  );
}
