"use client";

import React, { useState } from "react";
import { Fuel, ExternalLink, Plus, RefreshCw, Zap } from "lucide-react";

interface HighwayStop {
  id: string;
  name: string;
  kind: "fuel" | "cng" | "ev";
  lat: number;
  lng: number;
  brand?: string;
  mapsUrl: string;
}

interface RouteFuelStopsCardProps {
  origin: string;
  destination: string;
  onAddStop?: (stopName: string) => void;
}

const FILTERS: Array<{ id: "all" | "fuel" | "cng" | "ev"; label: string }> = [
  { id: "all", label: "All" },
  { id: "fuel", label: "Petrol/Diesel" },
  { id: "cng", label: "CNG" },
  { id: "ev", label: "EV" },
];

export default function RouteFuelStopsCard({
  origin,
  destination,
  onAddStop,
}: RouteFuelStopsCardProps) {
  const [filter, setFilter] = useState<"all" | "fuel" | "cng" | "ev">("all");
  const [stops, setStops] = useState<HighwayStop[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const searchStops = async (selectedType = filter) => {
    if (!origin.trim() || !destination.trim()) return;
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const res = await fetch(
        `/api/route-fuel-stops?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(
          destination
        )}&type=${selectedType}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to fetch highway stops right now.");
        setStops([]);
        return;
      }
      setStops(Array.isArray(json.stops) ? json.stops : []);
    } catch (err: any) {
      setError(err?.message || "Network error searching highway stops.");
      setStops([]);
    } finally {
      setLoading(false);
    }
  };

  if (!origin.trim() || !destination.trim()) return null;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Fuel className="w-4 h-4 text-[#075E54]" />
          <span className="text-xs font-bold text-[#172B2A]">
            Highway Fuel, CNG &amp; EV Stops (OpenStreetMap)
          </span>
        </div>
        <button
          type="button"
          onClick={() => searchStops(filter)}
          disabled={loading}
          className="px-2.5 py-1 rounded-lg bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          {searched ? "Refresh Stops" : "Find Stops"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setFilter(f.id);
              if (searched) searchStops(f.id);
            }}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
              filter === f.id
                ? "bg-[#075E54] text-white border-[#075E54]"
                : "bg-[#F7F8FA] text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
          {error}
        </div>
      )}

      {searched && !loading && !error && stops.length === 0 && (
        <p className="text-[11px] text-[#64748B]">
          No mapped {filter === "all" ? "fuel/CNG/EV" : filter.toUpperCase()} stations found near the route midpoint on OpenStreetMap.
        </p>
      )}

      {stops.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
          {stops.map((st) => (
            <div
              key={st.id}
              className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#172B2A] truncate inline-flex items-center gap-1 max-w-full">
                  {st.kind === "ev" ? (
                    <Zap className="w-3 h-3 text-emerald-600 shrink-0" />
                  ) : (
                    <Fuel className="w-3 h-3 text-[#075E54] shrink-0" />
                  )}
                  <span className="truncate">{st.name}</span>
                </div>
                <span className="block text-[10px] text-[#64748B] uppercase">
                  {st.kind}
                  {st.brand ? ` · ${st.brand}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onAddStop && (
                  <button
                    type="button"
                    onClick={() => onAddStop(st.name)}
                    title="Add as route stop"
                    className="p-1.5 rounded-lg bg-white hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
                <a
                  href={st.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg bg-white hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54]"
                  title="Open Google Maps directions"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
