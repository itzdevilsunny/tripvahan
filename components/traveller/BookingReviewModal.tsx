"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Star, X } from "lucide-react";
import { Booking, TripReview } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/common/ToastProvider";

interface Props {
  booking: Booking;
  onClose: () => void;
  onSubmitted?: (review: TripReview) => void;
}

export default function BookingReviewModal({ booking, onClose, onSubmitted }: Props) {
  const { showToast } = useToast();
  const [existing, setExisting] = useState<TripReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [rating, setRating] = useState(5);
  const [punctuality, setPunctuality] = useState<number>(5);
  const [condition, setCondition] = useState<number>(5);
  const [comment, setComment] = useState("");

  const getHeaders = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    return headers;
  }, []);

  useEffect(() => {
    let active = true;
    async function loadReview() {
      setLoading(true);
      setError(null);
      try {
        const headers = await getHeaders();
        const res = await fetch(`/api/bookings/${booking.id}/review`, { headers });
        const json = await res.json();
        if (!res.ok) {
          if (active) setError(json.error || "Unable to load review status");
          return;
        }
        if (active && json.data) setExisting(json.data);
      } catch (err: any) {
        if (active) setError(err?.message || "Network error loading review");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReview();
    return () => {
      active = false;
    };
  }, [booking.id, getHeaders]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/review`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          rating,
          punctuality_rating: punctuality,
          vehicle_condition_rating: condition,
          comment,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Failed to submit review", "error");
        return;
      }
      setExisting(json.data);
      showToast("Verified post-trip review submitted!", "success");
      onSubmitted?.(json.data);
    } catch (err: any) {
      showToast(err?.message || "Network error submitting review", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-md w-full border border-[#E5EAF0] shadow-2xl overflow-hidden my-auto">
        <div className="p-4 bg-[#172B2A] text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold leading-tight">Verified Post-Trip Review</h3>
            <p className="text-[11px] text-slate-300">
              #{booking.booking_code} · {booking.operator_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="py-6 text-center text-xs text-[#718096]">Loading review...</div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {error}
            </div>
          ) : existing ? (
            <div className="p-4 rounded-2xl bg-[#DDF7ED] border border-[#075E54]/20 space-y-2 text-xs text-[#172B2A]">
              <div className="flex items-center gap-1.5 font-bold text-[#075E54]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified Review Submitted</span>
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${n <= existing.rating ? "fill-amber-400 text-amber-500" : "text-slate-300"}`}
                  />
                ))}
                <span className="ml-1 font-bold">{existing.rating}/5</span>
              </div>
              {existing.comment && <p className="text-[#4A5568]">&ldquo;{existing.comment}&rdquo;</p>}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[#172B2A] block mb-1.5">
                  Overall Experience
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          n <= rating ? "fill-amber-400 text-amber-500" : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-[#172B2A] ml-1">{rating}/5</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#475569] block mb-1">
                    Punctuality (1–5)
                  </label>
                  <select
                    value={punctuality}
                    onChange={(e) => setPunctuality(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#E5EAF0] bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} ★</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#475569] block mb-1">
                    Vehicle Condition (1–5)
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#E5EAF0] bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} ★</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#475569] block mb-1">
                  Review Comment (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how the driver, vehicle cleanliness, and timing were..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Submitting..." : "Submit Verified Review"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
