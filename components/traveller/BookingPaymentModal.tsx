"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CreditCard, IndianRupee, ShieldCheck, X } from "lucide-react";
import { Booking, BookingPayment, PaymentSummary } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/common/ToastProvider";

interface Props {
  booking: Booking;
  onClose: () => void;
  onUpdated?: () => void;
}

function getPaymentBadge(status?: string) {
  switch (status) {
    case "fully_paid":
      return { label: "Fully Paid", cls: "bg-[#DDF7ED] text-[#075E54]" };
    case "partially_paid":
      return { label: "Advance Paid", cls: "bg-amber-50 text-amber-800 border border-amber-200" };
    case "refund_pending":
      return { label: "Refund Pending", cls: "bg-orange-50 text-orange-800 border border-orange-200" };
    case "refunded":
      return { label: "Refunded", cls: "bg-slate-100 text-slate-700" };
    default:
      return { label: "Pending Advance", cls: "bg-red-50 text-red-700 border border-red-200" };
  }
}

export default function BookingPaymentModal({ booking, onClose, onUpdated }: Props) {
  const { showToast } = useToast();
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [payments, setPayments] = useState<BookingPayment[]>([]);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [upiRef, setUpiRef] = useState("");
  const [amountInput, setAmountInput] = useState("");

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

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/payment`, { headers });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to load payment details");
        return;
      }
      const nextSummary: PaymentSummary = json.summary;
      setSummary(nextSummary);
      setPayments(Array.isArray(json.payments) ? json.payments : []);
      setRazorpayConfigured(Boolean(json.razorpay_configured));

      const suggested =
        nextSummary.advance_paid_inr === 0
          ? Math.min(nextSummary.advance_required_inr, nextSummary.balance_due_inr)
          : nextSummary.balance_due_inr;
      setAmountInput(suggested > 0 ? String(suggested) : "");
    } catch (err: any) {
      setError(err?.message || "Network error loading payment summary");
    } finally {
      setLoading(false);
    }
  }, [booking.id, getHeaders]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const stage: "advance" | "balance" =
    summary && summary.advance_paid_inr > 0 ? "balance" : "advance";

  const handleRazorpayOrder = async () => {
    if (!summary || summary.balance_due_inr <= 0) return;
    setSubmitting(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/payment`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "create_order",
          stage,
          amount_inr: Number(amountInput),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Razorpay order creation failed", "error");
        return;
      }
      showToast(
        `Razorpay order ${json.order?.id} created for ₹${Number(json.amount_inr).toLocaleString("en-IN")}. Complete checkout to verify.`,
        "success"
      );
    } catch (err: any) {
      showToast(err?.message || "Network error initiating Razorpay order", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/payment`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "record_upi",
          method: "upi",
          stage,
          amount_inr: Number(amountInput),
          reference: upiRef,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Failed to record UPI payment", "error");
        return;
      }
      setSummary(json.summary);
      setPayments((prev) => [json.payment, ...prev]);
      setUpiRef("");
      const remaining = json.summary?.balance_due_inr || 0;
      setAmountInput(remaining > 0 ? String(remaining) : "");
      showToast(json.message || "UPI payment recorded.", "success");
      onUpdated?.();
    } catch (err: any) {
      showToast(err?.message || "Network error recording UPI payment", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const badge = getPaymentBadge(summary?.payment_status);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-[#E5EAF0] shadow-2xl overflow-hidden my-auto">
        <div className="p-4 bg-[#172B2A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <IndianRupee className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold leading-tight">Advance Payment &amp; Balance</h3>
              <p className="text-[11px] text-slate-300">
                #{booking.booking_code} · {booking.circuit_title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {loading ? (
            <div className="py-8 text-center text-xs text-[#718096]">Loading payment ledger...</div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {error}
            </div>
          ) : summary ? (
            <>
              <div className="p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#172B2A]">Payment Summary</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 bg-white rounded-xl border border-[#E5EAF0]">
                    <span className="text-[10px] text-[#718096] block">Total Fare</span>
                    <span className="text-sm font-bold text-[#172B2A]">
                      ₹{summary.total_amount_inr.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-[#E5EAF0]">
                    <span className="text-[10px] text-[#718096] block">20% Advance Required</span>
                    <span className="text-sm font-bold text-[#075E54]">
                      ₹{summary.advance_required_inr.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-[#E5EAF0]">
                    <span className="text-[10px] text-[#718096] block">Paid So Far</span>
                    <span className="text-sm font-bold text-emerald-700">
                      ₹{summary.advance_paid_inr.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-[#E5EAF0]">
                    <span className="text-[10px] text-[#718096] block">Balance Due</span>
                    <span className="text-sm font-bold text-[#172B2A]">
                      ₹{summary.balance_due_inr.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              </div>

              {summary.balance_due_inr > 0 ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-semibold text-[#172B2A] block mb-1">
                      Amount to Pay ({stage === "advance" ? "Advance" : "Balance Settlement"}, ₹ INR)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={summary.balance_due_inr}
                      step="1"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
                    />
                  </div>

                  {/* Razorpay Checkout Action */}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRazorpayOrder}
                    className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {razorpayConfigured
                        ? `Pay via Razorpay (${stage === "advance" ? "Advance" : "Balance"})`
                        : "Pay via Razorpay (Gateway keys not configured)"}
                    </span>
                  </button>

                  {/* UPI UTR Reference Recording */}
                  <form onSubmit={handleRecordUpi} className="p-3.5 rounded-2xl border border-[#E5EAF0] space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#172B2A]">
                      <ShieldCheck className="w-4 h-4 text-[#075E54]" />
                      <span>Or Record UPI Transfer (UTR Reference)</span>
                    </div>
                    <input
                      type="text"
                      required
                      value={upiRef}
                      onChange={(e) => setUpiRef(e.target.value)}
                      placeholder="Enter 12-digit UPI UTR / Reference ID"
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2 rounded-xl bg-[#DDF7ED] hover:bg-emerald-100 text-[#075E54] text-xs font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? "Recording..." : `Record UPI ${stage === "advance" ? "Advance" : "Balance"}`}
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#DDF7ED] border border-[#075E54]/20 flex items-center gap-2 text-xs font-bold text-[#075E54]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Booking fare is fully settled. No balance due.</span>
                </div>
              )}

              {/* Payment History Ledger */}
              {payments.length > 0 && (
                <div className="space-y-2 pt-1">
                  <h4 className="text-xs font-bold text-[#172B2A]">Payment History</h4>
                  <div className="max-h-40 overflow-y-auto divide-y divide-[#E5EAF0] rounded-xl border border-[#E5EAF0] px-3">
                    {payments.map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between text-xs gap-2">
                        <div>
                          <span className="font-semibold text-[#172B2A] capitalize">
                            {p.stage} · {p.method.replace("_", " ")}
                          </span>
                          <span className="block text-[10px] text-[#718096] font-mono">
                            {p.gateway_payment_id || p.id}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-[#075E54]">
                            ₹{Number(p.amount_inr).toLocaleString("en-IN")}
                          </span>
                          <span className="block text-[10px] text-[#718096]">
                            {new Date(p.created_at).toLocaleDateString("en-IN")}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
