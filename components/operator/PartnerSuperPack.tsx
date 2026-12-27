"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Fuel, Award, Bell, Plus, Trash2 } from "lucide-react";
import { Booking, Vehicle } from "@/lib/types";

interface FuelLogEntry {
  id: string;
  vehicleReg: string;
  litres: number;
  amountInr: number;
  date: string;
}

interface PartnerSuperPackProps {
  vehicles: Vehicle[];
  bookings: Booking[];
}

const FUEL_KEY = "tripvahan_partner_fuel_log_v1";

export default function PartnerSuperPack({ vehicles, bookings }: PartnerSuperPackProps) {
  const [logs, setLogs] = useState<FuelLogEntry[]>([]);
  const [reg, setReg] = useState(vehicles[0]?.registration_number || "");
  const [litres, setLitres] = useState("");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FUEL_KEY);
      if (raw) setLogs(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  const saveLogs = (next: FuelLogEntry[]) => {
    setLogs(next);
    try {
      window.localStorage.setItem(FUEL_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // #17 Driver/Vehicle Completed Trip Leaderboard (strictly real completed bookings)
  const leaderboardMap = new Map<string, { label: string; count: number; rev: number }>();
  for (const b of bookings) {
    if (b.journey_status !== "Completed") continue;
    const key = b.vehicle_reg || b.vehicle_name;
    const cur = leaderboardMap.get(key) || { label: `${b.vehicle_name} (${b.vehicle_reg})`, count: 0, rev: 0 };
    cur.count += 1;
    cur.rev += Number(b.total_amount || 0);
    leaderboardMap.set(key, cur);
  }
  const leaderboard = Array.from(leaderboardMap.values()).sort((a, b) => b.count - a.count);

  const totalFuelInr = logs.reduce((s, l) => s + l.amountInr, 0);
  const pendingCount = bookings.filter((b) => b.journey_status === "Confirmed").length;

  return (
    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-4 shadow-xs space-y-4 text-xs">
      {/* #15 Pending Follow-Up Nudge */}
      {pendingCount > 0 && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
          <Bell className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            You have <strong>{pendingCount}</strong> confirmed trip{pendingCount === 1 ? "" : "s"} awaiting dispatch — assign driver &amp; send Start OTP reminder early.
          </span>
        </div>
      )}

      {/* #19 One-Click Vehicle Health Traffic-Light Card */}
      <div className="space-y-2">
        <span className="font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#075E54]" />
          Vehicle Compliance &amp; Health Status
        </span>
        {vehicles.length === 0 ? (
          <p className="text-[11px] text-[#64748B]">Add vehicles above to monitor RC/Permit/PUC/Insurance health.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {vehicles.map((v) => {
              const suspended = Boolean(v.bidding_suspended);
              const maintenance = v.status === "Maintenance";
              const dot = suspended ? "bg-rose-500" : maintenance ? "bg-amber-500" : "bg-emerald-500";
              const statusTxt = suspended ? "Suspended" : maintenance ? "Maintenance" : "Ready";
              return (
                <div key={v.id} className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#172B2A] block truncate">{v.name}</span>
                    <span className="text-[10px] font-mono text-[#64748B]">{v.registration_number}</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#172B2A] shrink-0">
                    <span className={`w-2 h-2 rounded-full ${dot}`} />
                    {statusTxt}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* #17 Real Completed Trips Leaderboard */}
      <div className="space-y-1.5 pt-2 border-t border-[#E5EAF0]">
        <span className="font-bold text-[#172B2A] inline-flex items-center gap-1.5">
          <Award className="w-4 h-4 text-[#075E54]" />
          Top Performing Vehicles (Completed Trips)
        </span>
        {leaderboard.length === 0 ? (
          <p className="text-[11px] text-[#64748B]">Rankings populate automatically after trips are completed via End OTP.</p>
        ) : (
          <div className="space-y-1">
            {leaderboard.slice(0, 3).map((row, idx) => (
              <div key={row.label} className="px-2.5 py-1.5 rounded-lg bg-[#F0FAF6] border border-[#075E54]/15 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#172B2A]">#{idx + 1} · {row.label}</span>
                <span className="font-bold text-[#075E54]">{row.count} trips · ₹{row.rev.toLocaleString("en-IN")}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* #18 Fuel Expense Log per Vehicle */}
      <div className="space-y-2 pt-2 border-t border-[#E5EAF0]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[#172B2A] inline-flex items-center gap-1.5">
            <Fuel className="w-4 h-4 text-[#075E54]" />
            Fuel Expense Log
          </span>
          <span className="text-[11px] font-bold text-[#075E54]">
            Total: ₹{totalFuelInr.toLocaleString("en-IN")}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <input
            type="text"
            value={reg}
            onChange={(e) => setReg(e.target.value.toUpperCase())}
            placeholder="Plate No"
            className="col-span-2 px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
          />
          <input
            type="number"
            min={1}
            value={litres}
            onChange={(e) => setLitres(e.target.value)}
            placeholder="Litres"
            className="px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
          />
          <div className="flex gap-1">
            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="₹"
              className="w-full min-w-0 px-2 py-1.5 rounded-lg border border-[#E5EAF0] bg-[#F7F8FA] text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                const amt = Number(amount);
                if (!reg.trim() || !Number.isFinite(amt) || amt <= 0) return;
                saveLogs([
                  {
                    id: `fl_${Date.now()}`,
                    vehicleReg: reg.trim(),
                    litres: Number(litres) || 0,
                    amountInr: Math.round(amt),
                    date: new Date().toLocaleDateString("en-IN"),
                  },
                  ...logs,
                ]);
                setLitres("");
                setAmount("");
              }}
              className="p-1.5 rounded-lg bg-[#075E54] text-white cursor-pointer shrink-0"
              aria-label="Add fuel log"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {logs.length > 0 && (
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0] flex items-center justify-between text-[11px]">
                <span>{l.vehicleReg} · {l.litres}L · {l.date}</span>
                <span className="inline-flex items-center gap-2 font-semibold text-[#075E54]">
                  ₹{l.amountInr.toLocaleString("en-IN")}
                  <button
                    type="button"
                    onClick={() => saveLogs(logs.filter((x) => x.id !== l.id))}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
