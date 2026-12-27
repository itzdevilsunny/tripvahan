"use client";

import React from "react";
import { X, ShieldCheck, Star, Car, CheckCircle2, XCircle, Clock } from "lucide-react";
import { Quotation } from "@/lib/types";

interface OperatorProfileDrawerProps {
  quotation: Quotation;
  onClose: () => void;
  onSelect: (quotation: Quotation) => void;
}

export default function OperatorProfileDrawer({
  quotation,
  onClose,
  onSelect,
}: OperatorProfileDrawerProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-[#E5EAF0] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#F7F8FA] border-b border-[#E5EAF0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#075E54] text-white flex items-center justify-center shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-[#172B2A] truncate">
                {quotation.operator_name}
              </h3>
              <span className="text-[11px] text-[#075E54] font-semibold inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified Yellow-Plate Partner
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white flex items-center justify-center text-[#718096] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="text-sm font-bold text-[#172B2A] inline-flex items-center gap-1 justify-center">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {quotation.operator_rating || "New"}
              </span>
              <span className="block text-[10px] text-[#718096] mt-0.5">
                {quotation.reviews_count || 0} reviews
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="text-sm font-bold text-[#172B2A] block">
                {quotation.model_year || "—"}
              </span>
              <span className="block text-[10px] text-[#718096] mt-0.5">Vehicle year</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="text-sm font-bold text-[#075E54] inline-flex items-center gap-1 justify-center">
                <Clock className="w-3.5 h-3.5" />
                {quotation.validity_hours || 48}h
              </span>
              <span className="block text-[10px] text-[#718096] mt-0.5">Quote validity</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex items-center justify-between">
            <div>
              <span className="font-bold text-[#172B2A] block">{quotation.vehicle_name}</span>
              <span className="text-[11px] text-[#475569]">
                {quotation.vehicle_category} · {quotation.vehicle_reg}
              </span>
            </div>
            <span className="text-base font-bold text-[#075E54]">
              ₹{quotation.total_quote.toLocaleString("en-IN")}
            </span>
          </div>

          {quotation.inclusions?.length > 0 && (
            <div className="space-y-1">
              <span className="font-semibold text-[#172B2A] block">Included</span>
              <ul className="space-y-1">
                {quotation.inclusions.slice(0, 4).map((item, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11px] text-[#475569]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {quotation.exclusions?.length > 0 && (
            <div className="space-y-1">
              <span className="font-semibold text-[#172B2A] block">Excluded</span>
              <ul className="space-y-1">
                {quotation.exclusions.slice(0, 3).map((item, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11px] text-[#475569]">
                    <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onSelect(quotation);
            }}
            className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white font-semibold text-xs cursor-pointer transition-colors"
          >
            Select This Quote — ₹{quotation.total_quote.toLocaleString("en-IN")}
          </button>
        </div>
      </div>
    </div>
  );
}
