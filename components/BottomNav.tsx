"use client";

import React from "react";
import { Compass, Plus, Tag, Search, Car, CalendarCheck } from "lucide-react";
import { UserRole } from "@/lib/types";

export type TabType = "explore" | "plan" | "offers" | "requests" | "partner_hub" | "bookings";

interface BottomNavProps {
  currentTab: TabType;
  onTabChange: (tab: TabType) => void;
  role: UserRole;
  offersCount?: number;
  requestsCount?: number;
}

export default function BottomNav({
  currentTab,
  onTabChange,
  role,
  offersCount = 3,
  requestsCount = 8,
}: BottomNavProps) {
  if (role === "operator") {
    return (
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5EAF0] shadow-md py-1 safe-area-pb">
        <div className="max-w-xl mx-auto px-3 sm:px-4 flex items-center justify-around">
          {/* Open Trip Requests */}
          <button
            type="button"
            onClick={() => onTabChange("requests")}
            className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium relative transition-colors cursor-pointer ${
              currentTab === "requests"
                ? "text-[#075E54] font-semibold"
                : "text-[#718096] hover:text-[#172B2A]"
            }`}
          >
            <Search className="w-5 h-5 mb-0.5" />
            <span>Trip Requests</span>
            {requestsCount > 0 && (
              <span className="absolute top-0 right-2 min-w-[16px] h-4 px-1 bg-[#075E54] text-white rounded-full text-[9px] flex items-center justify-center font-bold">
                {requestsCount > 99 ? "99+" : requestsCount}
              </span>
            )}
          </button>

          {/* Partner Hub (Fleet, Compliance, Trip Sheets) */}
          <button
            type="button"
            onClick={() => onTabChange("partner_hub")}
            className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium transition-colors cursor-pointer ${
              currentTab === "partner_hub"
                ? "text-[#075E54] font-semibold"
                : "text-[#718096] hover:text-[#172B2A]"
            }`}
          >
            <Car className="w-5 h-5 mb-0.5" />
            <span>Partner Hub</span>
          </button>

          {/* Bookings */}
          <button
            type="button"
            onClick={() => onTabChange("bookings")}
            className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium transition-colors cursor-pointer ${
              currentTab === "bookings"
                ? "text-[#075E54] font-semibold"
                : "text-[#718096] hover:text-[#172B2A]"
            }`}
          >
            <CalendarCheck className="w-5 h-5 mb-0.5" />
            <span>Bookings</span>
          </button>

          {/* Explore */}
          <button
            type="button"
            onClick={() => onTabChange("explore")}
            className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium transition-colors cursor-pointer ${
              currentTab === "explore"
                ? "text-[#075E54] font-semibold"
                : "text-[#718096] hover:text-[#172B2A]"
            }`}
          >
            <Compass className="w-5 h-5 mb-0.5" />
            <span>Routes</span>
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5EAF0] shadow-md py-1 safe-area-pb">
      <div className="max-w-xl mx-auto px-3 sm:px-4 flex items-center justify-around">
        {/* Explore */}
        <button
          type="button"
          onClick={() => onTabChange("explore")}
          className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium transition-colors cursor-pointer ${
            currentTab === "explore"
              ? "text-[#075E54] font-semibold"
              : "text-[#718096] hover:text-[#172B2A]"
          }`}
        >
          <Compass className="w-5 h-5 mb-0.5" />
          <span>Explore</span>
        </button>

        {/* Plan Trip - Primary Action Button */}
        <button
          type="button"
          onClick={() => onTabChange("plan")}
          className="flex flex-col items-center justify-center -mt-4 group cursor-pointer"
        >
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center text-white shadow-sm transition-transform group-hover:scale-105 active:scale-95 ${
              currentTab === "plan"
                ? "bg-[#075E54] ring-4 ring-[#DDF7ED]"
                : "bg-[#075E54]"
            }`}
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </div>
          <span
            className={`text-[10px] font-medium mt-1 ${
              currentTab === "plan" ? "text-[#075E54] font-semibold" : "text-[#718096]"
            }`}
          >
            Plan Trip
          </span>
        </button>

        {/* Cab Offers (Traveler quotations) */}
        <button
          type="button"
          onClick={() => onTabChange("offers")}
          className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium relative transition-colors cursor-pointer ${
            currentTab === "offers"
              ? "text-[#075E54] font-semibold"
              : "text-[#718096] hover:text-[#172B2A]"
          }`}
        >
          <Tag className="w-5 h-5 mb-0.5" />
          <span>Cab Offers</span>
          {offersCount > 0 && (
            <span className="absolute top-0 right-2 min-w-[16px] h-4 px-1 bg-[#075E54] text-white rounded-full text-[9px] flex items-center justify-center font-bold">
              {offersCount > 99 ? "99+" : offersCount}
            </span>
          )}
        </button>

        {/* Bookings */}
        <button
          type="button"
          onClick={() => onTabChange("bookings")}
          className={`flex flex-col items-center justify-center py-1 px-3 text-[10px] font-medium transition-colors cursor-pointer ${
            currentTab === "bookings"
              ? "text-[#075E54] font-semibold"
              : "text-[#718096] hover:text-[#172B2A]"
          }`}
        >
          <CalendarCheck className="w-5 h-5 mb-0.5" />
          <span>Bookings</span>
        </button>
      </div>
    </nav>
  );
}
