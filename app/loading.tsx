import React from "react";

export default function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f6fa] px-4">
      <div className="w-full max-w-xl space-y-4">
        <div className="h-14 rounded-2xl bg-white border border-[#E5EAF0] animate-pulse" />
        <div className="h-44 rounded-2xl bg-white border border-[#E5EAF0] animate-pulse" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-28 rounded-2xl bg-white border border-[#E5EAF0] animate-pulse" />
          <div className="h-28 rounded-2xl bg-white border border-[#E5EAF0] animate-pulse" />
        </div>
      </div>
    </div>
  );
}
