"use client";

import React, { useEffect, useState } from "react";
import { CheckSquare, Square, Plus, Trash2, Wallet } from "lucide-react";

interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

interface ExtraExpense {
  id: string;
  title: string;
  amount: number;
}

interface TripChecklistExpensesProps {
  bookingId: string;
}

const DEFAULT_ITEMS: ChecklistItem[] = [
  { id: "c1", label: "Govt ID proofs for all travellers", done: false },
  { id: "c2", label: "Phone chargers & power bank", done: false },
  { id: "c3", label: "Medicines / motion-sickness kit", done: false },
  { id: "c4", label: "FASTag & offline voucher saved", done: false },
];

export default function TripChecklistExpenses({ bookingId }: TripChecklistExpensesProps) {
  const key = `tripvahan_trip_kit_v1_${bookingId}`;
  const [items, setItems] = useState<ChecklistItem[]>(DEFAULT_ITEMS);
  const [expenses, setExpenses] = useState<ExtraExpense[]>([]);
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.items)) setItems(parsed.items);
        if (Array.isArray(parsed?.expenses)) setExpenses(parsed.expenses);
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
      window.localStorage.setItem(key, JSON.stringify({ items, expenses }));
    } catch {
      // ignore storage errors
    }
  }, [items, expenses, key, loaded]);

  const totalExtras = expenses.reduce((sum, e) => sum + e.amount, 0);
  const doneCount = items.filter((i) => i.done).length;

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setExpenses((prev) => [
      ...prev,
      { id: `ex_${Date.now()}`, title: expTitle.trim().slice(0, 40), amount: Math.round(amt) },
    ]);
    setExpTitle("");
    setExpAmount("");
  };

  return (
    <details className="group rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/70 overflow-hidden">
      <summary className="px-3 py-2 text-[11px] font-semibold text-[#172B2A] hover:bg-[#F0FAF6] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5 text-[#075E54]" />
          Trip Checklist ({doneCount}/{items.length}) &amp; Extra Expenses (₹
          {totalExtras.toLocaleString("en-IN")})
        </span>
        <span className="text-[10px] font-semibold text-[#075E54] group-open:hidden">Open</span>
        <span className="text-[10px] font-semibold text-[#718096] hidden group-open:inline">Hide</span>
      </summary>
      <div className="p-3 pt-2 border-t border-[#E5EAF0] bg-white space-y-3 text-[11px]">
        {/* Checklist */}
        <div className="space-y-1.5">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                setItems((prev) =>
                  prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                )
              }
              className="w-full text-left flex items-center gap-2 py-0.5 cursor-pointer"
            >
              {item.done ? (
                <CheckSquare className="w-3.5 h-3.5 text-[#075E54] shrink-0" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              <span className={item.done ? "line-through text-[#94A3B8]" : "text-[#172B2A]"}>
                {item.label}
              </span>
            </button>
          ))}
        </div>

        {/* Extra Expense Log */}
        <div className="pt-2 border-t border-[#E5EAF0] space-y-2">
          <form onSubmit={handleAddExpense} className="flex items-center gap-1.5">
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Parking, chai, tickets..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
            />
            <input
              type="number"
              min={1}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="₹"
              className="w-20 px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:border-[#075E54]"
            />
            <button
              type="submit"
              aria-label="Add expense"
              className="p-1.5 rounded-lg bg-[#075E54] text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          {expenses.length > 0 && (
            <div className="space-y-1">
              {expenses.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#F7F8FA]"
                >
                  <span className="truncate text-[#334155]">{ex.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-[#172B2A]">
                      ₹{ex.amount.toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpenses((prev) => prev.filter((x) => x.id !== ex.id))}
                      aria-label={`Remove ${ex.title}`}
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
      </div>
    </details>
  );
}
