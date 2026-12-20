import React from "react";
import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f6fa] px-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E5EAF0] p-6 shadow-sm text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-[#DDF7ED] flex items-center justify-center text-[#075E54]">
          <Compass className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#172B2A]">Page not found</h2>
          <p className="text-xs text-[#718096]">
            The page you requested does not exist or has moved.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#075E54] text-white text-xs font-semibold hover:bg-[#064e46] transition-colors"
        >
          Back to Tripvahan
        </Link>
      </div>
    </div>
  );
}
