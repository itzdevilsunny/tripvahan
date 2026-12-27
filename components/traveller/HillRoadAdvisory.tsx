"use client";

import React from "react";
import { Mountain, ShieldAlert } from "lucide-react";

interface HillRoadAdvisoryProps {
  origin: string;
  destination: string;
  stops: string[];
  startDate: string;
}

const HILL_PATTERN = /(manali|shimla|kasol|dharamshala|dalhousie|mcleodganj|nainital|mussoorie|dehradun|rishikesh|auli|leh|ladakh|spiti|ooty|coorg|munnar|kodaikanal|darjeeling|gangtok|sikkim|shillong|mount abu|lonavala|mahabaleshwar)/i;

export default function HillRoadAdvisory({
  origin,
  destination,
  stops,
  startDate,
}: HillRoadAdvisoryProps) {
  const combined = `${origin} ${destination} ${stops.join(" ")}`;
  if (!HILL_PATTERN.test(combined)) return null;

  const month = startDate ? new Date(startDate).getMonth() : new Date().getMonth();
  const isWinter = month === 11 || month === 0 || month === 1;
  const isMonsoon = month >= 6 && month <= 8;

  const tips = [
    isWinter
      ? "Winter fog & black-ice caution: schedule hill climbs during daylight (7 AM–4 PM)."
      : isMonsoon
      ? "Monsoon landslide caution: keep buffer time and confirm route clearance with driver."
      : "Hill-climb tip: confirm working AC cut-off/hill-hold & verified experienced hill chauffeur.",
    "Pack motion-sickness tablets, warm layers & light snacks for ghat stretches.",
    "Verify vehicle tyres, brakes & coolant level before entering mountain roads.",
  ];

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
          <Mountain className="w-4 h-4 text-amber-700" />
          Hill-Road &amp; Season Safety Advisory
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-amber-800 border border-amber-200">
          <ShieldAlert className="w-3 h-3" />
          {isWinter ? "Winter Alert" : isMonsoon ? "Monsoon Alert" : "Ghat Route"}
        </span>
      </div>
      <ul className="space-y-1 text-[11px] text-amber-950/90 list-disc pl-4">
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}
