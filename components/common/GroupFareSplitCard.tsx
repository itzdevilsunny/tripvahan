"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Users, Copy, Share2, Calculator } from "lucide-react";
import {
  computeGroupFareSplit,
  formatFareSplitShareText,
} from "@/lib/fareSplitAndSlab";
import { openWhatsAppWithText } from "@/lib/shareItinerary";
import { useToast } from "@/components/common/ToastProvider";

interface GroupFareSplitCardProps {
  title: string;
  totalAmountInr: number;
  defaultTravellersCount: number;
  defaultHalfWeightCount?: number;
  label?: string;
}

export default function GroupFareSplitCard({
  title,
  totalAmountInr,
  defaultTravellersCount,
  defaultHalfWeightCount = 0,
  label = "Group Fare Split Calculator",
}: GroupFareSplitCardProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<"equal" | "weighted">("equal");
  const [pax, setPax] = useState<number>(Math.max(1, defaultTravellersCount || 1));
  const [halfCount, setHalfCount] = useState<number>(Math.max(0, defaultHalfWeightCount || 0));

  useEffect(() => {
    setPax(Math.max(1, defaultTravellersCount || 1));
  }, [defaultTravellersCount]);

  useEffect(() => {
    setHalfCount(Math.min(Math.max(0, defaultHalfWeightCount || 0), Math.max(0, (defaultTravellersCount || 1) - 1)));
  }, [defaultHalfWeightCount, defaultTravellersCount]);

  const fullCount = Math.max(1, pax - halfCount);

  const split = useMemo(
    () =>
      computeGroupFareSplit({
        totalAmountInr,
        travellersCount: pax,
        mode,
        fullWeightCount: fullCount,
        halfWeightCount: mode === "weighted" ? halfCount : 0,
      }),
    [totalAmountInr, pax, mode, fullCount, halfCount]
  );

  if (totalAmountInr <= 0) return null;

  const shareText = formatFareSplitShareText({ title, split, mode });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast("Group fare split copied!", "success");
    } catch {
      showToast("Could not copy automatically — use WhatsApp Share.", "info");
    }
  };

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54]">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172B2A]">{label}</h3>
            <p className="text-[11px] text-[#718096]">
              Exact ₹{split.totalAmountInr.toLocaleString("en-IN")} split (20% advance / 80% balance)
            </p>
          </div>
        </div>

        <div className="flex bg-[#F7F8FA] p-0.5 rounded-xl border border-[#E5EAF0] text-[11px]">
          <button
            type="button"
            onClick={() => setMode("equal")}
            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
              mode === "equal" ? "bg-[#075E54] text-white" : "text-[#718096] hover:text-[#172B2A]"
            }`}
          >
            Equal
          </button>
          <button
            type="button"
            onClick={() => setMode("weighted")}
            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
              mode === "weighted" ? "bg-[#075E54] text-white" : "text-[#718096] hover:text-[#172B2A]"
            }`}
          >
            Weighted
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
          <span className="flex items-center gap-1.5 font-medium text-[#172B2A]">
            <Users className="w-3.5 h-3.5 text-[#075E54]" />
            Travellers
          </span>
          <input
            type="number"
            min={1}
            max={60}
            value={pax}
            onChange={(e) => {
              const nextPax = Math.max(1, Math.min(60, Number(e.target.value) || 1));
              setPax(nextPax);
              if (halfCount >= nextPax) setHalfCount(Math.max(0, nextPax - 1));
            }}
            className="w-16 px-2 py-1 rounded-lg border border-[#CBD5E1] bg-white text-right font-bold text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
        </label>

        {mode === "weighted" ? (
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
            <span className="font-medium text-[#172B2A]">Half-share (0.5×)</span>
            <input
              type="number"
              min={0}
              max={Math.max(0, pax - 1)}
              value={halfCount}
              onChange={(e) =>
                setHalfCount(
                  Math.max(0, Math.min(pax - 1, Number(e.target.value) || 0))
                )
              }
              className="w-16 px-2 py-1 rounded-lg border border-[#CBD5E1] bg-white text-right font-bold text-[#172B2A] focus:outline-none focus:border-[#075E54]"
            />
          </label>
        ) : (
          <div className="p-2.5 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex items-center justify-between">
            <span className="font-medium text-[#075E54]">Per Person</span>
            <span className="text-base font-black text-[#075E54]">
              ₹{split.equalPerPersonInr.toLocaleString("en-IN")}
            </span>
          </div>
        )}
      </div>

      {/* Breakdown Table */}
      <div className="space-y-1.5 text-xs">
        {split.shares.map((s) => (
          <div
            key={s.label}
            className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] flex flex-wrap items-center justify-between gap-2"
          >
            <span className="font-semibold text-[#172B2A]">
              {s.count} × {s.label}
            </span>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="text-[#075E54] font-bold">
                ₹{s.perShareInr.toLocaleString("en-IN")}/pax
              </span>
              <span className="text-[#718096]">
                Adv ₹{s.advanceShareInr.toLocaleString("en-IN")}
              </span>
              <span className="text-[#475569]">
                Bal ₹{s.balanceShareInr.toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        ))}
        {mode === "equal" && split.remainderInr > 0 && (
          <p className="text-[10px] text-[#718096]">
            +₹{split.remainderInr} rounding remainder applied to the organizer share so totals match exactly.
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#E5EAF0]">
        <button
          type="button"
          onClick={handleCopy}
          className="px-3 py-1.5 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] hover:bg-white text-[#172B2A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-[#075E54]" />
          <span>Copy Split</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppWithText(shareText)}
          className="px-3.5 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share Split</span>
        </button>
      </div>
    </section>
  );
}
