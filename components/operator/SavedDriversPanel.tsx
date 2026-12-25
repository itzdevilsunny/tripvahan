"use client";

import React, { useEffect, useState } from "react";
import { UserCheck, Plus, Trash2, Phone, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  SavedDriver,
  loadSavedDrivers,
  saveDriver,
  deleteDriver,
  getDlExpiryStatus,
} from "@/lib/driverRoster";
import { useToast } from "@/components/common/ToastProvider";

interface SavedDriversPanelProps {
  operatorId?: string | null;
}

export default function SavedDriversPanel({ operatorId }: SavedDriversPanelProps) {
  const { showToast } = useToast();
  const [drivers, setDrivers] = useState<SavedDriver[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [licenseExpiry, setLicenseExpiry] = useState("");

  useEffect(() => {
    setDrivers(loadSavedDrivers(operatorId));
  }, [operatorId]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !licenseNo.trim()) {
      showToast("Name, phone, and DL number are required.", "error");
      return;
    }
    const next = saveDriver(
      { name, phone, license_no: licenseNo, license_expiry: licenseExpiry },
      operatorId
    );
    setDrivers(next);
    setName("");
    setPhone("");
    setLicenseNo("");
    setLicenseExpiry("");
    setShowAdd(false);
    showToast("Driver saved to your roster for one-click trip sheets.", "success");
  };

  const handleDelete = (id: string) => {
    const next = deleteDriver(id, operatorId);
    setDrivers(next);
    showToast("Driver removed from roster.", "info");
  };

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54]">
            <UserCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-[#172B2A] text-sm">Saved Driver Roster</h3>
            <p className="text-[11px] text-[#718096]">
              Store verified drivers locally for quick autofill inside Trip Sheets (with DL expiry checks).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="px-3 py-1.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAdd ? "Cancel" : "Add Driver"}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Driver full name"
              className="px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs focus:outline-none focus:border-[#075E54]"
            />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (+91 98XXXXXXXX)"
              className="px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs focus:outline-none focus:border-[#075E54]"
            />
            <input
              type="text"
              required
              value={licenseNo}
              onChange={(e) => setLicenseNo(e.target.value)}
              placeholder="DL Number (e.g. DL01-2020-...)"
              className="px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs uppercase focus:outline-none focus:border-[#075E54]"
            />
            <div>
              <input
                type="date"
                value={licenseExpiry}
                onChange={(e) => setLicenseExpiry(e.target.value)}
                aria-label="Driving licence expiry date"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs focus:outline-none focus:border-[#075E54]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold cursor-pointer"
            >
              Save Driver
            </button>
          </div>
        </form>
      )}

      {drivers.length === 0 ? (
        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-dashed border-[#CBD5E1] text-center text-xs text-[#718096]">
          No saved drivers yet. Add your regular drivers to autofill trip sheets in one click.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {drivers.map((d) => {
            const expiry = getDlExpiryStatus(d.license_expiry);
            return (
              <div
                key={d.id}
                className="p-3 rounded-xl border border-[#E5EAF0] bg-white flex items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-[#172B2A] truncate">{d.name}</div>
                  <div className="text-[11px] text-[#718096] flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    <span>{d.phone}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#475569]">{d.license_no}</div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      expiry.status === "expired"
                        ? "bg-red-50 text-red-700 border border-red-200"
                        : expiry.status === "expiring_soon"
                        ? "bg-amber-50 text-amber-800 border border-amber-200"
                        : expiry.status === "valid"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {expiry.status === "expired" || expiry.status === "expiring_soon" ? (
                      <AlertTriangle className="w-2.5 h-2.5" />
                    ) : expiry.status === "valid" ? (
                      <CheckCircle2 className="w-2.5 h-2.5" />
                    ) : null}
                    {expiry.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(d.id)}
                  aria-label={`Remove ${d.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
