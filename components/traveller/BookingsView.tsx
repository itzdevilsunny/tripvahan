"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  Car,
  Phone,
  CheckCircle2,
  ArrowRight,
  MessageCircle,
  AlertTriangle,
  XCircle,
  FileText,
  RotateCcw,
  BookmarkCheck,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { Booking } from "@/lib/types";
import { dataService } from "@/lib/dataService";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/components/common/ToastProvider";
import { getVehicleImage } from "@/lib/mediaAssets";
import { calculateCancellationRefund } from "@/lib/cancellationPolicy";
import {
  OFFLINE_VOUCHERS_EVENT,
  OfflineVoucherRecord,
  loadOfflineVouchers,
  removeOfflineVoucher,
} from "@/lib/offlineVouchers";
import BookingVoucherModal from "./BookingVoucherModal";
import BookingPaymentModal from "./BookingPaymentModal";
import BookingReviewModal from "./BookingReviewModal";
import ReportIssueModal from "./ReportIssueModal";
import SafetySosCard from "./SafetySosCard";
import BookingStatusStepper from "./BookingStatusStepper";
import LiveLocationTrailCard from "./LiveLocationTrailCard";
import ChauffeurProfileCard from "./ChauffeurProfileCard";
import TripChecklistExpenses from "./TripChecklistExpenses";
import GroupPaymentTracker from "./GroupPaymentTracker";
import GroupExpenseSettlement from "./GroupExpenseSettlement";
import BookingsSuperPack from "./BookingsSuperPack";
import PostTripFeedbackPack from "./PostTripFeedbackPack";
import BookingUtilityPack from "./BookingUtilityPack";
import SkeletonCards from "@/components/common/SkeletonCards";
import BookingStatementBar from "./BookingStatementBar";

interface BookingsViewProps {
  onPlanNewTrip: () => void;
  onRebookBooking?: (booking: Booking) => void;
}

