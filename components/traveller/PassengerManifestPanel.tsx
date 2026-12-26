"use client";

import React, { useEffect, useState } from "react";
import { Users, Plus, Trash2 } from "lucide-react";
import {
  PassengerEntry,
  loadPassengerManifest,
  savePassengerManifest,
} from "@/lib/passengerManifest";

interface PassengerManifestPanelProps {
  bookingId: string;
}

export default function PassengerManifestPanel({ bookingId }: PassengerManifestPanelProps) {
  const [passengers, setPassengers] = useState<PassengerEntry[]>([]);
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    setPassengers(loadPassengerManifest(bookingId));
  }, [bookingId]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    if (cleanName.length < 2) return;
    const entry: PassengerEntry = {
      id: `pax_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      full_name: cleanName,
      age: age.trim() || undefined,
      emergency_phone: emergencyPhone.trim() || undefined,
    };
    const next = [...passengers, entry];
    setPassengers(next);
    savePassengerManifest(bookingId, next);
    setFullName("");
    setAge("");
    setEmergencyPhone("");
    setShowForm(false);
  };

  const handleRemove = (id: string) => {
    const next = passengers.filter((p) => p.id !== id);
    setPassengers(next);
    savePassengerManifest(bookingId, next);
  };

  return (
    <div className="p-4 rounded-2xl border border-[#E5EAF0] bg-white space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#172B2A]">
          <Users className="w-4 h-4 text-[#075E54]" />
          <span>Co-Traveller Manifest ({passengers.length})</span>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="px-2.5 py-1 rounded-lg bg-[#DDF7ED] hover:bg-emerald-100 text-[#075E54] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer print:hidden"
        >
          <Plus className="w-3 h-3" />
          <span>{showForm ? "Cancel" : "Add Name"}</span>
        </button>
      </div>

      <p className="text-[10px] text-[#718096] print:hidden">
        Saved privately on this device for RTO/hotel check-ins &amp; print duty slips. Never enter Aadhaar or PAN numbers.
      </p>

      {showForm && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-2 print:hidden">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full name"
            required
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
          />
          <input
            type="number"
            min={1}
            max={110}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="Age (optional)"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
          />
          <div className="flex gap-1.5">
            <input
              type="tel"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              placeholder="Emergency phone"
              className="flex-1 min-w-0 text-xs px-2.5 py-1.5 rounded-lg border border-[#E5EAF0] focus:outline-none focus:border-[#075E54]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#075E54] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Add
            </button>
          </div>
        </form>
      )}

      {passengers.length > 0 && (
        <div className="divide-y divide-[#E5EAF0] border border-[#E5EAF0] rounded-xl overflow-hidden text-xs">
          {passengers.map((p, idx) => (
            <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F7F8FA]/60">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-bold text-[#718096] w-4">{idx + 1}.</span>
                <span className="font-semibold text-[#172B2A] truncate">{p.full_name}</span>
                {p.age && <span className="text-[11px] text-[#718096]">({p.age} yrs)</span>}
                {p.emergency_phone && (
                  <span className="text-[11px] text-[#475569] font-mono hidden sm:inline">
                    · {p.emergency_phone}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleRemove(p.id)}
                aria-label={`Remove ${p.full_name}`}
                className="p-1 text-[#718096] hover:text-red-600 cursor-pointer print:hidden"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
