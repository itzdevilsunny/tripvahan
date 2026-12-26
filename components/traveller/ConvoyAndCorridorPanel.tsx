"use client";

import React from "react";
import { Calendar, Coffee, Fuel, Zap, Users, Truck, ShieldCheck } from "lucide-react";
import {
  buildConvoyPlan,
  evaluateDateDemand,
  getHighwayStopsForRoute,
} from "@/lib/highwayAdvisor";

interface ConvoyAndCorridorPanelProps {
  origin: string;
  destination: string;
  stops: string[];
  startDate: string;
  paxCount: number;
  luggageBags: number;
}

function stopIcon(type: "dhaba" | "ev_charger" | "restroom" | "fuel") {
  if (type === "ev_charger") return <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
  if (type === "fuel") return <Fuel className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
  return <Coffee className="w-3.5 h-3.5 text-[#075E54] shrink-0" />;
}

export default function ConvoyAndCorridorPanel({
  origin,
  destination,
  stops,
  startDate,
  paxCount,
  luggageBags,
}: ConvoyAndCorridorPanelProps) {
  const demand = evaluateDateDemand(startDate);
  const highwayStops = getHighwayStopsForRoute(origin, destination, stops);
  const convoyPlan = buildConvoyPlan(paxCount, luggageBags);
  const totalConvoyVehicles = convoyPlan.reduce((sum, item) => sum + item.count, 0);
  const combinedRatePerKm = convoyPlan.reduce((sum, item) => sum + item.count * item.ratePerKm, 0);

  return (
    <div className="space-y-3">
      {/* #8 Peak / Long-Weekend Demand Indicator */}
      <div className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${demand.badgeClass}`}>
        <div className="flex items-center gap-2 min-w-0">
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold shrink-0">{demand.label}:</span>
          <span className="truncate opacity-90">{demand.reason}</span>
        </div>
      </div>

      {/* #1 Multi-Vehicle Convoy Planner (appears automatically for >16 pax or >14 bags) */}
      {convoyPlan.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-[#F0FAF6] border border-[#075E54]/25 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#075E54]">
              <Truck className="w-4 h-4" />
              <span>Recommended Convoy ({totalConvoyVehicles} Vehicles)</span>
            </div>
            <span className="text-[11px] font-semibold text-[#172B2A] bg-white px-2 py-0.5 rounded-full border border-[#E5EAF0]">
              ~₹{combinedRatePerKm}/km combined
            </span>
          </div>
          <p className="text-[11px] text-[#475569]">
            For {paxCount} travellers &amp; {luggageBags} bags, split comfortably under one single trip request:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {convoyPlan.map((item) => (
              <div
                key={item.vehicleLabel}
                className="px-3 py-2 rounded-xl bg-white border border-[#E5EAF0] flex items-center justify-between text-[11px]"
              >
                <span className="font-semibold text-[#172B2A] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#075E54]" />
                  {item.count}× {item.vehicleLabel}
                </span>
                <span className="text-[#718096]">₹{item.ratePerKm}/km</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* #6 Smart Highway Stops & Rest-Area Advisor */}
      <details className="group rounded-2xl border border-[#E5EAF0] bg-white overflow-hidden">
        <summary className="px-4 py-2.5 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#075E54]" />
            Trusted Highway Stops &amp; EV / Rest Areas ({highwayStops.length})
          </span>
          <span className="text-[11px] text-[#075E54] group-open:hidden">View</span>
          <span className="text-[11px] text-[#718096] hidden group-open:inline">Hide</span>
        </summary>
        <div className="px-4 pb-3 pt-1 border-t border-[#E5EAF0] space-y-2">
          {highwayStops.map((s) => (
            <div key={s.name} className="flex items-start gap-2.5 text-xs pt-1.5">
              {stopIcon(s.type)}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-[#172B2A]">{s.name}</span>
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-[#F7F8FA] border border-[#E5EAF0] text-[#475569]">
                    {s.highway}
                  </span>
                </div>
                <p className="text-[11px] text-[#718096]">{s.note}</p>
              </div>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
