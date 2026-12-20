"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, Clock, MapPin, RefreshCw, Route } from "lucide-react";
import { useToast } from "@/components/common/ToastProvider";

const LeafletMapInner = dynamic(() => import("./LeafletMapInner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-56 sm:h-64 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] animate-pulse flex items-center justify-center text-xs text-[#718096]">
      Loading interactive map...
    </div>
  ),
});

interface RouteEstimateData {
  distance_km: number | null;
  duration_hours: number | null;
  formatted_duration: string | null;
  origin_coords: [number, number] | null;
  destination_coords: [number, number] | null;
  stop_coords: Array<{ name: string; coords: [number, number]; display_name?: string }>;
  geometry: Array<[number, number]>;
  source: "osrm_routing" | "haversine_estimate" | "geocoding_unresolved";
  message?: string;
}

interface VehicleTierRate {
  label: string;
  ratePerKm: number;
  driverAllowancePerDay: number;
  tollFactorPerKm: number;
}

const VEHICLE_RATES: Record<string, VehicleTierRate> = {
  sedan: { label: "Sedan (Dzire / Etios)", ratePerKm: 13, driverAllowancePerDay: 400, tollFactorPerKm: 1.4 },
  suv: { label: "SUV (Innova Crysta)", ratePerKm: 19, driverAllowancePerDay: 500, tollFactorPerKm: 1.7 },
  tempo: { label: "Tempo Traveller (12-17S)", ratePerKm: 28, driverAllowancePerDay: 700, tollFactorPerKm: 2.3 },
};

function parseTripDays(duration: string): number {
  const match = String(duration || "").match(/(\d+)\s*day/i);
  if (match) return Math.max(1, Number(match[1]));
  return 1;
}

interface RouteMapCostPanelProps {
  origin: string;
  destination: string;
  stops: string[];
  duration: string;
  circuitType: string;
  onDistanceResolved?: (distanceKm: number) => void;
}

