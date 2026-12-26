"use client";

import React, { useEffect, useState } from "react";
import { X, AlertTriangle, CheckCircle2, AlertCircle } from "lucide-react";
import { Booking } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface ReportIssueModalProps {
  booking: Booking;
  onClose: () => void;
  onSubmitted: () => void;
}

const ISSUE_CATEGORIES = [
  { id: "driver_late", label: "Driver Late / No-Show" },
  { id: "wrong_vehicle", label: "Different / Lower Vehicle" },
  { id: "extra_charge", label: "Extra Charge Demanded" },
  { id: "safety_concern", label: "Safety Concern" },
  { id: "other", label: "Other Issue" },
] as const;

export default function ReportIssueModal({
  booking,
  onClose,
  onSubmitted,
}: ReportIssueModalProps) {
  const [category, setCategory] = useState<string>("driver_late");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 10) {
      setError("Please describe what happened in at least 10 characters.");
      return;
    }
    if (!isSupabaseConfigured) {
      setError("Database connection is not configured.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setError("Please sign in to report an issue.");
        return;
      }

      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          booking_id: booking.id,
          booking_code: booking.booking_code,
          category,
          description: description.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Unable to submit issue right now.");
        return;
      }
      setSubmitted(true);
      window.setTimeout(() => {
        onSubmitted();
        onClose();
      }, 1200);
    } catch {
      setError("Network error while submitting issue.");
    } finally {
      setSubmitting(false);
    }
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
        aria-labelledby="report-issue-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E5EAF0] shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#E5EAF0]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-amber-700 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4" />
              <span>Report Trip Issue</span>
            </div>
            <h2 id="report-issue-title" className="text-base font-bold text-[#172B2A]">
              Booking #{booking.booking_code}
            </h2>
            <p className="text-xs text-[#718096]">{booking.circuit_title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue modal"
            className="p-1.5 rounded-lg text-[#718096] hover:text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          {submitted ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#075E54] mx-auto" />
              <p className="text-sm font-bold text-[#172B2A]">Issue Submitted</p>
              <p className="text-xs text-[#718096]">
                Our admin desk will review your booking report shortly.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#172B2A] block">Issue Type</label>
                <div className="flex flex-wrap gap-2">
                  {ISSUE_CATEGORIES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                        category === item.id
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-[#172B2A] border-[#E5EAF0] hover:border-amber-400"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="issue-desc" className="text-xs font-semibold text-[#172B2A] block">
                  What happened?
                </label>
                <textarea
                  id="issue-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setError(null);
                  }}
                  placeholder="Share date, time, location, and exact details so our support team can verify quickly..."
                  className="w-full text-xs p-3 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-amber-600 resize-none"
                />
              </div>

              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-[#E5EAF0] text-xs font-medium text-[#718096] hover:text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit Issue"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
