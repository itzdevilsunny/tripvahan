"use client";

import React from "react";

interface SkeletonCardsProps {
  count?: number;
}

export default function SkeletonCards({ count = 3 }: SkeletonCardsProps) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-[#E5EAF0] p-4 space-y-3 animate-pulse"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-40 bg-slate-200 rounded-lg" />
            <div className="h-5 w-20 bg-slate-200 rounded-full" />
          </div>
          <div className="flex items-center gap-3">
            <div className="w-16 h-12 bg-slate-200 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-3/4 bg-slate-200 rounded" />
              <div className="h-3 w-1/2 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="h-5 w-24 bg-slate-200 rounded-lg" />
            <div className="h-8 w-28 bg-slate-200 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
