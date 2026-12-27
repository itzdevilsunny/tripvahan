"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navigation, Radio, Square, AlertCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface LiveGpsShareControlProps {
  bookingId: string;
  hindi?: boolean;
}

export default function LiveGpsShareControl({
  bookingId,
  hindi = false,
}: LiveGpsShareControlProps) {
  const [sharing, setSharing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pingCount, setPingCount] = useState(0);
  const watchIdRef = useRef<number | null>(null);
  const lastSentRef = useRef<number>(0);

  const sendPing = useCallback(
    async (pos: GeolocationPosition, force = false) => {
      const now = Date.now();
      if (!force && now - lastSentRef.current < 15000) return;
      lastSentRef.current = now;

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

        const speedKmh =
          typeof pos.coords.speed === "number" && pos.coords.speed >= 0
            ? Math.round(pos.coords.speed * 3.6 * 10) / 10
            : null;

        const res = await fetch(`/api/bookings/${bookingId}/breadcrumbs`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            heading: typeof pos.coords.heading === "number" ? pos.coords.heading : null,
            speed_kmh: speedKmh,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setErrorMsg(json.error || (hindi ? "लोकेशन भेजने में त्रुटि" : "Failed to publish GPS ping"));
          return;
        }
        setErrorMsg(null);
        setPingCount((c) => c + 1);
        setStatusMsg(
          hindi
            ? `लाइव लोकेशन अपडेट: ${new Date().toLocaleTimeString("en-IN")}`
            : `Last ping sent at ${new Date().toLocaleTimeString("en-IN")}`
        );
      } catch (err: any) {
        setErrorMsg(err?.message || (hindi ? "नेटवर्क त्रुटि" : "Network error sending GPS ping"));
      }
    },
    [bookingId, hindi]
  );

  const stopSharing = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharing(false);
  }, []);

  useEffect(() => {
    return () => stopSharing();
  }, [stopSharing]);

  const startSharing = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMsg(
        hindi ? "इस ब्राउज़र में GPS उपलब्ध नहीं है।" : "Geolocation is not supported in this browser."
      );
      return;
    }
    setErrorMsg(null);
    setSharing(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        sendPing(pos, false);
      },
      (err) => {
        setErrorMsg(
          err.message ||
            (hindi ? "GPS अनुमति अस्वीकृत या अनुपलब्ध।" : "Location permission denied or unavailable.")
        );
        stopSharing();
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  };

  const handleManualPing = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMsg(
        hindi ? "इस ब्राउज़र में GPS उपलब्ध नहीं है।" : "Geolocation is not supported in this browser."
      );
      return;
    }
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => sendPing(pos, true),
      (err) =>
        setErrorMsg(
          err.message ||
            (hindi ? "GPS अनुमति अस्वीकृत या अनुपलब्ध।" : "Location permission denied or unavailable.")
        ),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  return (
    <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-2 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#075E54] inline-flex items-center gap-1.5">
          <Radio className={`w-3.5 h-3.5 ${sharing ? "text-emerald-600 animate-pulse" : "text-slate-400"}`} />
          {hindi ? "लाइव ड्राइवर GPS शेयरिंग" : "Live Driver GPS Sharing"}
          {pingCount > 0 && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54]">
              {pingCount} sent
            </span>
          )}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleManualPing}
            className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] hover:bg-[#DDF7ED] border border-[#E5EAF0] text-[#075E54] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Navigation className="w-3 h-3" />
            {hindi ? "अभी पिंग भेजें" : "Ping Now"}
          </button>
          {sharing ? (
            <button
              type="button"
              onClick={stopSharing}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Square className="w-3 h-3" />
              {hindi ? "रोकें" : "Stop"}
            </button>
          ) : (
            <button
              type="button"
              onClick={startSharing}
              className="px-2.5 py-1 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Radio className="w-3 h-3" />
              {hindi ? "लाइव शुरू करें" : "Start Live"}
            </button>
          )}
        </div>
      </div>

      {statusMsg && <p className="text-[10px] text-[#075E54] font-medium">{statusMsg}</p>}
      {errorMsg && (
        <p className="text-[10px] text-amber-800 inline-flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
}
