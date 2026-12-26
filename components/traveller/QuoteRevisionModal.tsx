"use client";

import React, { useEffect, useState } from "react";
import { X, MessageSquarePlus, Check } from "lucide-react";
import { Quotation, TripRequest } from "@/lib/types";
import {
  REVISION_QUICK_TAGS,
  createQuoteRevision,
  createQuoteRevisionApi,
} from "@/lib/quoteRevisions";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface QuoteRevisionModalProps {
  quotation: Quotation;
  tripRequest: TripRequest;
  onClose: () => void;
  onSubmitted: () => void;
}

export default function QuoteRevisionModal({
  quotation,
  tripRequest,
  onClose,
  onSubmitted,
}: QuoteRevisionModalProps) {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTags.length === 0 && !note.trim()) {
      setError("Pick at least one tweak or write a short note for the fleet partner.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isSupabaseConfigured && quotation.operator_id) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.access_token) {
          const apiRes = await createQuoteRevisionApi(session.access_token, {
            quotation_id: quotation.id,
            trip_request_id: tripRequest.id,
            trip_code: tripRequest.trip_code,
            circuit_title: tripRequest.circuit_title,
            operator_id: quotation.operator_id,
            operator_name: quotation.operator_name,
            vehicle_name: quotation.vehicle_name,
            requested_changes: selectedTags,
            note,
          });
          if (apiRes.ok) {
            createQuoteRevision({
              quotation_id: quotation.id,
              trip_request_id: tripRequest.id,
              trip_code: tripRequest.trip_code,
              circuit_title: tripRequest.circuit_title,
              operator_name: quotation.operator_name,
              vehicle_name: quotation.vehicle_name,
              requested_changes: selectedTags,
              note,
            });
            onSubmitted();
            return;
          }
          // If migration is not yet applied (503), save locally so UI remains usable with honest note
          if (apiRes.status !== 503) {
            setError(apiRes.error);
            return;
          }
        }
      }

      createQuoteRevision({
        quotation_id: quotation.id,
        trip_request_id: tripRequest.id,
        trip_code: tripRequest.trip_code,
        circuit_title: tripRequest.circuit_title,
        operator_name: quotation.operator_name,
        vehicle_name: quotation.vehicle_name,
        requested_changes: selectedTags,
        note,
      });
      onSubmitted();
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
        aria-labelledby="quote-revision-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E5EAF0] shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#E5EAF0]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#075E54] text-xs font-semibold">
              <MessageSquarePlus className="w-4 h-4" />
              <span>Request Quote Revision</span>
            </div>
            <h2 id="quote-revision-title" className="text-base font-bold text-[#172B2A]">
              {quotation.operator_name}
            </h2>
            <p className="text-xs text-[#718096]">
              {quotation.vehicle_name} · ₹{quotation.total_quote.toLocaleString("en-IN")} total
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close revision modal"
            className="p-1.5 rounded-lg text-[#718096] hover:text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#172B2A] block">
              What would you like tweaked?
            </label>
            <div className="flex flex-wrap gap-2">
              {REVISION_QUICK_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border inline-flex items-center gap-1 transition-all cursor-pointer ${
                      active
                        ? "bg-[#075E54] text-white border-[#075E54]"
                        : "bg-white text-[#172B2A] border-[#E5EAF0] hover:border-[#075E54]/40"
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{tag}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="revision-note" className="text-xs font-semibold text-[#172B2A] block">
              Note for Fleet Partner <span className="font-normal text-[#718096]">(optional)</span>
            </label>
            <textarea
              id="revision-note"
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Please include Mathura stop for 2 hours and confirm whether state border tax is covered."
              className="w-full text-xs p-3 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
              {error}
            </p>
          )}

          <p className="text-[11px] text-[#718096] bg-[#F7F8FA] border border-[#E5EAF0] rounded-xl p-2.5 leading-relaxed">
            Saved in this browser session so the Fleet Partner workspace reflects your request immediately without altering the live database quote.
          </p>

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
              className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Sending..." : "Send Revision Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
