"use client";

import React, { useEffect, useState } from "react";
import { Users, Plus, Trash2, CheckCircle2, Clock } from "lucide-react";

interface MemberShare {
  id: string;
  name: string;
  shareInr: number;
  paid: boolean;
}

interface GroupPaymentTrackerProps {
  bookingId: string;
  totalAmountInr: number;
}

export default function GroupPaymentTracker({
  bookingId,
  totalAmountInr,
}: GroupPaymentTrackerProps) {
  const key = `tripvahan_group_pay_v1_${bookingId}`;
  const [members, setMembers] = useState<MemberShare[]>([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setMembers(parsed);
      }
    } catch {
      // ignore storage errors
    } finally {
      setLoaded(true);
    }
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(members));
    } catch {
      // ignore storage errors
    }
  }, [members, key, loaded]);

  const paidTotal = members.filter((m) => m.paid).reduce((s, m) => s + m.shareInr, 0);
  const trackedTotal = members.reduce((s, m) => s + m.shareInr, 0);
  const pendingTotal = Math.max(0, trackedTotal - paidTotal);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!name.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setMembers((prev) => [
      ...prev,
      { id: `gp_${Date.now()}`, name: name.trim().slice(0, 32), shareInr: Math.round(amt), paid: false },
    ]);
    setName("");
    setAmount("");
  };

  return (
    <details className="group rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/70 overflow-hidden">
      <summary className="px-3 py-2 text-[11px] font-semibold text-[#172B2A] hover:bg-[#F0FAF6] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[#075E54]" />
          Group Share Tracker (Paid: ₹{paidTotal.toLocaleString("en-IN")} · Pending: ₹
          {pendingTotal.toLocaleString("en-IN")})
        </span>
        <span className="text-[10px] font-semibold text-[#075E54] group-open:hidden">Open</span>
        <span className="text-[10px] font-semibold text-[#718096] hidden group-open:inline">Hide</span>
      </summary>
      <div className="p-3 pt-2 border-t border-[#E5EAF0] bg-white space-y-2.5 text-[11px]">
        <p className="text-[10px] text-[#64748B]">
          Manual organizer tracker against locked fare ₹{totalAmountInr.toLocaleString("en-IN")}.
        </p>
        <form onSubmit={handleAdd} className="flex items-center gap-1.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Member name"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
          <input
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="₹ share"
            className="w-24 px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
          <button
            type="submit"
            aria-label="Add member share"
            className="p-1.5 rounded-lg bg-[#075E54] text-white cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>

        {members.length > 0 && (
          <div className="space-y-1">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setMembers((prev) =>
                      prev.map((x) => (x.id === m.id ? { ...x, paid: !x.paid } : x))
                    )
                  }
                  className="inline-flex items-center gap-1.5 font-medium text-[#172B2A] cursor-pointer min-w-0"
                >
                  {m.paid ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  )}
                  <span className="truncate">{m.name}</span>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${m.paid ? "bg-[#DDF7ED] text-[#075E54]" : "bg-amber-50 text-amber-800"}`}>
                    {m.paid ? "Paid" : "Pending"} · ₹{m.shareInr.toLocaleString("en-IN")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMembers((prev) => prev.filter((x) => x.id !== m.id))}
                    aria-label={`Remove ${m.name}`}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
