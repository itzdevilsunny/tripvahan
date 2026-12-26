"use client";

import React from "react";
import { Repeat, ArrowRight } from "lucide-react";

interface EmptyLegRoute {
  origin: string;
  destination: string;
  distanceKm: number;
  typicalSaving: string;
  vehicleHint: string;
}

const EMPTY_LEG_CORRIDORS: EmptyLegRoute[] = [
  {
    origin: "Jaipur",
    destination: "New Delhi",
    distanceKm: 280,
    typicalSaving: "Up to 35% off return drop",
    vehicleHint: "SUV / Tempo Traveller",
  },
  {
    origin: "Agra",
    destination: "New Delhi",
    distanceKm: 230,
    typicalSaving: "Up to 30% off return drop",
    vehicleHint: "Sedan / SUV",
  },
  {
    origin: "Manali",
    destination: "Chandigarh",
    distanceKm: 300,
    typicalSaving: "Up to 35% off return drop",
    vehicleHint: "Innova / Tempo",
  },
  {
    origin: "Pune",
    destination: "Mumbai",
    distanceKm: 155,
    typicalSaving: "Up to 30% off return drop",
    vehicleHint: "Sedan / Ertiga",
  },
];

interface EmptyLegDealsPanelProps {
  onSelectOneWay: (origin: string, destination: string, distanceKm: number) => void;
}

export default function EmptyLegDealsPanel({ onSelectOneWay }: EmptyLegDealsPanelProps) {
  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#172B2A] flex items-center gap-2">
            <Repeat className="w-4 h-4 text-[#075E54]" />
            One-Way Return / Empty-Leg Corridors
          </h2>
          <p className="text-xs text-[#718096]">
            Request discounted one-way drops along popular fleet return routes
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {EMPTY_LEG_CORRIDORS.map((item) => (
          <button
            key={`${item.origin}-${item.destination}`}
            type="button"
            onClick={() => onSelectOneWay(item.origin, item.destination, item.distanceKm)}
            className="text-left p-3.5 rounded-2xl bg-white border border-[#E5EAF0] hover:border-[#075E54] hover:shadow-xs transition-all space-y-2 cursor-pointer group"
          >
            <span className="inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {item.typicalSaving}
            </span>
            <div className="text-sm font-bold text-[#172B2A] flex items-center gap-1.5">
              <span>{item.origin}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#075E54] group-hover:translate-x-0.5 transition-transform" />
              <span>{item.destination}</span>
            </div>
            <p className="text-[11px] text-[#718096]">
              ~{item.distanceKm} km one-way · {item.vehicleHint}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}
