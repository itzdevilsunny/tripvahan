"use client";

import React from "react";
import { Share2, Copy } from "lucide-react";
import { useToast } from "@/components/common/ToastProvider";
import { openWhatsAppWithText } from "@/lib/shareItinerary";

interface GroupShareBarProps {
  title?: string;
  subtitle?: string;
  shareText: string;
  compact?: boolean;
}

export default function GroupShareBar({
  title = "Share with Group",
  subtitle = "Send a clean summary to family or teammates before booking.",
  shareText,
  compact = false,
}: GroupShareBarProps) {
  const { showToast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast("Trip summary copied to clipboard!", "success");
    } catch {
      showToast("Could not copy automatically — please use WhatsApp Share.", "info");
    }
  };

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5EAF0]">
        <span className="text-[11px] font-medium text-[#718096] mr-auto">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] hover:bg-white text-[#172B2A] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-[#075E54]" />
          <span>Copy Summary</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppWithText(shareText)}
          className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>WhatsApp</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl bg-white border border-[#E5EAF0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-bold text-[#172B2A]">{title}</div>
        <div className="text-[11px] text-[#718096] truncate">{subtitle}</div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          className="px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] hover:bg-white text-[#172B2A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-[#075E54]" />
          <span>Copy Summary</span>
        </button>
        <button
          type="button"
          onClick={() => openWhatsAppWithText(shareText)}
          className="px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>WhatsApp Summary</span>
        </button>
      </div>
    </div>
  );
}
