"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, ArrowRight, Clock, MapPin, RefreshCw, Route, Sparkles } from "lucide-react";
import { useToast } from "@/components/common/ToastProvider";
import {
  PARTNER_RATE_CARDS,
  TollPermitEstimate,
  VehicleRateCard,
  estimatePartnerCost,
  inferVehicleTier,
} from "@/lib/routeUtils";

const LeafletMapInner = dynamic(() => import("./LeafletMapInner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-56 sm:h-64 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] animate-pulse flex items-center justify-center text-xs text-[#718096]">
      Loading interactive map...
    </div>
  ),
});

export interface RouteLeg {
  from: string;
  to: string;
  distance_km: number;
  duration_hours: number;
  formatted_duration: string;
}

export interface RouteStopInfo {
  name: string;
  coords: [number, number];
  display_name?: string;
  leg_distance_km?: number;
  distance_from_pickup_km?: number;
  leg_duration?: string;
}

export interface RouteEstimateData {
  distance_km: number | null;
  duration_hours: number | null;
  formatted_duration: string | null;
  origin_coords: [number, number] | null;
  destination_coords: [number, number] | null;
  stop_coords: RouteStopInfo[];
  unresolved_stops?: string[];
  legs?: RouteLeg[];
  recommended_stop_order?: string[];
  is_order_recommended?: boolean;
  geometry: Array<[number, number]>;
  states_visited?: string[];
  crossed_states?: string[];
  toll_permit_by_tier?: Record<VehicleRateCard["id"], TollPermitEstimate>;
  source: "osrm_routing" | "haversine_estimate" | "geocoding_unresolved";
  message?: string;
}

interface RouteMapCostPanelProps {
  origin: string;
  destination: string;
  stops: string[];
  duration: string;
  circuitType: string;
  totalPax?: number;
  totalBags?: number;
  onDistanceResolved?: (distanceKm: number, oneWayKm: number, data: RouteEstimateData) => void;
  onRouteLoadingChange?: (loading: boolean) => void;
  onApplyRecommendedOrder?: (orderedStops: string[]) => void;
}