export default function BookingsView({ onPlanNewTrip, onRebookBooking }: BookingsViewProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedVoucherBooking, setSelectedVoucherBooking] = useState<Booking | null>(null);
  const [selectedPaymentBooking, setSelectedPaymentBooking] = useState<Booking | null>(null);
  const [selectedReviewBooking, setSelectedReviewBooking] = useState<Booking | null>(null);
  const [reportingBooking, setReportingBooking] = useState<Booking | null>(null);
  const [offlineVouchers, setOfflineVouchers] = useState<OfflineVoucherRecord[]>([]);

  useEffect(() => {
    const syncOffline = () => setOfflineVouchers(loadOfflineVouchers());
    syncOffline();
    window.addEventListener(OFFLINE_VOUCHERS_EVENT, syncOffline);
    return () => window.removeEventListener(OFFLINE_VOUCHERS_EVENT, syncOffline);
  }, []);

  const loadBookings = async () => {
    setLoading(true);
    const data = await dataService.getBookings(user?.id);
    setBookings(data);
    setLoading(false);
  };

  useEffect(() => {
    loadBookings();
    if (!user?.id || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(`bookings-live-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
          filter: `traveller_id=eq.${user.id}`,
        },
        () => {
          loadBookings();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const handleCancelBooking = async (bookingId: string) => {
    setIsCancelling(true);
    try {
      const ok = await dataService.cancelBooking(bookingId);
      if (ok) {
        setToastMessage("Booking successfully cancelled. Vehicle released.");
        setTimeout(() => setToastMessage(null), 3500);
        await loadBookings();
      }
    } catch (e: any) {
      showToast("Failed to cancel booking: " + e.message, "error");
    } finally {
      setIsCancelling(false);
      setCancellingBookingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto pb-24 md:pb-12 px-4 sm:px-6 space-y-5 pt-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="p-3 bg-[#DDF7ED] border border-[#075E54]/30 rounded-xl text-xs font-semibold text-[#075E54] flex items-center gap-2 shadow-xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-[#075E54] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#075E54]">
              My Bookings
            </span>
            {isSupabaseConfigured && user?.id && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#075E54] bg-[#DDF7ED] px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-[#172B2A] mt-0.5">Confirmed Journeys</h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadBookings}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] hover:border-[#075E54] text-[11px] font-semibold text-[#075E54] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <span className="text-xs font-medium bg-[#DDF7ED] text-[#075E54] px-3 py-1 rounded-full">
            {bookings.filter((b) => b.journey_status !== "Cancelled").length} Active
          </span>
        </div>
      </div>

      {/* Corporate / Group Expense Statement CSV Export */}
      <BookingStatementBar bookings={bookings} />

      {/* Offline Saved Vouchers (accessible even without mobile network) */}
      {offlineVouchers.length > 0 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#075E54]/25 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookmarkCheck className="w-4 h-4 text-[#075E54]" />
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#172B2A]">
                  Saved Offline Vouchers ({offlineVouchers.length})
                </h3>
                <p className="text-[11px] text-[#718096]">
                  Available on this device without signal (OTPs excluded for safety)
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {offlineVouchers.map((ov) => (
              <div
                key={ov.booking_id}
                className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] text-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-[#075E54]">
                      #{ov.booking_code}
                    </span>
                    <p className="font-semibold text-[#172B2A] leading-snug">{ov.circuit_title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeOfflineVoucher(ov.booking_id)}
                    aria-label={`Remove offline voucher ${ov.booking_code}`}
                    className="p-1 rounded-lg text-[#718096] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-[#475569]">
                  {ov.vehicle_name} · <span className="font-mono">{ov.vehicle_reg}</span>
                </p>
                <p className="text-[11px] text-[#718096]">
                  {ov.pickup_date} · {ov.duration}
                  {ov.driver_name ? ` · Driver: ${ov.driver_name}` : ""}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {ov.driver_phone && (
                    <a
                      href={`tel:${ov.driver_phone}`}
                      className="px-2.5 py-1 rounded-lg bg-[#075E54] text-white text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3" />
                      Call Driver
                    </a>
                  )}
                  <a
                    href="tel:112"
                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[10px] font-semibold"
                  >
                    SOS 112
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <SkeletonCards count={3} />
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E5EAF0] shadow-xs text-center space-y-4">
          <div className="w-12 h-12 bg-[#DDF7ED] text-[#075E54] rounded-full flex items-center justify-center mx-auto">
            <Car className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-[#172B2A] text-sm sm:text-base">No Confirmed Bookings Yet</h3>
            <p className="text-xs text-[#718096] max-w-sm mx-auto leading-relaxed">
              Lock in a verified commercial yellow-plate cab in 3 quick steps:
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 max-w-md mx-auto text-[11px]">
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="font-bold text-[#075E54] block">1. Plan</span>
              <span className="text-[#718096]">Pick route &amp; dates</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="font-bold text-[#075E54] block">2. Compare</span>
              <span className="text-[#718096]">Review fleet quotes</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0]">
              <span className="font-bold text-[#075E54] block">3. Lock</span>
              <span className="text-[#718096]">20% advance &amp; OTP</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onPlanNewTrip}
            className="py-2.5 px-4 bg-[#075E54] hover:bg-[#064e46] text-white rounded-xl font-medium text-xs shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <span>Plan a Trip Now</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const isCancelled = b.journey_status === "Cancelled";
            const vehicleImg = getVehicleImage(undefined, b.vehicle_name);

            return (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-[#E5EAF0] shadow-xs overflow-hidden space-y-3.5 p-4 sm:p-5"
              >
                {/* Top Row: Code & Status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-medium bg-[#F7F8FA] text-[#172B2A] border border-[#E5EAF0] px-2.5 py-0.5 rounded-md">
                      #{b.booking_code}
                    </span>
                    <span className="text-xs text-[#718096]">{b.duration}</span>
                  </div>

                  <span
                    className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                      isCancelled
                        ? "bg-red-50 text-red-700 border border-red-200"
                        : "bg-[#DDF7ED] text-[#075E54]"
                    }`}
                  >
                    {isCancelled ? (
                      <XCircle className="w-3.5 h-3.5 text-red-600" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54]" />
                    )}
                    <span>{b.journey_status}</span>
                  </span>
                </div>

                {/* Circuit Title */}
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#172B2A]">
                    {b.circuit_title}
                  </h3>
                </div>

                {/* Visual Journey Progress Timeline */}
                <div className="bg-[#F7F8FA] p-3 rounded-xl border border-[#E5EAF0] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
                      Journey Lifecycle Status
                    </span>
                    <span className="text-[10px] font-medium text-[#075E54]">
                      {b.journey_status}
                    </span>
                  </div>

                  {isCancelled ? (
                    <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-center">
                      <span className="text-xs font-semibold text-red-700">Journey Cancelled &amp; Vehicle Released</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-1 text-center text-[9px] sm:text-[10px]">
                      {/* Step 1: Confirmed */}
                      <div className="space-y-1">
                        <div className="h-1.5 rounded-full bg-[#075E54]" />
                        <span className="font-semibold text-[#075E54]">Confirmed</span>
                      </div>
                      {/* Step 2: Driver Assigned */}
                      <div className="space-y-1">
                        <div className={`h-1.5 rounded-full ${["Dispatched", "Ongoing", "Completed"].includes(b.journey_status) || Boolean(b.driver_phone) ? "bg-[#075E54]" : "bg-slate-200"}`} />
                        <span className={["Dispatched", "Ongoing", "Completed"].includes(b.journey_status) || Boolean(b.driver_phone) ? "font-semibold text-[#075E54]" : "text-[#718096]"}>
                          Assigned
                        </span>
                      </div>
                      {/* Step 3: Ongoing */}
                      <div className="space-y-1">
                        <div className={`h-1.5 rounded-full ${["Ongoing", "Completed"].includes(b.journey_status) ? "bg-[#075E54]" : "bg-slate-200"}`} />
                        <span className={["Ongoing", "Completed"].includes(b.journey_status) ? "font-semibold text-[#075E54]" : "text-[#718096]"}>
                          Ongoing
                        </span>
                      </div>
                      {/* Step 4: Completed */}
                      <div className="space-y-1">
                        <div className={`h-1.5 rounded-full ${b.journey_status === "Completed" ? "bg-[#075E54]" : "bg-slate-200"}`} />
                        <span className={b.journey_status === "Completed" ? "font-semibold text-[#075E54]" : "text-[#718096]"}>
                          Completed
                        </span>
                      </div>
                      {/* Step 5: Paid & Reviewed */}
                      <div className="space-y-1">
                        <div className={`h-1.5 rounded-full ${b.journey_status === "Completed" && b.payment_status === "fully_paid" ? "bg-emerald-500" : "bg-slate-200"}`} />
                        <span className={b.journey_status === "Completed" && b.payment_status === "fully_paid" ? "font-semibold text-emerald-700" : "text-[#718096]"}>
                          Paid
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Vehicle & Operator Spec Card */}
                <div className="p-3 rounded-xl bg-white border border-[#E5EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-11 rounded-lg overflow-hidden relative bg-slate-100 shrink-0 border border-[#E5EAF0]">
                      <Image
                        src={vehicleImg}
                        alt={b.vehicle_name}
                        fill
                        className="object-cover"
                        sizes="56px"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#172B2A]">{b.vehicle_name}</div>
                      <div className="text-[11px] text-[#718096] font-mono">Plate: {b.vehicle_reg}</div>
                      <div className="text-[11px] text-[#075E54] font-medium">{b.operator_name}</div>
                    </div>
                  </div>

                  {/* Contact Driver / Operator WhatsApp */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                    {b.driver_phone && b.driver_phone.trim().length >= 10 && (
                      <a
                        href={`tel:${b.driver_phone.replace(/[^0-9+]/g, "")}`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors text-xs font-medium flex items-center gap-1"
                        title="Call Assigned Driver"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call Driver</span>
                      </a>
                    )}
                    {(b.driver_phone && b.driver_phone.trim().length >= 10) ||
                    (b.operator_phone && b.operator_phone.trim().length >= 10) ? (
                      <a
                        href={`https://wa.me/${(b.driver_phone || b.operator_phone || "").replace(/[^0-9]/g, "")}?text=Hello%20${encodeURIComponent(b.operator_name)},%20regarding%20Tripvahan%20Booking%20%23${b.booking_code}%20for%20${encodeURIComponent(b.circuit_title)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#DDF7ED] text-[#075E54] hover:bg-[#075E54] hover:text-white transition-colors text-xs font-medium flex items-center gap-1.5"
                        title="WhatsApp Dispatch"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp Dispatch</span>
                      </a>
                    ) : (
                      <div className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] flex items-center gap-1" title="Direct operator phone number has not been published or verified yet">
                        <MessageCircle className="w-3 h-3 text-slate-400" />
                        <span>Contact pending dispatch</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* #7 Live Trip Status Stepper + #9 Dept/Purpose Tag */}
                {!isCancelled && <BookingStatusStepper booking={b} />}

                {/* Live Driver GPS Breadcrumb Trail (Supabase-backed) */}
                {!isCancelled && <LiveLocationTrailCard booking={b} />}

                {/* #2 Verified Chauffeur Card + #5 Instant Backup Cab Guarantee */}
                {!isCancelled && <ChauffeurProfileCard booking={b} />}

                {/* #3 Digital Trip Checklist & Extra-Expense Log */}
                {!isCancelled && <TripChecklistExpenses bookingId={b.id} />}

                {/* #3 Group Share Payment Tracker (Splitwise-style) */}
                {!isCancelled && (
                  <GroupPaymentTracker bookingId={b.id} totalAmountInr={b.total_amount} />
                )}

                {/* Supabase-backed Group Expense Settlement (minimum-transfer math) */}
                {!isCancelled && <GroupExpenseSettlement booking={b} />}

                {/* Highway Helplines, Pickup RSVP, Photo Album Link, Custom % Split & Deviation Report */}
                {!isCancelled && <BookingsSuperPack booking={b} />}

                {/* #6 Share Receipt, #7 Driver Tip Helper & #8 Lost & Found Quick Report */}
                {!isCancelled && <PostTripFeedbackPack booking={b} />}

                {/* Calendar Export (.ics), Share My Ride, EN/Hindi Print & Refund Calculator */}
                {!isCancelled && <BookingUtilityPack booking={b} />}

                {/* Family & Women Safety / SOS Card (active journeys only) */}
                {!isCancelled && <SafetySosCard booking={b} />}

                {/* Locked Fare & Settlement note */}
                <div className="pt-2 border-t border-[#E5EAF0] flex items-center justify-between">
                  <div>
                    <span className="text-xs text-[#718096] block">Authoritative Total Fare</span>
                    <span className="text-base sm:text-lg font-bold text-[#075E54]">
                      ₹{b.total_amount.toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {b.journey_status === "Completed" && (
                      <button
                        type="button"
                        onClick={() => setSelectedReviewBooking(b)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        Leave Verified Review
                      </button>
                    )}
                    {b.journey_status !== "Cancelled" && (
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentBooking(b)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        {b.payment_status === "fully_paid"
                          ? "Paid · Ledger"
                          : b.payment_status === "partially_paid"
                          ? "Settle Balance"
                          : "Pay Advance (20%)"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedVoucherBooking(b)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] hover:bg-[#DDF7ED] text-[#075E54] border border-[#E5EAF0] hover:border-[#075E54]/30 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="View & Print Official Transit Voucher"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Transit Voucher</span>
                    </button>

                    {(b.journey_status === "Completed" || isCancelled) && onRebookBooking && (
                      <button
                        type="button"
                        onClick={() => onRebookBooking(b)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#DDF7ED] hover:bg-[#075E54] text-[#075E54] hover:text-white border border-[#075E54]/25 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Clone this route into Plan Trip with fresh dates"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rebook This Route</span>
                      </button>
                    )}

                    {!isCancelled && (
                      <button
                        type="button"
                        onClick={() => setReportingBooking(b)}
                        className="text-xs font-medium text-amber-700 hover:text-amber-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>Report Issue</span>
                      </button>
                    )}

                    {!isCancelled && (
                      <button
                        type="button"
                        onClick={() => setCancellingBookingId(b.id)}
                        className="text-xs font-medium text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cancellation Confirmation Dialog with Tiered Refund Preview */}
      {cancellingBookingId && (() => {
        const target = bookings.find((b) => b.id === cancellingBookingId);
        const refund = target
          ? calculateCancellationRefund({
              totalAmountInr: target.total_amount,
              advancePaidInr: target.advance_paid_inr,
              pickupDate: target.pickup_date || target.start_date,
            })
          : null;
        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-5 border border-[#E5EAF0] shadow-lg space-y-3.5 animate-in fade-in duration-200">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5" />
              </div>

              <div className="text-center space-y-1">
                <h3 className="font-bold text-[#172B2A] text-base">Confirm Cancellation</h3>
                <p className="text-xs text-[#718096] leading-relaxed">
                  Are you sure you want to cancel this booking? The assigned vehicle will be released back to the marketplace.
                </p>
              </div>

              {refund && (
                <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-1.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-[#172B2A]">{refund.tierLabel}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E5EAF0] text-[#475569]">
                      {refund.windowLabel}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#718096]">
                    <span>Amount Paid So Far</span>
                    <span className="font-semibold text-[#172B2A]">₹{refund.amountPaidInr.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-[#718096]">
                    <span>Cancellation Fee</span>
                    <span className="font-semibold text-red-700">₹{refund.cancellationFeeInr.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-[#E5EAF0] font-bold">
                    <span className="text-[#172B2A]">Estimated Refund</span>
                    <span className="text-[#075E54]">₹{refund.estimatedRefundInr.toLocaleString("en-IN")}</span>
                  </div>
                  <p className="text-[10px] text-[#718096] leading-snug pt-0.5">{refund.summary}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCancellingBookingId(null)}
                  disabled={isCancelling}
                  className="py-2.5 rounded-xl border border-[#E5EAF0] text-xs font-semibold text-[#718096] hover:text-[#172B2A] hover:bg-slate-50 cursor-pointer"
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  onClick={() => handleCancelBooking(cancellingBookingId)}
                  disabled={isCancelling}
                  className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  {isCancelling ? "Cancelling..." : "Yes, Cancel"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Official Commercial Transit Voucher Modal */}
      {selectedVoucherBooking && (
        <BookingVoucherModal
          booking={selectedVoucherBooking}
          onClose={() => setSelectedVoucherBooking(null)}
        />
      )}

      {/* Advance Payment & Balance Tracking Modal */}
      {selectedPaymentBooking && (
        <BookingPaymentModal
          booking={selectedPaymentBooking}
          onClose={() => setSelectedPaymentBooking(null)}
          onUpdated={loadBookings}
        />
      )}

      {/* Post-Trip Verified Review Modal (Completed Bookings Only) */}
      {selectedReviewBooking && (
        <BookingReviewModal
          booking={selectedReviewBooking}
          onClose={() => setSelectedReviewBooking(null)}
          onSubmitted={loadBookings}
        />
      )}

      {/* Report Issue / Dispute Modal */}
      {reportingBooking && (
        <ReportIssueModal
          booking={reportingBooking}
          onClose={() => setReportingBooking(null)}
          onSubmitted={() => {
            setToastMessage("Issue submitted to Tripvahan Admin Desk.");
            setTimeout(() => setToastMessage(null), 4000);
          }}
        />
      )}
    </div>
  );
}

