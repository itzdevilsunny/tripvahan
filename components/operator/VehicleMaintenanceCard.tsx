"use client";

import React, { useEffect, useState } from "react";
import { Wrench, Plus, Trash2 } from "lucide-react";

interface ServiceLog {
  id: string;
  vehicleReg: string;
  serviceType: string;
  nextDueKm: number;
  note: string;
}

const STORAGE_KEY = "tripvahan_fleet_maintenance_v1";

export default function VehicleMaintenanceCard() {
  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const [vehicleReg, setVehicleReg] = useState("");
  const [serviceType, setServiceType] = useState("Oil Change & Filter");
  const [nextDueKm, setNextDueKm] = useState("");
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setLogs(parsed);
      }
    } catch {
      // ignore storage errors
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
    } catch {
      // ignore storage errors
    }
  }, [logs, loaded]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const km = Number(nextDueKm);
    if (!vehicleReg.trim() || !Number.isFinite(km) || km <= 0) return;
    setLogs((prev) => [
      {
        id: `srv_${Date.now()}`,
        vehicleReg: vehicleReg.trim().toUpperCase().slice(0, 16),
        serviceType,
        nextDueKm: Math.round(km),
        note: note.trim().slice(0, 60),
      },
      ...prev,
    ]);
    setVehicleReg("");
    setNextDueKm("");
    setNote("");
  };

  return (
    <details className="group bg-white rounded-2xl border border-[#E5EAF0] overflow-hidden">
      <summary className="px-4 py-3 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5 text-[#075E54]" />
          Vehicle Maintenance &amp; Service Reminders ({logs.length})
        </span>
        <span className="text-[11px] font-semibold text-[#075E54] group-open:hidden">Manage</span>
        <span className="text-[11px] font-semibold text-[#718096] hidden group-open:inline">Hide</span>
      </summary>

      <div className="p-4 pt-2 border-t border-[#E5EAF0] space-y-3 text-xs">
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={vehicleReg}
            onChange={(e) => setVehicleReg(e.target.value)}
            placeholder="Plate (e.g. DL1YA1234)"
            className="sm:col-span-3 px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] text-[11px] uppercase font-mono focus:outline-none focus:border-[#075E54]"
          />
          <select
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            className="sm:col-span-3 px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] text-[11px] focus:outline-none focus:border-[#075E54]"
          >
            <option>Oil Change &amp; Filter</option>
            <option>Full Service</option>
            <option>Tyre Rotation</option>
            <option>Brake Check</option>
            <option>AC Gas / Service</option>
          </select>
          <input
            type="number"
            min={1}
            value={nextDueKm}
            onChange={(e) => setNextDueKm(e.target.value)}
            placeholder="Due at km"
            className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] text-[11px] focus:outline-none focus:border-[#075E54]"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
            className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] text-[11px] focus:outline-none focus:border-[#075E54]"
          />
          <button
            type="submit"
            className="sm:col-span-2 py-2 px-3 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        {logs.length === 0 ? (
          <p className="text-[11px] text-[#718096]">
            No service reminders yet. Track oil changes, tyre rotations &amp; AC checks to prevent highway breakdowns.
          </p>
        ) : (
          <div className="space-y-1.5">
            {logs.map((l) => (
              <div
                key={l.id}
                className="px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-[#172B2A]">{l.vehicleReg}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-medium text-[#334155]">{l.serviceType}</span>
                  {l.note && <span className="text-[#718096] ml-1.5">({l.note})</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-[#075E54] bg-[#DDF7ED] px-2 py-0.5 rounded-full">
                    Due {l.nextDueKm.toLocaleString("en-IN")} km
                  </span>
                  <button
                    type="button"
                    onClick={() => setLogs((prev) => prev.filter((x) => x.id !== l.id))}
                    aria-label="Remove reminder"
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
