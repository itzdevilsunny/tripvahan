"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  FileText,
  Printer,
  X,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Car,
  MapPin,
  Calendar,
  Clock,
  Award,
  Download,
  Copy,
  KeyRound,
  UserCheck,
  Share2,
  BookmarkCheck,
  Bookmark,
} from "lucide-react";
import { Booking, PaymentSummary, TripSheet } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useToast } from "@/components/common/ToastProvider";
import { GstBillingProfile, loadGstBillingProfile } from "@/lib/gstBillingProfile";
import {
  isVoucherSavedOffline,
  removeOfflineVoucher,
  saveVoucherOffline,
} from "@/lib/offlineVouchers";
import PassengerManifestPanel from "./PassengerManifestPanel";

interface Props {
  booking: Booking;
  onClose: () => void;
}

export default function BookingVoucherModal({ booking, onClose }: Props) {
  const printRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const [tripSheet, setTripSheet] = useState<TripSheet | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary | null>(null);
  const [showGstBreakup, setShowGstBreakup] = useState(true);
  const [gstProfile, setGstProfile] = useState<GstBillingProfile | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);

  useEffect(() => {
    setGstProfile(loadGstBillingProfile());
    setSavedOffline(isVoucherSavedOffline(booking.id));
  }, [booking.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    async function loadVoucherExtras() {
      if (!isSupabaseConfigured) return;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const [tsRes, payRes] = await Promise.all([
          fetch(`/api/bookings/${booking.id}/trip-sheet`, { headers }).catch(() => null),
          fetch(`/api/bookings/${booking.id}/payment`, { headers }).catch(() => null),
        ]);
        if (tsRes && tsRes.ok) {
          const tsJson = await tsRes.json();
          if (active && tsJson.data) setTripSheet(tsJson.data);
        }
        if (payRes && payRes.ok) {
          const payJson = await payRes.json();
          if (active && payJson.summary) setPaymentSummary(payJson.summary);
        }
      } catch {
        // Non-blocking on voucher preview
      }
    }
    loadVoucherExtras();
    return () => {
      active = false;
    };
  }, [booking.id]);

  const handleCopyOtp = async (label: string, otp: string) => {
    try {
      await navigator.clipboard.writeText(otp);
      showToast(`${label} copied to clipboard`, "success");
    } catch {
      showToast(`Your ${label} is ${otp}`, "info");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleToggleOffline = () => {
    if (savedOffline) {
      removeOfflineVoucher(booking.id);
      setSavedOffline(false);
      showToast("Removed offline voucher copy from this device.", "info");
      return;
    }
    saveVoucherOffline({
      booking,
      formattedDate,
      driverName: tripSheet?.driver_name || undefined,
      driverPhone: tripSheet?.driver_phone || booking.driver_phone || undefined,
      balanceDueInr: paymentSummary?.balance_due_inr,
    });
    setSavedOffline(true);
    showToast("Saved for offline viewing (no OTPs stored).", "success");
  };

  const formattedDate = booking.pickup_date || (booking.start_date ? new Date(booking.start_date).toLocaleDateString("en-IN") : "Confirmed Schedule");

  const handleShareWhatsApp = () => {
    const lines = [
      `*Tripvahan Booking Voucher*`,
      `Voucher: ${booking.booking_code}`,
      `Route: ${booking.circuit_title}`,
      `Pickup Date: ${formattedDate} (${booking.duration})`,
      `Vehicle: ${booking.vehicle_name} (${booking.vehicle_reg})`,
      `Fleet Partner: ${booking.operator_name}`,
      ...(tripSheet?.driver_name
        ? [`Driver: ${tripSheet.driver_name}${tripSheet.driver_phone ? ` (${tripSheet.driver_phone})` : ""}`]
        : []),
      `Total Fare: ₹${booking.total_amount.toLocaleString("en-IN")}`,
      ...(paymentSummary
        ? [
            `Advance Paid: ₹${paymentSummary.advance_paid_inr.toLocaleString("en-IN")}`,
            `Balance Due: ₹${paymentSummary.balance_due_inr.toLocaleString("en-IN")}`,
          ]
        : []),
      `Status: ${booking.journey_status}`,
      ``,
      `Note: Trip Start/End OTPs are hidden for security. View them inside your Tripvahan Bookings voucher.`,
    ];
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const taxableValue = Math.round(booking.total_amount / 1.05);
  const totalGst = booking.total_amount - taxableValue;
  const cgst = Math.round(totalGst / 2);
  const sgst = totalGst - cgst;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Booking Voucher ${booking.booking_code}`}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E5EAF0] shadow-2xl my-auto animate-in fade-in duration-200 print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:rounded-none">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="sticky top-0 z-10 p-4 bg-slate-900 text-white flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-bold text-sm tracking-wide truncate">Tripvahan Voucher &amp; GST Duty Slip</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleOffline}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
                savedOffline
                  ? "bg-emerald-100 text-[#075E54] hover:bg-emerald-200"
                  : "bg-slate-800 hover:bg-slate-700 text-white"
              }`}
              title="Save voucher summary on this device for low-network travel"
            >
              {savedOffline ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{savedOffline ? "Saved Offline" : "Save Offline"}</span>
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close voucher modal"
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Voucher Body */}
        <div ref={printRef} className="p-6 sm:p-8 space-y-6 text-[#172B2A] print:p-0 print:space-y-4">
          {/* Voucher Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5EAF0]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl sm:text-2xl font-black tracking-tight text-[#075E54]">TRIPVAHAN</span>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Official Transit Contract
                </span>
              </div>
              <p className="text-xs text-[#718096] mt-0.5">
                India&apos;s Verified Outstation Commercial Fleet Marketplace
              </p>
            </div>
            <div className="sm:text-right">
              <span className="text-[11px] font-semibold text-[#718096] uppercase tracking-wider block">Booking Voucher No.</span>
              <span className="text-lg sm:text-xl font-mono font-black text-[#172B2A]">{booking.booking_code}</span>
              <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5 flex items-center sm:justify-end gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Confirmed & Rate-Locked
              </span>
            </div>
          </div>

          {/* Statutory Verification Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 bg-[#F7F8FA] rounded-2xl border border-[#E5EAF0] text-center">
            <div className="p-2 bg-white rounded-xl border border-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
              <span className="text-[10px] font-bold text-slate-900 block">MoRTH Valid</span>
              <span className="text-[9px] text-[#718096]">Yellow Plate Commercial</span>
            </div>
            <div className="p-2 bg-white rounded-xl border border-slate-100">
              <Award className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
              <span className="text-[10px] font-bold text-slate-900 block">Speed-Gov Active</span>
              <span className="text-[9px] text-[#718096]">80 km/h Statutory Limit</span>
            </div>
            <div className="p-2 bg-white rounded-xl border border-slate-100">
              <Lock className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
              <span className="text-[10px] font-bold text-slate-900 block">Rate-Lock Escrow</span>
              <span className="text-[9px] text-[#718096]">No Surge / Fare Lock</span>
            </div>
            <div className="p-2 bg-white rounded-xl border border-slate-100">
              <Car className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
              <span className="text-[10px] font-bold text-slate-900 block">Fleet Verified</span>
              <span className="text-[9px] text-[#718096]">Fitness & Permits Valid</span>
            </div>
          </div>

          {/* Itinerary & Circuit Specifications */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#718096]">Journey Itinerary & Schedule</h4>
            <div className="p-4 rounded-2xl border border-[#E5EAF0] bg-white space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#172B2A]">{booking.circuit_title}</h3>
                  <div className="flex items-center gap-3 text-xs text-[#718096] mt-1">
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-[#075E54]" /> Pickup Date: {formattedDate}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-[#075E54]" /> Duration: {booking.duration}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#DDF7ED] text-[#075E54]">
                  {booking.journey_status}
                </span>
              </div>
            </div>
          </div>

          {/* Commercial Vehicle & Operator Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border border-[#E5EAF0] bg-white space-y-2">
              <h5 className="text-[11px] font-bold text-[#718096] uppercase tracking-wider">Assigned Commercial Vehicle</h5>
              <div className="text-sm font-bold text-[#172B2A]">{booking.vehicle_name}</div>
              <div className="text-xs text-[#718096] font-mono">Plate Registration: <strong className="text-slate-900">{booking.vehicle_reg}</strong></div>
              <div className="text-xs text-emerald-700 font-medium">✓ Commercial Yellow Board Authorized</div>
            </div>

            <div className="p-4 rounded-2xl border border-[#E5EAF0] bg-white space-y-2">
              <h5 className="text-[11px] font-bold text-[#718096] uppercase tracking-wider">Operating Fleet Partner</h5>
              <div className="text-sm font-bold text-[#172B2A]">{booking.operator_name}</div>
              <div className="text-xs text-[#718096]">Primary Traveller: <strong className="text-slate-900">{booking.traveler_name}</strong></div>
              <div className="text-xs text-emerald-700 font-medium">✓ Verified Operator Partner</div>
            </div>
          </div>

          {/* Assigned Driver & Digital Trip Sheet (OTP Verification) */}
          {tripSheet && (
            <div className="p-4 rounded-2xl border border-[#075E54]/20 bg-[#F0FAF6] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#075E54]">
                  <UserCheck className="w-4 h-4" />
                  <span>Assigned Driver &amp; Digital Trip Sheet</span>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-[#075E54] border border-[#075E54]/20">
                  {tripSheet.trip_status.replace("_", " ")}
                </span>
              </div>

              {tripSheet.driver_name && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-white rounded-xl p-3 border border-[#E5EAF0]">
                  <div>
                    <span className="text-[10px] text-[#718096] block">Driver</span>
                    <span className="font-bold text-[#172B2A]">{tripSheet.driver_name}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block">Phone</span>
                    <span className="font-semibold text-[#172B2A]">{tripSheet.driver_phone || "—"}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block">License No.</span>
                    <span className="font-mono font-semibold text-[#172B2A]">{tripSheet.driver_license_no || "—"}</span>
                  </div>
                </div>
              )}

              {/* Active Traveller OTPs (hidden on print for security) */}
              {tripSheet.start_otp && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-emerald-300 print:hidden">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#075E54]" />
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-[#718096] block">Start Trip OTP</span>
                      <span className="text-lg font-mono font-black tracking-widest text-[#075E54]">{tripSheet.start_otp}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyOtp("Start OTP", tripSheet.start_otp!)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#DDF7ED] text-[#075E54] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
              )}

              {tripSheet.end_otp && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-emerald-300 print:hidden">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#075E54]" />
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-[#718096] block">End Trip OTP</span>
                      <span className="text-lg font-mono font-black tracking-widest text-[#075E54]">{tripSheet.end_otp}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyOtp("End OTP", tripSheet.end_otp!)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#DDF7ED] text-[#075E54] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
              )}

              {/* Verified Timestamps & Odometer Summary */}
              {(tripSheet.start_otp_verified_at || tripSheet.end_otp_verified_at || tripSheet.total_distance_km !== null) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-white rounded-xl p-3 border border-[#E5EAF0]">
                  <div>
                    <span className="text-[10px] text-[#718096] block">Started At</span>
                    <span className="font-semibold text-[#172B2A]">
                      {tripSheet.start_otp_verified_at
                        ? new Date(tripSheet.start_otp_verified_at).toLocaleString("en-IN")
                        : "Pending"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block">Completed At</span>
                    <span className="font-semibold text-[#172B2A]">
                      {tripSheet.end_otp_verified_at
                        ? new Date(tripSheet.end_otp_verified_at).toLocaleString("en-IN")
                        : "Pending"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block">Total Distance</span>
                    <span className="font-bold text-[#075E54]">
                      {tripSheet.total_distance_km !== null ? `${tripSheet.total_distance_km} km` : "—"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Authoritative Fare Breakdown */}
          <div className="p-4 rounded-2xl border border-[#E5EAF0] bg-white space-y-3">
            <h5 className="text-[11px] font-bold text-[#718096] uppercase tracking-wider">Disclosed Commercial Fare Summary</h5>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#718096]">
                <span>Commercial Vehicle Fuel & Chauffeur Services</span>
                <span className="font-semibold text-slate-800">Included</span>
              </div>
              <div className="flex justify-between text-[#718096]">
                <span>Driver Outstation Night Allowances</span>
                <span className="font-semibold text-slate-800">Included</span>
              </div>
              {paymentSummary && (
                <div className="pt-2 mt-2 border-t border-[#E5EAF0] space-y-1">
                  <div className="flex justify-between text-[#718096]">
                    <span>Payment Status</span>
                    <span className="font-bold uppercase text-[10px] text-[#075E54]">
                      {paymentSummary.payment_status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#718096]">
                    <span>Advance Paid (20% req: ₹{paymentSummary.advance_required_inr.toLocaleString("en-IN")})</span>
                    <span className="font-semibold text-emerald-700">
                      ₹{paymentSummary.advance_paid_inr.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#172B2A] font-bold">
                    <span>Remaining Balance Due</span>
                    <span>₹{paymentSummary.balance_due_inr.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              )}
              <div className="flex justify-between text-[#718096]">
                <span>Interstate State Border Taxes &amp; Highway Tolls</span>
                <span className="font-semibold text-slate-800">Included</span>
              </div>

              {/* Optional GST Breakup (SAC 996412) */}
              <div className="pt-2 border-t border-[#E5EAF0]">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-[#075E54] cursor-pointer select-none print:hidden">
                  <input
                    type="checkbox"
                    checked={showGstBreakup}
                    onChange={(e) => setShowGstBreakup(e.target.checked)}
                    className="rounded border-slate-300 text-[#075E54] focus:ring-[#075E54]"
                  />
                  Include 5% GST Invoice Breakup (SAC 996412)
                </label>
                {showGstBreakup && (
                  <div className="mt-2 p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-1 text-[11px]">
                    {gstProfile && (gstProfile.companyName || gstProfile.gstin) && (
                      <div className="pb-1.5 mb-1.5 border-b border-[#E5EAF0] space-y-0.5 text-[#172B2A]">
                        <div className="font-bold">
                          Billed To: {gstProfile.companyName || "Commercial Buyer"}
                        </div>
                        {gstProfile.gstin && (
                          <div className="font-mono text-[10px] text-[#475569]">
                            GSTIN: {gstProfile.gstin}
                          </div>
                        )}
                        {gstProfile.billingAddress && (
                          <div className="text-[10px] text-[#718096]">
                            {gstProfile.billingAddress}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex justify-between text-[#718096]">
                      <span>SAC Code 996412 (Passenger Transport — Taxable Value)</span>
                      <span className="font-semibold text-[#172B2A]">₹{taxableValue.toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[#718096]">
                      <span>CGST (2.5%)</span>
                      <span className="font-semibold text-[#172B2A]">₹{cgst.toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[#718096]">
                      <span>SGST (2.5%)</span>
                      <span className="font-semibold text-[#172B2A]">₹{sgst.toLocaleString("en-IN")}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-dashed border-[#E5EAF0] flex justify-between items-baseline">
                <div>
                  <span className="text-sm font-bold text-[#172B2A] block">Total Guaranteed Contract Fare</span>
                  {booking.per_person_amount > 0 && (
                    <span className="text-[11px] text-[#718096]">Approx. ₹{booking.per_person_amount.toLocaleString("en-IN")} per passenger</span>
                  )}
                </div>
                <span className="text-xl font-black text-[#075E54]">
                  ₹{booking.total_amount.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {/* Optional Co-Traveller Manifest (prints on official duty slip) */}
          <PassengerManifestPanel bookingId={booking.id} />

          {/* Legal / Statutory Terms */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-[10px] text-slate-600 space-y-1 leading-relaxed">
            <span className="font-bold text-slate-800 block">Transit Regulations & Tripvahan Guarantee:</span>
            <p>1. This commercial vehicle voucher guarantees the authoritative price agreed upon booking. The fleet partner is prohibited from demanding additional unquoted surge or per-km deviations unless route itinerary is amended.</p>
            <p>2. Commercial fleet operator certifies valid All-India Tourist Permit, fitness certificate with operational 80 km/h speed limiter, and valid passenger carrier insurance.</p>
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 bg-[#F7F8FA] border-t border-[#E5EAF0] flex flex-wrap items-center justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E5EAF0] hover:bg-white text-xs font-semibold text-[#718096] hover:text-[#172B2A] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share on WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Official Voucher</span>
          </button>
        </div>
      </div>
    </div>
  );
}
