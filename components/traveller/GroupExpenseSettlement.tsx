"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Copy, Plus, Receipt, Share2, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Booking } from "@/lib/types";
import {
  computeMinimumTransfers,
  formatSettlementShareText,
  GroupExpenseItem,
} from "@/lib/groupExpenses";

interface GroupExpenseSettlementProps {
  booking: Booking;
}

export default function GroupExpenseSettlement({ booking }: GroupExpenseSettlementProps) {
  const [expenses, setExpenses] = useState<GroupExpenseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const [payer, setPayer] = useState(booking.traveler_name || "");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [participantsText, setParticipantsText] = useState(booking.traveler_name || "");

  const getHeaders = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    return headers;
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/expenses`, { headers });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to load group expenses");
        return;
      }
      setExpenses(Array.isArray(json.data) ? json.data : []);
    } catch (err: any) {
      setError(err?.message || "Network error loading expenses");
    } finally {
      setLoading(false);
    }
  }, [booking.id, getHeaders]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const settlement = useMemo(() => computeMinimumTransfers(expenses), [expenses]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    const participants = participantsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!payer.trim() || !description.trim() || !Number.isFinite(amt) || amt <= 0 || participants.length === 0) {
      setError("Enter payer, description, positive amount, and at least one participant.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(`/api/bookings/${booking.id}/expenses`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          payer: payer.trim(),
          description: description.trim(),
          amount_inr: amt,
          participants,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save expense");
        return;
      }
      setExpenses((prev) => [json.data, ...prev]);
      setDescription("");
      setAmount("");
    } catch (err: any) {
      setError(err?.message || "Network error saving expense");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (expenseId: string) => {
    setError(null);
    try {
      const headers = await getHeaders();
      const res = await fetch(
        `/api/bookings/${booking.id}/expenses?expenseId=${encodeURIComponent(expenseId)}`,
        { method: "DELETE", headers }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to delete expense");
        return;
      }
      setExpenses((prev) => prev.filter((x) => x.id !== expenseId));
    } catch (err: any) {
      setError(err?.message || "Network error deleting expense");
    }
  };

  const shareText = formatSettlementShareText({
    bookingCode: booking.booking_code,
    title: booking.circuit_title,
    settlement,
  });

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareText)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <details className="group rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/70 overflow-hidden">
      <summary className="px-3 py-2 text-[11px] font-semibold text-[#172B2A] hover:bg-[#F0FAF6] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Receipt className="w-3.5 h-3.5 text-[#075E54]" />
          Group Expense Settlement (₹{settlement.totalExpensesInr.toLocaleString("en-IN")} ·{" "}
          {settlement.transfers.length} transfer{settlement.transfers.length === 1 ? "" : "s"})
        </span>
        <span className="text-[10px] font-semibold text-[#075E54] group-open:hidden">Open</span>
        <span className="text-[10px] font-semibold text-[#718096] hidden group-open:inline">Hide</span>
      </summary>

      <div className="p-3 pt-2.5 border-t border-[#E5EAF0] bg-white space-y-3 text-[11px]">
        <p className="text-[10px] text-[#64748B]">
          Supabase-backed shared expenses with minimum-transfer greedy debt settlement.
        </p>

        {error && (
          <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10px]">
            {error}
          </div>
        )}

        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Expense (e.g. Toll, Dinner, Fuel)"
            className="px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
          <input
            type="number"
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹)"
            className="px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
          <input
            type="text"
            value={payer}
            onChange={(e) => setPayer(e.target.value)}
            placeholder="Paid by (name)"
            className="px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
          <input
            type="text"
            value={participantsText}
            onChange={(e) => setParticipantsText(e.target.value)}
            placeholder="Split among (comma-separated)"
            className="px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-2 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {submitting ? "Saving..." : "Add Group Expense"}
          </button>
        </form>

        {/* Expense list */}
        {loading ? (
          <div className="text-[10px] text-[#718096]">Loading expenses...</div>
        ) : expenses.length > 0 ? (
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0]"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#172B2A] block truncate">
                    {exp.description}
                  </span>
                  <span className="text-[10px] text-[#64748B]">
                    Paid by {exp.payer} · Split: {exp.participants.join(", ")}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-[#075E54]">
                    ₹{Number(exp.amount_inr).toLocaleString("en-IN")}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(exp.id)}
                    aria-label={`Delete ${exp.description}`}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {/* Minimum-transfer settlement plan */}
        {settlement.balances.length > 0 && (
          <div className="pt-2 border-t border-[#E5EAF0] space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-[#172B2A]">Minimum Transfers to Settle</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-2 py-1 rounded-md bg-white hover:bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-[#075E54]" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  className="px-2 py-1 rounded-md bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3 h-3" /> WhatsApp
                </button>
              </div>
            </div>

            {settlement.transfers.length === 0 ? (
              <div className="px-2.5 py-2 rounded-lg bg-[#F0FAF6] text-[#075E54] text-[11px] font-medium">
                Everyone is settled up — no transfers needed.
              </div>
            ) : (
              <div className="space-y-1">
                {settlement.transfers.map((t, idx) => (
                  <div
                    key={idx}
                    className="px-2.5 py-1.5 rounded-lg bg-[#F0FAF6] border border-[#075E54]/20 flex items-center justify-between font-semibold text-[#172B2A]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{t.from}</span>
                      <ArrowRight className="w-3 h-3 text-[#075E54]" />
                      <span>{t.to}</span>
                    </span>
                    <span className="text-[#075E54]">₹{t.amountInr.toLocaleString("en-IN")}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
