"use client";

import React, { useState } from "react";
import { Wallet } from "lucide-react";

interface DriverBataCardProps {
  hindi?: boolean;
}

export default function DriverBataCard({ hindi = false }: DriverBataCardProps) {
  const [bataTotal, setBataTotal] = useState(1500);
  const [receiptsTotal, setReceiptsTotal] = useState(0);
  const [cashAdvance, setCashAdvance] = useState(0);

  const netPayable = bataTotal + receiptsTotal - cashAdvance;

  return (
    <details className="group rounded-2xl border border-[#E5EAF0] bg-white overflow-hidden">
      <summary className="px-3.5 py-2.5 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5 text-[#075E54]" />
          {hindi ? "ड्राइवर भत्ता हिसाब (Bata Settlement)" : "Driver Bata Settlement Note"}
        </span>
        <span className="text-[11px] text-[#075E54] group-open:hidden">{hindi ? "खोलें" : "Open"}</span>
        <span className="text-[11px] text-[#718096] hidden group-open:inline">{hindi ? "छुपाएं" : "Hide"}</span>
      </summary>
      <div className="p-3.5 pt-2 border-t border-[#E5EAF0] space-y-2.5 text-[11px]">
        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "कुल भत्ता (₹)" : "Total Bata (₹)"}</span>
            <input
              type="number"
              min={0}
              value={bataTotal}
              onChange={(e) => setBataTotal(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "टोल/रसीद (₹)" : "Receipts (₹)"}</span>
            <input
              type="number"
              min={0}
              value={receiptsTotal}
              onChange={(e) => setReceiptsTotal(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
          <label className="space-y-1 text-[#475569]">
            <span>{hindi ? "नकद एडवांस (₹)" : "Cash Advance (₹)"}</span>
            <input
              type="number"
              min={0}
              value={cashAdvance}
              onChange={(e) => setCashAdvance(Number(e.target.value) || 0)}
              className="w-full px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A]"
            />
          </label>
        </div>

        <div className="p-2.5 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex items-center justify-between">
          <span className="text-[#334155]">
            {netPayable >= 0
              ? hindi
                ? "ड्राइवर को देय राशि"
                : "Net Payable to Driver"
              : hindi
              ? "ड्राइवर से वापसी राशि"
              : "Balance Recoverable"}
          </span>
          <strong className="text-sm text-[#075E54]">
            ₹{Math.abs(netPayable).toLocaleString("en-IN")}
          </strong>
        </div>
      </div>
    </details>
  );
}
