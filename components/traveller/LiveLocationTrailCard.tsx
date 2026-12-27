"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MapPin, RefreshCw, Share2, ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Booking } from "@/lib/types";

interface Breadcrumb {
  id: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed_kmh: number | null;
  recorded_at: string;
}

interface LiveLocationTrailCardProps {
  booking: Booking;
}

export default function LiveLocationTrailCard({ booking }: LiveLocationTrailCardProps) {
  const [latest, setLatest] = useState<Breadcrumb | null>(null);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTrail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/bookings/${booking.id}/breadcrumbs`, { headers });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Live location unavailable");
        return;
      }
      setLatest(json.latest || null);
      setCount(Array.isArray(json.data) ? json.data.length : 0);
    } catch (err: any) {
      setError(err?.message || "Network error checking live location");
    } finally {
      setLoading(false);
    }
  }, [booking.id]);

  useEffect(() => {
    loadTrail();
  }, [loadTrail]);

  const mapsUrl = latest
    ? `https://www.google.com/maps/search/?api=1&query=${latest.lat},${latest.lng}`
    : null;

  const handleShare = () => {
    if (!latest || !mapsUrl) return;
    const msg = [
      `Live Location — Tripvahan #${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      `Updated: ${new Date(latest.recorded_at).toLocaleString("en-IN")}`,
      latest.speed_kmh !== null ? `Speed: ${latest.speed_kmh} km/h` : "",
      `Pin: ${mapsUrl}`,
    ]
      .filter(Boolean)
      .join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="p-2.5 rounded-xl bg-[#F0FAF6]/70 border border-[#075E54]/20 space-y-1.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[#075E54] inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" />
          Live Driver Location {count > 0 ? `(${count} ping${count === 1 ? "" : "s"})` : ""}
        </span>
        <button
          type="button"
          onClick={loadTrail}
          disabled={loading}
          className="px-2 py-0.5 rounded-md bg-white border border-[#E5EAF0] text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error ? (
        <p className="text-[10px] text-amber-800">{error}</p>
      ) : latest && mapsUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-[#475569]">
            Updated {new Date(latest.recorded_at).toLocaleTimeString("en-IN")}
            {latest.speed_kmh !== null ? ` · ${latest.speed_kmh} km/h` : ""}
          </span>
          <div className="flex items-center gap-1.5">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2 py-0.5 rounded-md bg-white border border-[#E5EAF0] text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" /> Open Pin
            </a>
            <button
              type="button"
              onClick={handleShare}
              className="px-2 py-0.5 rounded-md bg-[#075E54] text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3 h-3" /> Share
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[10px] text-[#64748B]">
          No live GPS pings published yet. Driver can enable Live GPS in the Trip Sheet during the journey.
        </p>
      )}
    </div>
  );
}
