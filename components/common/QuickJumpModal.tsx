"use client";

import React, { useEffect, useState } from "react";
import { Search, Compass, Map, FileText, CalendarCheck, Briefcase, Truck, X } from "lucide-react";

type TabId = "explore" | "plan" | "offers" | "bookings" | "requests" | "partner_hub";

interface QuickJumpModalProps {
  onNavigate: (tab: TabId) => void;
}

const ITEMS: { id: TabId; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "explore", label: "Explore Corridors", desc: "Popular circuits & empty-leg return drops", icon: Compass },
  { id: "plan", label: "Plan a Trip", desc: "Multi-city route map, stops, convoy & itinerary", icon: Map },
  { id: "offers", label: "Cab Offers", desc: "Compare live quotes, vote poll & request tweaks", icon: FileText },
  { id: "bookings", label: "My Bookings", desc: "Live status stepper, Safety/SOS & vouchers", icon: CalendarCheck },
  { id: "requests", label: "Trip Requests Marketplace", desc: "Live open requests for fleet partners", icon: Briefcase },
  { id: "partner_hub", label: "Partner Hub", desc: "Fleet, rate cards, drivers & earnings", icon: Truck },
];

export default function QuickJumpModal({ onNavigate }: QuickJumpModalProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!open) return null;

  const filtered = ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.desc.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Jump"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E5EAF0] overflow-hidden"
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-[#E5EAF0]">
          <Search className="w-4 h-4 text-[#075E54] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page... (Ctrl+K)"
            className="flex-1 text-xs text-[#172B2A] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close quick jump"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-2 max-h-80 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="text-xs text-center text-[#718096] py-6">No matching pages.</p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F0FAF6] flex items-center gap-3 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#DDF7ED] text-[#075E54] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#172B2A]">{item.label}</p>
                    <p className="text-[11px] text-[#718096] truncate">{item.desc}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
