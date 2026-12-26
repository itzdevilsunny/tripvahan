"use client";

import React, { useEffect, useState } from "react";
import { X, Star, ShieldCheck, AlertCircle } from "lucide-react";

interface ReviewItem {
  id: string;
  rating: number;
  punctuality_rating?: number | null;
  vehicle_condition_rating?: number | null;
  comment?: string | null;
  created_at: string;
}

interface VerifiedReviewsModalProps {
  operatorId: string;
  operatorName: string;
  vehicleName?: string;
  onClose: () => void;
}

export default function VerifiedReviewsModal({
  operatorId,
  operatorName,
  vehicleName,
  onClose,
}: VerifiedReviewsModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [reviewsCount, setReviewsCount] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/reviews?operator_id=${encodeURIComponent(operatorId)}`,
          { cache: "no-store" }
        );
        const body = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(body?.error || "Unable to load verified reviews right now.");
          setReviews([]);
          setLoading(false);
          return;
        }
        setReviews(Array.isArray(body?.data) ? body.data : []);
        setAverageRating(Number(body?.summary?.average_rating || 0));
        setReviewsCount(Number(body?.summary?.reviews_count || 0));
      } catch {
        if (!active) return;
        setError("Network error while fetching verified reviews.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [operatorId]);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="verified-reviews-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E5EAF0] shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#E5EAF0]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#075E54] text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Verified Post-Trip Reviews</span>
            </div>
            <h2 id="verified-reviews-title" className="text-base font-bold text-[#172B2A]">
              {operatorName}
            </h2>
            {vehicleName && (
              <p className="text-xs text-[#718096]">{vehicleName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reviews modal"
            className="p-1.5 rounded-lg text-[#718096] hover:text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {loading ? (
            <div className="py-8 text-center space-y-2">
              <div className="w-7 h-7 mx-auto border-3 border-[#075E54] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-[#718096]">Loading verified reviews from Supabase...</p>
            </div>
          ) : error ? (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-8 text-center space-y-2 bg-[#F7F8FA] rounded-xl border border-[#E5EAF0] px-4">
              <Star className="w-6 h-6 mx-auto text-[#718096]" />
              <h3 className="text-sm font-semibold text-[#172B2A]">No Verified Reviews Yet</h3>
              <p className="text-xs text-[#718096] leading-relaxed">
                Reviews on Tripvahan are published only after a completed booking. No completed-trip ratings have been posted for this fleet partner yet.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#DDF7ED]/45 border border-[#075E54]/20">
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                  <span className="text-xl font-bold text-[#172B2A]">{averageRating}</span>
                  <span className="text-xs text-[#718096]">/ 5.0</span>
                </div>
                <span className="text-xs font-semibold text-[#075E54]">
                  {reviewsCount} verified {reviewsCount === 1 ? "review" : "reviews"}
                </span>
              </div>

              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3.5 rounded-xl border border-[#E5EAF0] bg-white space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#172B2A]">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {rev.rating}.0
                      </span>
                      <span className="text-[11px] text-[#718096]">{formatDate(rev.created_at)}</span>
                    </div>

                    {(rev.punctuality_rating || rev.vehicle_condition_rating) && (
                      <div className="flex flex-wrap gap-2 text-[11px] text-[#718096]">
                        {rev.punctuality_rating ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#F7F8FA] border border-[#E5EAF0]">
                            Punctuality: {rev.punctuality_rating}/5
                          </span>
                        ) : null}
                        {rev.vehicle_condition_rating ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#F7F8FA] border border-[#E5EAF0]">
                            Vehicle: {rev.vehicle_condition_rating}/5
                          </span>
                        ) : null}
                      </div>
                    )}

                    {rev.comment ? (
                      <p className="text-[#172B2A] leading-relaxed">{rev.comment}</p>
                    ) : (
                      <p className="text-[#718096] italic">Rated without written comment.</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