export default function RouteMapCostPanel({
  origin,
  destination,
  stops,
  duration,
  circuitType,
  onDistanceResolved,
}: RouteMapCostPanelProps) {
  const { showToast } = useToast();
  const [estimate, setEstimate] = useState<RouteEstimateData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tier, setTier] = useState<keyof typeof VEHICLE_RATES>("suv");

  const stopsKey = stops.join("|");

  const fetchRoute = useCallback(async () => {
    if (!origin.trim() || !destination.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/route-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin, destination, stops }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json.error || "Failed to calculate route estimate";
        setError(msg);
        setEstimate(null);
        showToast(msg, "error");
        return;
      }
      setEstimate(json as RouteEstimateData);
      if (json.source === "geocoding_unresolved") {
        setError(json.message || "Could not resolve coordinates for one or more locations.");
      } else if (typeof json.distance_km === "number" && json.distance_km > 0) {
        const isRoundTrip = /round|circuit|multi/i.test(circuitType);
        onDistanceResolved?.(isRoundTrip ? json.distance_km * 2 : json.distance_km);
      }
    } catch (err: any) {
      const msg = err?.message || "Routing service unreachable";
      setError(msg);
      setEstimate(null);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, destination, stopsKey, circuitType]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRoute();
    }, 350);
    return () => clearTimeout(timer);
  }, [fetchRoute]);

  const costBreakdown = useMemo(() => {
    if (!estimate || !estimate.distance_km) return null;
    const rate = VEHICLE_RATES[tier];
    const days = parseTripDays(duration);
    const isRoundTrip = /round|circuit|multi/i.test(circuitType);
    const actualKm = isRoundTrip ? estimate.distance_km * 2 : estimate.distance_km;
    const minBillableKm = days * 250;
    const billableKm = Math.max(actualKm, minBillableKm);

    const fuelAndVehicle = Math.round(billableKm * rate.ratePerKm);
    const driverAllowance = Math.round(days * rate.driverAllowancePerDay);
    const estimatedTolls = Math.round(actualKm * rate.tollFactorPerKm);
    const total = fuelAndVehicle + driverAllowance + estimatedTolls;

    return {
      days,
      actualKm,
      billableKm,
      fuelAndVehicle,
      driverAllowance,
      estimatedTolls,
      total,
      rateLabel: rate.label,
    };
  }, [estimate, tier, duration, circuitType]);

  const hasCoords = Boolean(estimate?.origin_coords && estimate?.destination_coords);

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#DDF7ED] text-[#075E54] flex items-center justify-center">
            <Route className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#172B2A] leading-tight">
              Interactive Route Map &amp; Cost Estimate
            </h4>
            <p className="text-[11px] text-[#718096]">
              {estimate?.source === "osrm_routing"
                ? "Live OpenStreetMap + OSRM road geometry"
                : estimate?.source === "haversine_estimate"
                ? "OSRM unreachable — showing road-adjusted straight-line estimate"
                : "Powered by OpenStreetMap / Nominatim"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchRoute}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] hover:bg-[#DDF7ED] text-[#075E54] text-[11px] font-semibold border border-[#E5EAF0] flex items-center gap-1 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {hasCoords ? (
        <LeafletMapInner
          originCoords={estimate!.origin_coords}
          destinationCoords={estimate!.destination_coords}
          stopCoords={estimate!.stop_coords || []}
          geometry={estimate!.geometry || []}
          originLabel={origin}
          destinationLabel={destination}
        />
      ) : (
        <div className="w-full h-40 rounded-2xl bg-[#F7F8FA] border border-dashed border-[#CBD5E1] flex flex-col items-center justify-center text-center px-4 gap-1.5">
          <MapPin className="w-5 h-5 text-[#94A3B8]" />
          <p className="text-xs font-medium text-[#475569]">
            {loading ? "Resolving route coordinates..." : "No verified map coordinates available"}
          </p>
          <p className="text-[11px] text-[#718096]">
            Enter recognizable Indian city names to load the OpenStreetMap polyline.
          </p>
        </div>
      )}

      {/* Distance / Duration Summary Strip */}
      {estimate?.distance_km ? (
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
            <span className="text-[10px] text-[#718096] block">Estimated Road Distance</span>
            <span className="font-bold text-[#172B2A]">{estimate.distance_km} km (one-way)</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
            <span className="text-[10px] text-[#718096] flex items-center gap-1">
              <Clock className="w-3 h-3" /> Estimated Drive Time
            </span>
            <span className="font-bold text-[#172B2A]">{estimate.formatted_duration || "—"}</span>
          </div>
        </div>
      ) : null}

      {/* Vehicle Tier Selector + Live Cost Breakdown */}
      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(VEHICLE_RATES) as Array<keyof typeof VEHICLE_RATES>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTier(key)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                tier === key
                  ? "bg-[#075E54] text-white border-[#075E54]"
                  : "bg-white text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
              }`}
            >
              {VEHICLE_RATES[key].label}
            </button>
          ))}
        </div>

        {costBreakdown ? (
          <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#475569]">
              <span>
                Vehicle &amp; Fuel ({costBreakdown.billableKm} billable km)
              </span>
              <span className="font-semibold text-[#172B2A]">
                ₹{costBreakdown.fuelAndVehicle.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>Driver &amp; Night-Halt Allowance ({costBreakdown.days} day{costBreakdown.days > 1 ? "s" : ""})</span>
              <span className="font-semibold text-[#172B2A]">
                ₹{costBreakdown.driverAllowance.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>Estimated Tolls &amp; State Permits</span>
              <span className="font-semibold text-[#172B2A]">
                ₹{costBreakdown.estimatedTolls.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#075E54]/20 text-sm font-bold text-[#075E54]">
              <span>Total Estimated Trip Cost</span>
              <span>₹{costBreakdown.total.toLocaleString("en-IN")}</span>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[#718096]">
            Cost breakdown will appear once route distance is verified.
          </p>
        )}
      </div>
    </div>
  );
}
