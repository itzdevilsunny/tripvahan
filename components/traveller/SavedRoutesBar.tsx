"use client";

import React, { useEffect, useState } from "react";
import { Bookmark, BookmarkPlus, ArrowRight, X } from "lucide-react";

export interface SavedRouteItem {
  id: string;
  origin: string;
  destination: string;
  stops: string[];
  duration: string;
}

const STORAGE_KEY = "tripvahan_fav_routes_v1";

interface SavedRoutesBarProps {
  origin: string;
  destination: string;
  stops: string[];
  duration: string;
  onApplyRoute: (route: SavedRouteItem) => void;
}

export default function SavedRoutesBar({
  origin,
  destination,
  stops,
  duration,
  onApplyRoute,
}: SavedRoutesBarProps) {
  const [routes, setRoutes] = useState<SavedRouteItem[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRoutes(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persist = (next: SavedRouteItem[]) => {
    setRoutes(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const canSave = Boolean(origin.trim() && destination.trim());
  const alreadySaved = routes.some(
    (r) =>
      r.origin.toLowerCase() === origin.trim().toLowerCase() &&
      r.destination.toLowerCase() === destination.trim().toLowerCase()
  );

  const handleSave = () => {
    if (!canSave || alreadySaved) return;
    const item: SavedRouteItem = {
      id: `rt_${Date.now()}`,
      origin: origin.trim(),
      destination: destination.trim(),
      stops: stops.filter(Boolean),
      duration: duration || "1 Day",
    };
    persist([item, ...routes].slice(0, 8));
  };

  const handleRemove = (id: string) => {
    persist(routes.filter((r) => r.id !== id));
  };

  if (!canSave && routes.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] px-3.5 py-2.5 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] shrink-0">
        <Bookmark className="w-3.5 h-3.5 text-[#075E54]" />
        Saved Routes:
      </span>

      {canSave && !alreadySaved && (
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] cursor-pointer transition-colors"
        >
          <BookmarkPlus className="w-3 h-3" />
          Save {origin.trim()} → {destination.trim()}
        </button>
      )}

      {routes.map((r) => (
        <div
          key={r.id}
          className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-[#F6F7F9] border border-[#E5EAF0] text-[11px] text-[#172B2A]"
        >
          <button
            type="button"
            onClick={() => onApplyRoute(r)}
            className="inline-flex items-center gap-1 font-medium hover:text-[#075E54] cursor-pointer"
          >
            <span>{r.origin}</span>
            <ArrowRight className="w-2.5 h-2.5 text-[#075E54]" />
            <span>{r.destination}</span>
          </button>
          <button
            type="button"
            onClick={() => handleRemove(r.id)}
            aria-label={`Remove saved route ${r.origin} to ${r.destination}`}
            className="p-0.5 rounded-full text-slate-400 hover:text-red-600 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
