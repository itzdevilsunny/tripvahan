"use client";

import React, { useState } from "react";
import { Calculator } from "lucide-react";

interface FinalBillMeterProps {
  openingOdo?: string;
  closingOdo?: string;
  hindi?: boolean;
}

export default function FinalBillMeter({
  openingOdo = "",
  closingOdo = "",
  hindi = false,
}: FinalBillMeterProps) {
  const [includedKm, setIncludedKm] = useState(500);
  const [extraRate, setExtraRate] = useState(19);
  const [nightHalts, setNightHalts] = useState(0);
  const [haltFee, setHaltFee] = useState(500);
  const [advancePaid, setAdvancePaid] = useState(0);

  const openVal = Number(openingOdo) || 0;
  const closeVal = Number(closingOdo) || 0;
  const drivenKm = closeVal > openVal && openVal > 0 ? Math.round(closeVal - openVal) : 0;
  const extraKm = Math.max(0, drivenKm - includedKm);
  const extraKmCharge = extraKm * extraRate;
  const haltCharge = nightHalts * haltFee;
  const netAdditions = extraKmCharge + haltCharge;
  const balanceDue = Math.max(0, netAdditions - advancePaid);

  return (
    <details className="group rounded-2xl border border-[#E5EAF0] bg-white overflow-hidden">
      <summary className="px-3.5 py-2.5 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5 text-[#075E54]" />
          {hindi ? "अतिरिक्त किमी और फाइनल बिल मीटर" : "Live Extra-Km & Final Bill Meter"}
        </span>
        <span className="text-[11px] text-[#075E54] group-open:hidden">{hindi ? "खोलें" : "Open"}</span>
        <span className="text-[11px] text-[#718096] hidden group-open:inline">{hindi ? "छुपाएं" : "Hide"}</span>
      </summary>
      <div className="p-3.5 pt-2 border-t border-[#E5EAF0] space-y-2.5 text-[11px]">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "शामिल किमी" : "Included km"}</span>
            <input
              type="number"
              min={0}
              value={includedKm}
              onChange={(e) => setIncludedKm(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "एक्स्ट्रा ₹/किमी" : "Extra ₹/km"}</span>
            <input
              type="number"
              min={0}
              value={extraRate}
              onChange={(e) => setExtraRate(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "नाइट हॉल्ट" : "Night Halts"}</span>
            <input
              type="number"
              min={0}
              value={nightHalts}
              onChange={(e) => setNightHalts(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "हॉल्ट शुल्क (₹)" : "Halt Fee (₹)"}</span>
            <input
              type="number"
              min={0}
              value={haltFee}
              onChange={(e) => setHaltFee(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
        </div>

        <div className="p-2.5 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 text-[#334155]">
            <div>
              {hindi ? "कुल चला" : "Driven"}: <strong>{drivenKm} km</strong> ·{" "}
              {hindi ? "एक्स्ट्रा" : "Extra"}: <strong>{extraKm} km</strong> (₹
              {extraKmCharge.toLocaleString("en-IN")})
            </div>
            <div>
              {hindi ? "नाइट हॉल्ट" : "Night Halt"}: ₹{haltCharge.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-[#718096] block">
              {hindi ? "अतिरिक्त देय" : "Net Extras Due"}
            </span>
            <span className="text-sm font-bold text-[#075E54]">
              ₹{balanceDue.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 text-[#475569]">
          <span>{hindi ? "एक्स्ट्रा पर पहले से प्राप्त (₹)" : "Offset / Adjustment Paid (₹)"}</span>
          <input
            type="number"
            min={0}
            value={advancePaid}
            onChange={(e) => setAdvancePaid(Number(e.target.value) || 0)}
            className="w-28 px-2 py-1 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] text-right"
          />
        </label>
      </div>
    </details>
  );
}
