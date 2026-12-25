"use client";

import React, { useEffect, useState } from "react";
import { Compass, Car, ShieldCheck, Presentation, RotateCcw, X } from "lucide-react";
import { UserRole } from "@/lib/types";
import {
  SHOWCASE_EVENT,
  clearShowcaseQuotes,
  clearShowcaseTrips,
  isShowcaseModeEnabled,
  loadShowcaseQuotes,
  setShowcaseModeEnabled,
} from "@/lib/showcaseMode";
import { useToast } from "@/components/common/ToastProvider";

interface ShowcaseBarProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
}

const ROLES: { id: UserRole; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "traveller", label: "Traveller", icon: Compass },
  { id: "operator", label: "Fleet Partner", icon: Car },
  { id: "admin", label: "Admin", icon: ShieldCheck },
];

export default function ShowcaseBar({ currentRole, onRoleChange }: ShowcaseBarProps) {
  const { showToast } = useToast();
  const [enabled, setEnabled] = useState(false);
  const [quoteCount, setQuoteCount] = useState(0);

  useEffect(() => {
    const sync = () => {
      setEnabled(isShowcaseModeEnabled());
      setQuoteCount(loadShowcaseQuotes().length);
    };
    sync();
    window.addEventListener(SHOWCASE_EVENT, sync);
    return () => window.removeEventListener(SHOWCASE_EVENT, sync);
  }, []);

  if (!enabled) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-6 py-2 print:hidden">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold uppercase tracking-wider">
            <Presentation className="w-3 h-3" />
            Demo Showcase
          </span>
          <span className="hidden md:inline text-amber-900 font-medium">
            SEVA First Mode · No-login demo quotes stored in browser ({quoteCount})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ROLES.map(({ id, label, icon: Icon }) => {
            const active = currentRole === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onRoleChange(id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#075E54] text-white shadow-xs"
                    : "bg-white text-[#172B2A] border border-amber-200 hover:bg-amber-100/70"
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            );
          })}

          {quoteCount > 0 && (
            <button
              type="button"
              onClick={() => {
                clearShowcaseQuotes();
                clearShowcaseTrips();
                showToast("Demo Showcase trips & quotes cleared.", "info");
              }}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-amber-900 hover:bg-amber-100 flex items-center gap-1 cursor-pointer"
              title="Clear browser demo trips & quotes"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowcaseModeEnabled(false);
              showToast("Demo Showcase Mode turned off. Real auth & RLS active.", "info");
            }}
            aria-label="Exit Demo Showcase Mode"
            className="p-1 rounded-lg text-amber-900 hover:bg-amber-200/70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
