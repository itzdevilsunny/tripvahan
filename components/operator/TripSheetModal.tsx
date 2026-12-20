"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Gauge,
  KeyRound,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { Booking, TripSheet } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/common/ToastProvider";

interface Props {
  booking: Booking;
  onClose: () => void;
  onUpdated?: () => void;
}

export default function TripSheetModal({ booking, onClose, onUpdated }: Props) {
  const { showToast } = useToast();
  const [sheet, setSheet] = useState<TripSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Driver assignment form
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [driverLicense, setDriverLicense] = useState("");

  // Start / End OTP forms
  const [startOtp, setStartOtp] = useState("");
  const [odoStart, setOdoStart] = useState("");
  const [endOtp, setEndOtp] = useState("");
  const [odoEnd, setOdoEnd] = useState("");
  const [tripNotes, setTripNotes] = useState("");

  const getHeaders = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
    return headers;
  }, []);

  const loadSheet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/trip-sheet`, { headers });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load trip sheet");
        return;
      }
      const data: TripSheet | null = json.data || null;
      setSheet(data);
      if (data) {
        setDriverName(data.driver_name || "");
        setDriverPhone(data.driver_phone || "");
        setDriverLicense(data.driver_license_no || "");
        if (data.odometer_start_km !== null) setOdoStart(String(data.odometer_start_km));
        if (data.odometer_end_km !== null) setOdoEnd(String(data.odometer_end_km));
        if (data.trip_notes) setTripNotes(data.trip_notes);
      }
    } catch (err: any) {
      setError(err?.message || "Network error loading trip sheet");
    } finally {
      setLoading(false);
    }
  }, [booking.id, getHeaders]);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  const handleAssignDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/trip-sheet`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          driver_name: driverName,
          driver_phone: driverPhone,
          driver_license_no: driverLicense,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Failed to assign driver", "error");
        return;
      }
      setSheet(json.data);
      showToast(json.message || "Driver assigned and Start OTP sent to traveller.", "success");
      onUpdated?.();
    } catch (err: any) {
      showToast(err?.message || "Network error assigning driver", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/trip-sheet`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "start_trip",
          otp: startOtp,
          odometer_start_km: odoStart === "" ? null : Number(odoStart),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Start OTP verification failed", "error");
        return;
      }
      setSheet(json.data);
      setStartOtp("");
      showToast("Start OTP verified. Trip is now in progress.", "success");
      onUpdated?.();
    } catch (err: any) {
      showToast(err?.message || "Network error verifying Start OTP", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyEnd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/trip-sheet`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "complete_trip",
          otp: endOtp,
          odometer_end_km: odoEnd === "" ? null : Number(odoEnd),
          trip_notes: tripNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "End OTP verification failed", "error");
        return;
      }
      setSheet(json.data);
      setEndOtp("");
      showToast("End OTP verified. Digital trip sheet completed.", "success");
      onUpdated?.();
    } catch (err: any) {
      showToast(err?.message || "Network error verifying End OTP", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const status = sheet?.trip_status || "unassigned";

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-[#E5EAF0] shadow-2xl overflow-hidden my-auto">
        <div className="p-4 bg-[#172B2A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold leading-tight">Assign Driver & Digital Trip Sheet</h3>
              <p className="text-[11px] text-slate-300">
                #{booking.booking_code} · {booking.vehicle_reg}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trip sheet modal"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {loading ? (
            <div className="py-8 text-center text-xs text-[#718096]">Loading trip sheet...</div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {error}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
                <span className="text-xs font-semibold text-[#172B2A]">{booking.circuit_title}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54]">
                  {status.replace("_", " ")}
                </span>
              </div>

              {/* 1. Driver Assignment Form (when unassigned or assigned) */}
              {(status === "unassigned" || status === "assigned") && (
                <form onSubmit={handleAssignDriver} className="space-y-3 p-3.5 rounded-2xl border border-[#E5EAF0]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#172B2A]">
                    <UserCheck className="w-4 h-4 text-[#075E54]" />
                    <span>{status === "assigned" ? "Update Driver / Reissue Start OTP" : "Assign Verified Driver"}</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Driver full name"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="tel"
                        required
                        value={driverPhone}
                        onChange={(e) => setDriverPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={driverLicense}
                      onChange={(e) => setDriverLicense(e.target.value)}
                      placeholder="DL Number (e.g. DL01-2020-...)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5EAF0] uppercase focus:outline-none focus:border-[#075E54]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? "Saving..." : status === "assigned" ? "Update Driver & Reissue Start OTP" : "Assign Driver & Issue Start OTP"}
                  </button>
                </form>
              )}

              {/* 2. Verify Start OTP (when assigned) */}
              {status === "assigned" && (
                <form onSubmit={handleVerifyStart} className="space-y-3 p-3.5 rounded-2xl border border-emerald-200 bg-[#F0FAF6]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#075E54]">
                    <KeyRound className="w-4 h-4" />
                    <span>Enter Traveller Start OTP to Begin Trip</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4,6}"
                      required
                      value={startOtp}
                      onChange={(e) => setStartOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit Start OTP"
                      className="w-full px-3 py-2 text-xs font-mono tracking-widest rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                    />
                    <div className="relative">
                      <Gauge className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={odoStart}
                        onChange={(e) => setOdoStart(e.target.value)}
                        placeholder="Opening Odometer (km)"
                        className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? "Verifying..." : "Verify Start OTP & Start Trip"}
                  </button>
                </form>
              )}

              {/* 3. Verify End OTP (when in_progress) */}
              {status === "in_progress" && (
                <form onSubmit={handleVerifyEnd} className="space-y-3 p-3.5 rounded-2xl border border-emerald-200 bg-[#F0FAF6]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#075E54]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Enter Traveller End OTP to Complete Trip</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4,6}"
                      required
                      value={endOtp}
                      onChange={(e) => setEndOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit End OTP"
                      className="w-full px-3 py-2 text-xs font-mono tracking-widest rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                    />
                    <div className="relative">
                      <Gauge className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="number"
                        min={sheet?.odometer_start_km ?? 0}
                        step="0.1"
                        value={odoEnd}
                        onChange={(e) => setOdoEnd(e.target.value)}
                        placeholder="Closing Odometer (km)"
                        className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                      />
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={tripNotes}
                    onChange={(e) => setTripNotes(e.target.value)}
                    placeholder="Optional trip notes (tolls, extra stops, vehicle condition)"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? "Completing..." : "Verify End OTP & Complete Trip"}
                  </button>
                </form>
              )}

              {/* 4. Completed summary */}
              {status === "completed" && sheet && (
                <div className="p-4 rounded-2xl bg-[#DDF7ED] border border-[#075E54]/20 space-y-2 text-xs text-[#172B2A]">
                  <div className="flex items-center gap-2 font-bold text-[#075E54]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Trip Sheet Completed & OTP Verified</span>
                  </div>
                  <p>Driver: <strong>{sheet.driver_name}</strong> ({sheet.driver_phone})</p>
                  <p>License: <span className="font-mono">{sheet.driver_license_no}</span></p>
                  {sheet.total_distance_km !== null && (
                    <p>Total Distance Logged: <strong>{sheet.total_distance_km} km</strong></p>
                  )}
                  {sheet.trip_notes && <p className="text-[#4A5568]">Notes: {sheet.trip_notes}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
