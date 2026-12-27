"use client";

import React, { useState } from "react";
import { CloudSun, AlertTriangle, RefreshCw, Wind } from "lucide-react";

interface WaypointWeather {
  place: string;
  temperatureC: number;
  windSpeedKmh: number;
  precipitationMm: number;
  visibilityM: number | null;
  condition: string;
  severity: "clear" | "caution" | "warning";
  advisory: string;
}

interface RouteWeatherCardProps {
  origin: string;
  destination: string;
  stops: string[];
}

export default function RouteWeatherCard({
  origin,
  destination,
  stops,
}: RouteWeatherCardProps) {
  const [waypoints, setWaypoints] = useState<WaypointWeather[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);

  const checkWeather = async () => {
    const places = [origin, ...stops.slice(0, 3), destination]
      .map((s) => s.trim())
      .filter(Boolean);
    if (places.length === 0) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/route-weather?places=${encodeURIComponent(places.join(","))}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Live weather unavailable.");
        return;
      }
      setWaypoints(Array.isArray(json.waypoints) ? json.waypoints : []);
      setFetchedAt(json.fetched_at || null);
    } catch (err: any) {
      setError(err?.message || "Network error loading live weather.");
    } finally {
      setLoading(false);
    }
  };

  if (!origin.trim() || !destination.trim()) return null;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CloudSun className="w-4 h-4 text-[#075E54]" />
          <span className="text-xs font-bold text-[#172B2A]">
            Live Route Weather (Open-Meteo)
          </span>
        </div>
        <button
          type="button"
          onClick={checkWeather}
          disabled={loading}
          className="px-2.5 py-1 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          {waypoints.length > 0 ? "Refresh Weather" : "Check Live Weather"}
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
          {error}
        </div>
      )}

      {waypoints.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {waypoints.map((w) => (
            <div
              key={w.place}
              className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                w.severity === "warning"
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : w.severity === "caution"
                  ? "bg-sky-50 border-sky-200 text-sky-950"
                  : "bg-[#F7F8FA] border-[#E5EAF0] text-[#172B2A]"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold truncate">{w.place}</span>
                <span className="font-bold shrink-0">{w.temperatureC}°C</span>
              </div>
              <div className="flex items-center justify-between text-[10px] opacity-80">
                <span>{w.condition}</span>
                <span className="inline-flex items-center gap-0.5">
                  <Wind className="w-3 h-3" /> {w.windSpeedKmh} km/h
                </span>
              </div>
              <div className="text-[10px] flex items-start gap-1 leading-snug">
                {w.severity !== "clear" && <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />}
                <span>{w.advisory}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {fetchedAt && (
        <p className="text-[10px] text-[#718096]">
          Live observation fetched at {new Date(fetchedAt).toLocaleTimeString("en-IN")} via Open-Meteo.
        </p>
      )}
    </div>
  );
}
