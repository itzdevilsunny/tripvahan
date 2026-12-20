"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f6fa] px-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E5EAF0] p-6 shadow-sm text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center text-red-600">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#172B2A]">Something went wrong</h2>
          <p className="text-xs text-[#718096]">
            {error.message || "An unexpected error occurred while loading Tripvahan."}
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#075E54] text-white text-xs font-semibold hover:bg-[#064e46] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Try again
        </button>
      </div>
    </div>
  );
}
