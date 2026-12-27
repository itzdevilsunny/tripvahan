"use client";

import React, { useCallback, useEffect, useState } from "react";
import FinalBillMeter from "./FinalBillMeter";
import DriverBataCard from "./DriverBataCard";
import LiveGpsShareControl from "./LiveGpsShareControl";
import {
  Calculator,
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
import { PARTNER_RATE_CARDS, inferVehicleTier } from "@/lib/routeUtils";
import { fetchPartnerDrivers, getDlExpiryStatus, SavedDriver } from "@/lib/driverRoster";
import { useAuth } from "@/lib/authContext";

interface Props {
  booking: Booking;
  onClose: () => void;
  onUpdated?: () => void;
}

export default function TripSheetModal({ booking, onClose, onUpdated }: Props) {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [lang, setLang] = useState<"en" | "hi">("en");
  const hi = lang === "hi";
  const [savedDrivers, setSavedDrivers] = useState<SavedDriver[]>([]);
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
  const [startPhotoUrl, setStartPhotoUrl] = useState<string>("");
  const [uploadingStage, setUploadingStage] = useState<"start" | "end" | null>(null);
  const [endOtp, setEndOtp] = useState("");
  const [odoEnd, setOdoEnd] = useState("");
  const [endPhotoUrl, setEndPhotoUrl] = useState<string>("");
  const [tripNotes, setTripNotes] = useState("");

  // Final settlement calculator inputs (editable reference values)
  const defaultExtraRate = PARTNER_RATE_CARDS[inferVehicleTier(4, 4)].ratePerKm;
  const [bookedKmInput, setBookedKmInput] = useState<string>("500");
  const [extraKmRateInput, setExtraKmRateInput] = useState<string>(String(defaultExtraRate));

  useEffect(() => {
    let active = true;
    async function loadRoster() {
      if (!user?.id) return;
      const res = await fetchPartnerDrivers();
      if (active && !res.error) setSavedDrivers(res.drivers);
    }
    loadRoster();
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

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
        if (data.odometer_start_photo_url) setStartPhotoUrl(data.odometer_start_photo_url);
        if (data.odometer_end_photo_url) setEndPhotoUrl(data.odometer_end_photo_url);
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

  const handleOdometerPhotoUpload = async (stage: "start" | "end", file?: File) => {
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      showToast(
        hi
          ? "केवल JPG, PNG या WEBP फोटो ही अपलोड करें।"
          : "Only JPG, PNG, or WEBP images are allowed.",
        "error"
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(
        hi ? "फोटो का आकार 5 MB से कम होना चाहिए।" : "Photo size must be under 5 MB.",
        "error"
      );
      return;
    }

    setUploadingStage(stage);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const formData = new FormData();
      formData.append("stage", stage);
      formData.append("file", file);

      const headers: Record<string, string> = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/bookings/${booking.id}/odometer-photo`, {
        method: "POST",
        headers,
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || (hi ? "फोटो अपलोड विफल रहा" : "Photo upload failed"), "error");
        return;
      }
      if (stage === "start") {
        setStartPhotoUrl(json.photo_url);
      } else {
        setEndPhotoUrl(json.photo_url);
      }
      showToast(
        hi
          ? `${stage === "start" ? "शुरुआती" : "अंतिम"} ओडोमीटर फोटो सुरक्षित की गई।`
          : `${stage === "start" ? "Start" : "End"} odometer photo uploaded.`,
        "success"
      );
    } catch (err: any) {
      showToast(err?.message || (hi ? "नेटवर्क त्रुटि" : "Network error uploading photo"), "error");
    } finally {
      setUploadingStage(null);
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
          odometer_start_photo_url: startPhotoUrl || null,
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
          odometer_end_photo_url: endPhotoUrl || null,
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

  // Live odometer & final settlement computation
  const startKmNum =
    odoStart !== "" && Number.isFinite(Number(odoStart))
      ? Number(odoStart)
      : sheet?.odometer_start_km ?? null;
  const endKmNum =
    odoEnd !== "" && Number.isFinite(Number(odoEnd))
      ? Number(odoEnd)
      : sheet?.odometer_end_km ?? null;
  const actualKmLogged =
    startKmNum !== null && endKmNum !== null && endKmNum >= startKmNum
      ? Math.round((endKmNum - startKmNum) * 10) / 10
      : sheet?.total_distance_km ?? null;
  const bookedKmNum = Math.max(0, Number(bookedKmInput) || 0);
  const extraKmRateNum = Math.max(0, Number(extraKmRateInput) || 0);
  const extraKm =
    actualKmLogged !== null ? Math.max(0, Math.round((actualKmLogged - bookedKmNum) * 10) / 10) : 0;
  const extraKmCharge = Math.round(extraKm * extraKmRateNum);
  const advancePaid = Number(booking.advance_paid_inr || 0);
  const baseBookingAmount = Number(booking.total_amount || 0);
  const finalBalanceDue = Math.max(0, baseBookingAmount + extraKmCharge - advancePaid);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-[#E5EAF0] shadow-2xl"
      >
        <div className="p-4 bg-[#172B2A] text-white flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold leading-tight">
                {hi ? "ड्राइवर और डिजिटल ट्रिप शीट" : "Assign Driver & Digital Trip Sheet"}
              </h3>
              <p className="text-[11px] text-slate-300">
                #{booking.booking_code} · {booking.vehicle_reg}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex bg-slate-800 p-0.5 rounded-lg border border-slate-700 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  lang === "en" ? "bg-emerald-600 text-white" : "text-slate-300 hover:text-white"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang("hi")}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  lang === "hi" ? "bg-emerald-600 text-white" : "text-slate-300 hover:text-white"
                }`}
              >
                हिंदी
              </button>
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
                    <span>
                      {status === "assigned"
                        ? hi
                          ? "ड्राइवर विवरण बदलें / नया ओटीपी भेजें"
                          : "Update Driver / Reissue Start OTP"
                        : hi
                        ? "ड्राइवर विवरण दर्ज करें"
                        : "Assign Verified Driver"}
                    </span>
                  </div>
                  {savedDrivers.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
                        {hi ? "सहेजे गए ड्राइवर में से चुनें" : "Quick Pick From Saved Roster"}
                      </label>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const picked = savedDrivers.find((d) => d.id === e.target.value);
                          if (!picked) return;
                          setDriverName(picked.name);
                          setDriverPhone(picked.phone);
                          setDriverLicense(picked.license_no);
                          const exp = getDlExpiryStatus(picked.license_expiry);
                          if (exp.status === "expired") {
                            showToast(`Warning: ${picked.name}'s DL is marked expired.`, "error");
                          } else {
                            showToast(`Autofilled ${picked.name}'s details.`, "success");
                          }
                        }}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] focus:outline-none focus:border-[#075E54]"
                      >
                        <option value="">Select saved driver (optional)...</option>
                        {savedDrivers.map((d) => {
                          const exp = getDlExpiryStatus(d.license_expiry);
                          return (
                            <option key={d.id} value={d.id}>
                              {d.name} · {d.license_no}
                              {exp.status === "expired" ? " (DL Expired)" : exp.status === "expiring_soon" ? ` (${exp.label})` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder={hi ? "ड्राइवर का पूरा नाम" : "Driver full name"}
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
                        placeholder={hi ? "मोबाइल नंबर (+91 ...)" : "+91 98XXXXXXXX"}
                        className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={driverLicense}
                      onChange={(e) => setDriverLicense(e.target.value)}
                      placeholder={hi ? "ड्राइविंग लाइसेंस नंबर" : "DL Number (e.g. DL01-2020-...)"}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5EAF0] uppercase focus:outline-none focus:border-[#075E54]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? hi
                        ? "सहेजा जा रहा है..."
                        : "Saving..."
                      : status === "assigned"
                      ? hi
                        ? "अपडेट करें और नया ओटीपी भेजें"
                        : "Update Driver & Reissue Start OTP"
                      : hi
                      ? "ड्राइवर जोड़ें और ओटीपी भेजें"
                      : "Assign Driver & Issue Start OTP"}
                  </button>
                </form>
              )}

              {/* 2. Verify Start OTP (when assigned) */}
              {status === "assigned" && (
                <form onSubmit={handleVerifyStart} className="space-y-3 p-3.5 rounded-2xl border border-emerald-200 bg-[#F0FAF6]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#075E54]">
                    <KeyRound className="w-4 h-4" />
                    <span>
                      {hi
                        ? "यात्रा शुरू करने के लिए यात्री का ओटीपी दर्ज करें"
                        : "Enter Traveller Start OTP to Begin Trip"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4,6}"
                      required
                      value={startOtp}
                      onChange={(e) => setStartOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder={hi ? "6 अंकों का ओटीपी दर्ज करें" : "6-digit Start OTP"}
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
                        placeholder={hi ? "शुरुआती ओडोमीटर रीडिंग (किमी)" : "Opening Odometer (km)"}
                        className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                      />
                    </div>
                  </div>
                  {/* Start Odometer Photo Upload (Supabase Storage) */}
                  <div className="flex items-center justify-between gap-2 text-[11px] bg-white rounded-xl border border-emerald-200 px-3 py-2">
                    <label className="font-medium text-[#075E54] cursor-pointer hover:underline">
                      {uploadingStage === "start"
                        ? hi
                          ? "फोटो अपलोड हो रही है..."
                          : "Uploading start odometer photo..."
                        : startPhotoUrl
                        ? hi
                          ? "शुरुआती ओडोमीटर फोटो अपलोड है (बदलें)"
                          : "Start odometer photo uploaded (change)"
                        : hi
                        ? "+ शुरुआती ओडोमीटर फोटो अपलोड करें (≤ 5 MB)"
                        : "+ Upload Start Odometer Photo (≤ 5 MB)"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        disabled={uploadingStage === "start"}
                        className="hidden"
                        onChange={(e) => handleOdometerPhotoUpload("start", e.target.files?.[0])}
                      />
                    </label>
                    {startPhotoUrl && (
                      <a href={startPhotoUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
                        <img
                          src={startPhotoUrl}
                          alt={hi ? "शुरुआती ओडोमीटर फोटो" : "Start odometer photo"}
                          className="w-9 h-9 rounded-lg object-cover border border-emerald-300"
                        />
                      </a>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? hi
                        ? "सत्यापित हो रहा है..."
                        : "Verifying..."
                      : hi
                      ? "ओटीपी सत्यापित करें और यात्रा शुरू करें"
                      : "Verify Start OTP & Start Trip"}
                  </button>
                </form>
              )}

              {/* 3. Verify End OTP (when in_progress) */}
              {status === "in_progress" && (
                <form onSubmit={handleVerifyEnd} className="space-y-3 p-3.5 rounded-2xl border border-emerald-200 bg-[#F0FAF6]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#075E54]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {hi
                        ? "यात्रा समाप्त करने के लिए यात्री का ओटीपी दर्ज करें"
                        : "Enter Traveller End OTP to Complete Trip"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4,6}"
                      required
                      value={endOtp}
                      onChange={(e) => setEndOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder={hi ? "6 अंकों का समाप्ति ओटीपी" : "6-digit End OTP"}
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
                        placeholder={hi ? "अंतिम ओडोमीटर रीडिंग (किमी)" : "Closing Odometer (km)"}
                        className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                      />
                    </div>
                  </div>
                  {/* End Odometer Photo Upload (Supabase Storage) */}
                  <div className="flex items-center justify-between gap-2 text-[11px] bg-white rounded-xl border border-emerald-200 px-3 py-2">
                    <label className="font-medium text-[#075E54] cursor-pointer hover:underline">
                      {uploadingStage === "end"
                        ? hi
                          ? "फोटो अपलोड हो रही है..."
                          : "Uploading closing odometer photo..."
                        : endPhotoUrl
                        ? hi
                          ? "अंतिम ओडोमीटर फोटो अपलोड है (बदलें)"
                          : "Closing odometer photo uploaded (change)"
                        : hi
                        ? "+ अंतिम ओडोमीटर फोटो अपलोड करें (≤ 5 MB)"
                        : "+ Upload Closing Odometer Photo (≤ 5 MB)"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        disabled={uploadingStage === "end"}
                        className="hidden"
                        onChange={(e) => handleOdometerPhotoUpload("end", e.target.files?.[0])}
                      />
                    </label>
                    {endPhotoUrl && (
                      <a href={endPhotoUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
                        <img
                          src={endPhotoUrl}
                          alt={hi ? "अंतिम ओडोमीटर फोटो" : "Closing odometer photo"}
                          className="w-9 h-9 rounded-lg object-cover border border-emerald-300"
                        />
                      </a>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={tripNotes}
                    onChange={(e) => setTripNotes(e.target.value)}
                    placeholder={
                      hi
                        ? "वैकल्पिक यात्रा टिप्पणी (टोल, अतिरिक्त स्टॉप)"
                        : "Optional trip notes (tolls, extra stops, vehicle condition)"
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-emerald-300 bg-white focus:outline-none focus:border-[#075E54]"
                  />
                  <LiveGpsShareControl bookingId={booking.id} hindi={hi} />
                  <FinalBillMeter
                    openingOdo={String(sheet?.odometer_start_km ?? odoStart ?? "")}
                    closingOdo={odoEnd}
                    hindi={hi}
                  />
                  <DriverBataCard hindi={hi} />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? hi
                        ? "पूर्ण किया जा रहा है..."
                        : "Completing..."
                      : hi
                      ? "ओटीपी सत्यापित करें और यात्रा समाप्त करें"
                      : "Verify End OTP & Complete Trip"}
                  </button>
                </form>
              )}

              {/* 4. Completed summary */}
              {status === "completed" && sheet && (
                <div className="p-4 rounded-2xl bg-[#DDF7ED] border border-[#075E54]/20 space-y-2 text-xs text-[#172B2A]">
                  <div className="flex items-center gap-2 font-bold text-[#075E54]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {hi ? "ट्रिप शीट पूर्ण और ओटीपी सत्यापित" : "Trip Sheet Completed & OTP Verified"}
                    </span>
                  </div>
                  <p>
                    {hi ? "ड्राइवर:" : "Driver:"} <strong>{sheet.driver_name}</strong> ({sheet.driver_phone})
                  </p>
                  <p>
                    {hi ? "लाइसेंस:" : "License:"} <span className="font-mono">{sheet.driver_license_no}</span>
                  </p>
                  {sheet.total_distance_km !== null && (
                    <p>
                      {hi ? "कुल दूरी:" : "Total Distance Logged:"} <strong>{sheet.total_distance_km} {hi ? "किमी" : "km"}</strong>
                    </p>
                  )}
                  {(sheet.odometer_start_photo_url || sheet.odometer_end_photo_url) && (
                    <div className="flex items-center gap-3 pt-1">
                      {sheet.odometer_start_photo_url && (
                        <a
                          href={sheet.odometer_start_photo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#075E54] hover:underline"
                        >
                          <img
                            src={sheet.odometer_start_photo_url}
                            alt="Start odometer"
                            className="w-8 h-8 rounded-lg object-cover border border-[#075E54]/30"
                          />
                          {hi ? "शुरुआती फोटो" : "Start Odo"}
                        </a>
                      )}
                      {sheet.odometer_end_photo_url && (
                        <a
                          href={sheet.odometer_end_photo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#075E54] hover:underline"
                        >
                          <img
                            src={sheet.odometer_end_photo_url}
                            alt="End odometer"
                            className="w-8 h-8 rounded-lg object-cover border border-[#075E54]/30"
                          />
                          {hi ? "अंतिम फोटो" : "End Odo"}
                        </a>
                      )}
                    </div>
                  )}
                  {sheet.trip_notes && (
                    <p className="text-[#4A5568]">
                      {hi ? "टिप्पणी:" : "Notes:"} {sheet.trip_notes}
                    </p>
                  )}
                </div>
              )}

              {/* 5. Odometer & Final Settlement Calculator (shown during in_progress & completed) */}
              {(status === "in_progress" || status === "completed") && (
                <div className="p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#172B2A] flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-[#075E54]" />
                      Final Settlement Calculator
                    </span>
                    <span className="text-[10px] text-[#718096]">Indicative breakdown</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[#718096] block mb-0.5">
                        Booked Slab (km)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={bookedKmInput}
                        onChange={(e) => setBookedKmInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-xs text-[#172B2A]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#718096] block mb-0.5">
                        Extra km Rate (₹/km)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={extraKmRateInput}
                        onChange={(e) => setExtraKmRateInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-xs text-[#172B2A]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 pt-1 border-t border-[#E5EAF0] text-[11px]">
                    <div className="flex justify-between text-[#475569]">
                      <span>Actual Distance Logged</span>
                      <strong className="text-[#172B2A]">
                        {actualKmLogged !== null ? `${actualKmLogged} km` : "Enter opening & closing km"}
                      </strong>
                    </div>
                    <div className="flex justify-between text-[#475569]">
                      <span>Extra km ({extraKm} km × ₹{extraKmRateNum})</span>
                      <strong className="text-[#172B2A]">₹{extraKmCharge.toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="flex justify-between text-[#475569]">
                      <span>Booked Fare</span>
                      <strong className="text-[#172B2A]">₹{baseBookingAmount.toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="flex justify-between text-[#475569]">
                      <span>Advance Paid</span>
                      <strong className="text-[#075E54]">-₹{advancePaid.toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-[#E5EAF0] text-xs font-bold text-[#075E54]">
                      <span>Final Balance Due</span>
                      <span>₹{finalBalanceDue.toLocaleString("en-IN")}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* #4 Navigate to Pickup + #5 Printable Bilingual Driver Duty Slip */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5EAF0]">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    booking.circuit_title.split("→")[0]?.trim() || booking.circuit_title
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-xs font-semibold text-center transition-colors"
                >
                  {hi ? "पिकअप नेविगेशन खोलें" : "Navigate to Pickup"}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const win = window.open("", "_blank", "width=760,height=900");
                    if (!win) return;
                    const safe = (v: unknown) =>
                      String(v ?? "-")
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;");
                    win.document.write(`<!doctype html><html><head><title>Driver Duty Slip - #${safe(
                      booking.booking_code
                    )}</title><style>body{font-family:Arial,sans-serif;padding:28px;color:#111}h1{font-size:20px;color:#075E54;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border:1px solid #cbd5e1;padding:10px;text-align:left;font-size:13px}.sig{margin-top:48px;display:flex;justify-content:space-between}.line{border-top:1px solid #111;padding-top:6px;width:42%;font-size:12px}</style></head><body><h1>Tripvahan — ${
                      hi ? "ड्राइवर ड्यूटी स्लिप" : "Driver Duty Slip"
                    }</h1><p>Booking #${safe(booking.booking_code)} · ${safe(
                      booking.circuit_title
                    )}</p><table><tr><th>${hi ? "गाड़ी / नंबर" : "Vehicle / Plate"}</th><td>${safe(
                      booking.vehicle_name
                    )} (${safe(booking.vehicle_reg)})</td></tr><tr><th>${
                      hi ? "ड्राइवर का नाम" : "Driver Name"
                    }</th><td>${safe(sheet?.driver_name || driverName)}</td></tr><tr><th>${
                      hi ? "ड्राइवर फ़ोन" : "Driver Phone"
                    }</th><td>${safe(sheet?.driver_phone || driverPhone)}</td></tr><tr><th>${
                      hi ? "शुरुआती ओडोमीटर (किमी)" : "Opening Odometer (km)"
                    }</th><td>${safe(sheet?.odometer_start_km ?? odoStart)}</td></tr><tr><th>${
                      hi ? "अंतिम ओडोमीटर (किमी)" : "Closing Odometer (km)"
                    }</th><td>${safe(sheet?.odometer_end_km ?? odoEnd)}</td></tr><tr><th>${
                      hi ? "कुल किराया" : "Locked Total Fare"
                    }</th><td>₹${Number(booking.total_amount || 0).toLocaleString("en-IN")}</td></tr></table><div class="sig"><div class="line">${
                      hi ? "ड्राइवर के हस्ताक्षर" : "Driver Signature"
                    }</div><div class="line">${
                      hi ? "यात्री के हस्ताक्षर" : "Traveller Signature"
                    }</div></div></body></html>`);
                    win.document.close();
                    win.focus();
                    win.print();
                  }}
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-white hover:bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] text-xs font-semibold cursor-pointer transition-colors"
                >
                  {hi ? "ड्यूटी स्लिप प्रिंट करें" : "Print Duty Slip (PDF)"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