export default function RouteMapCostPanel({
  origin,
  destination,
  stops,
  duration,
  circuitType,
  totalPax = 4,
  totalBags = 4,
  onDistanceResolved,
  onRouteLoadingChange,
  onApplyRecommendedOrder,
}: RouteMapCostPanelProps) {
  const { showToast } = useToast();
  const [estimate, setEstimate] = useState<RouteEstimateData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recommendedTier = inferVehicleTier(totalPax, totalBags);
  const [selectedTier, setSelectedTier] = useState<VehicleRateCard["id"]>(recommendedTier);

  // Sync default tier when group size/luggage moves into a larger vehicle class
  useEffect(() => {
    setSelectedTier(recommendedTier);
  }, [recommendedTier]);

  const stopsKey = stops.join("|");

  const fetchRoute = useCallback(async () => {
    if (!origin.trim() || !destination.trim()) return;
    setLoading(true);
    onRouteLoadingChange?.(true);
    setError(null);
    try {
      const res = await fetch("/api/route-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin, destination, stops }),
      });

      const rawText = await res.text();
      let json: any = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        throw new Error(
          res.ok
            ? "Routing service returned an unexpected response."
            : `Routing service error (HTTP ${res.status}). Please retry in a moment.`
        );
      }

      if (!res.ok) {
        const msg = json?.message || json?.error || `Failed to calculate route estimate (HTTP ${res.status})`;
        setError(msg);
        setEstimate(null);
        showToast(msg, "error");
        return;
      }

      const data = json as RouteEstimateData;
      setEstimate(data);
      if (data.source === "geocoding_unresolved") {
        setError(data.message || "Could not resolve coordinates for one or more locations.");
      } else if (typeof data.distance_km === "number" && data.distance_km > 0) {
        const isRoundTrip = /round|circuit|multi/i.test(circuitType);
        const totalKm = isRoundTrip ? data.distance_km * 2 : data.distance_km;
        onDistanceResolved?.(totalKm, data.distance_km, data);
      }
    } catch (err: any) {
      const msg = err?.message || "Routing service unreachable";
      setError(msg);
      setEstimate(null);
    } finally {
      setLoading(false);
      onRouteLoadingChange?.(false);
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
    return estimatePartnerCost({
      oneWayDistanceKm: estimate.distance_km,
      duration,
      circuitType,
      tier: selectedTier,
    });
  }, [estimate, selectedTier, duration, circuitType]);

  const hasCoords = Boolean(estimate?.origin_coords && estimate?.destination_coords);
  const isRoundTrip = /round|circuit|multi/i.test(circuitType);

  const visibleTiers: VehicleRateCard["id"][] =
    recommendedTier === "coach" ? ["suv", "tempo", "coach"] : ["sedan", "suv", "tempo"];

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#DDF7ED] text-[#075E54] flex items-center justify-center">
            <Route className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#172B2A] leading-tight">
              Interactive Route Map &amp; Fare Estimate
            </h4>
            <p className="text-[11px] text-[#718096]">
              {estimate?.source === "osrm_routing"
                ? "Live OpenStreetMap + OSRM road directions"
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

      {estimate?.unresolved_stops && estimate.unresolved_stops.length > 0 && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 border border-[#E5EAF0] text-[11px] text-[#475569]">
          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Could not pin on map: <strong>{estimate.unresolved_stops.join(", ")}</strong>. Try adding the city or state name.
          </span>
        </div>
      )}

      {/* Stop Ordering Optimization Suggestion */}
      {estimate &&
        estimate.is_order_recommended === false &&
        Array.isArray(estimate.recommended_stop_order) &&
        estimate.recommended_stop_order.length > 1 &&
        onApplyRecommendedOrder && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F0FAF6] border border-[#075E54]/25 text-xs">
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[#075E54] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold text-[#075E54]">Smarter stop order available</p>
                <p className="text-[11px] text-[#475569] truncate">
                  {origin} → {estimate.recommended_stop_order.join(" → ")} → {destination}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onApplyRecommendedOrder(estimate.recommended_stop_order!)}
              className="px-2.5 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              Reorder
            </button>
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
          totalDistanceKm={estimate?.distance_km}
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
            <span className="text-[10px] text-[#718096] block">
              {isRoundTrip ? "Route Distance (One-Way / Circuit)" : "Verified Road Distance"}
            </span>
            <span className="font-bold text-[#172B2A]">
              {estimate.distance_km} km
              {isRoundTrip ? ` (≈ ${estimate.distance_km * 2} km round)` : ""}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
            <span className="text-[10px] text-[#718096] flex items-center gap-1">
              <Clock className="w-3 h-3" /> Estimated Drive Time
            </span>
            <span className="font-bold text-[#172B2A]">{estimate.formatted_duration || "—"}</span>
          </div>
        </div>
      ) : null}

      {/* Leg-by-Leg Breakdown */}
      {estimate?.legs && estimate.legs.length > 0 && (
        <div className="space-y-1.5 pt-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
            Leg-by-Leg Distances
          </p>
          <div className="space-y-1">
            {estimate.legs.map((leg, idx) => (
              <div
                key={`${leg.from}-${leg.to}-${idx}`}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0] text-[11px]"
              >
                <div className="flex items-center gap-1.5 min-w-0 text-[#172B2A] font-medium">
                  <span className="truncate">{leg.from}</span>
                  <ArrowRight className="w-3 h-3 text-[#718096] shrink-0" />
                  <span className="truncate">{leg.to}</span>
                </div>
                <span className="font-semibold text-[#075E54] shrink-0">
                  {leg.distance_km} km · {leg.formatted_duration}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vehicle Tier Selector + Partner Rate Card Breakdown */}
      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap gap-1.5">
          {visibleTiers.map((key) => {
            const card = PARTNER_RATE_CARDS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedTier(key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  selectedTier === key
                    ? "bg-[#075E54] text-white border-[#075E54]"
                    : "bg-white text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
                }`}
              >
                {card.label} · ₹{card.ratePerKm}/km
              </button>
            );
          })}
        </div>

        {costBreakdown ? (
          <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#475569]">
              <span>
                Vehicle &amp; Fuel ({costBreakdown.billableKm} billable km × ₹{costBreakdown.rateCard.ratePerKm})
              </span>
              <span className="font-semibold text-[#172B2A]">
                ₹{costBreakdown.fuelAndVehicle.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>
                Driver &amp; Night-Halt Allowance ({costBreakdown.days} day{costBreakdown.days > 1 ? "s" : ""})
              </span>
              <span className="font-semibold text-[#172B2A]">
                ₹{costBreakdown.driverAllowance.toLocaleString("en-IN")}
              </span>
            </div>
            {(() => {
              const tp = estimate?.toll_permit_by_tier?.[selectedTier];
              const permitInr = tp?.estimated_state_permit_inr || 0;
              const crossed = tp?.crossed_states || [];
              const displayTotal = costBreakdown.total + permitInr;
              return (
                <>
                  <div className="flex justify-between text-[#475569]">
                    <span>Estimated FASTag Tolls</span>
                    <span className="font-semibold text-[#172B2A]">
                      ₹{costBreakdown.estimatedTolls.toLocaleString("en-IN")}
                    </span>
                  </div>
                  {permitInr > 0 ? (
                    <div className="flex justify-between text-[#475569]">
                      <span>
                        Indicative State Permits ({crossed.length} border{crossed.length > 1 ? "s" : ""}:{" "}
                        {tp?.permit_breakdown.map((p) => p.code).join(", ")})
                      </span>
                      <span className="font-semibold text-[#172B2A]">
                        ₹{permitInr.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ) : (
                    <div className="flex justify-between text-[#475569]">
                      <span>State Border Permits</span>
                      <span className="font-semibold text-[#075E54]">Intra-state (₹0)</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#075E54]/20 text-sm font-bold text-[#075E54]">
                    <span>Estimated Partner Fare</span>
                    <span>₹{displayTotal.toLocaleString("en-IN")}</span>
                  </div>
                  <p className="text-[10px] text-[#475569]">
                    Typical verified fleet quotes: ₹{(costBreakdown.rangeMin + permitInr).toLocaleString("en-IN")} – ₹{(costBreakdown.rangeMax + permitInr).toLocaleString("en-IN")} (min {costBreakdown.rateCard.minKmPerDay} km/day standard).
                  </p>
                </>
              );
            })()}
          </div>
        ) : (
          <p className="text-[11px] text-[#718096]">
            Partner rate-card breakdown will appear once route distance is verified.
          </p>
        )}
      </div>
    </div>
  );
}
