"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  UserCheck,
  Plus,
  Trash2,
  Phone,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Upload,
  RefreshCw,
} from "lucide-react";
import {
  SavedDriver,
  fetchPartnerDrivers,
  createPartnerDriver,
  updatePartnerDriver,
  deletePartnerDriver,
  loadLegacyLocalDrivers,
  clearLegacyLocalDrivers,
  getDlExpiryStatus,
} from "@/lib/driverRoster";
import { useToast } from "@/components/common/ToastProvider";

interface SavedDriversPanelProps {
  operatorId?: string | null;
}

export default function SavedDriversPanel({ operatorId }: SavedDriversPanelProps) {
  const { showToast } = useToast();
  const [drivers, setDrivers] = useState<SavedDriver[]>([]);
  const [legacyDrivers, setLegacyDrivers] = useState<SavedDriver[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [licenseExpiry, setLicenseExpiry] = useState("");

  const loadFromServer = useCallback(async () => {
    if (!operatorId) {
      setDrivers([]);
      setErrorMsg(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchPartnerDrivers();
    if (res.error) {
      setErrorMsg(res.error);
      setDrivers([]);
    } else {
      setDrivers(res.drivers);
    }
    setLoading(false);
  }, [operatorId]);

  useEffect(() => {
    loadFromServer();
    setLegacyDrivers(loadLegacyLocalDrivers(operatorId));
  }, [loadFromServer, operatorId]);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setPhone("");
    setLicenseNo("");
    setLicenseExpiry("");
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorId) {
      showToast("Please sign in as a Fleet Partner to save drivers.", "info");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const updated = await updatePartnerDriver({
          id: editingId,
          name,
          phone,
          license_no: licenseNo,
          license_expiry: licenseExpiry,
        });
        setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
        showToast("Driver updated in Supabase roster.", "success");
      } else {
        const created = await createPartnerDriver({
          name,
          phone,
          license_no: licenseNo,
          license_expiry: licenseExpiry,
        });
        setDrivers((prev) => [created, ...prev]);
        showToast("Driver saved to Supabase roster.", "success");
      }
      resetForm();
    } catch (err: any) {
      showToast(err?.message || "Failed to save driver.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (d: SavedDriver) => {
    setEditingId(d.id);
    setName(d.name);
    setPhone(d.phone);
    setLicenseNo(d.license_no);
    setLicenseExpiry(d.license_expiry || "");
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePartnerDriver(id);
      setDrivers((prev) => prev.filter((d) => d.id !== id));
      showToast("Driver removed from Supabase roster.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to remove driver.", "error");
    }
  };

  const handleImportLegacy = async () => {
    if (!operatorId || legacyDrivers.length === 0) return;
    setImporting(true);
    let importedCount = 0;
    let skippedCount = 0;
    try {
      for (const d of legacyDrivers) {
        try {
          await createPartnerDriver({
            name: d.name,
            phone: d.phone,
            license_no: d.license_no,
            license_expiry: d.license_expiry || "",
          });
          importedCount++;
        } catch {
          skippedCount++;
        }
      }
      if (importedCount > 0) {
        clearLegacyLocalDrivers(operatorId);
        setLegacyDrivers([]);
        await loadFromServer();
        showToast(
          `Imported ${importedCount} driver${importedCount > 1 ? "s" : ""} to Supabase${
            skippedCount > 0 ? ` (${skippedCount} skipped)` : ""
          }.`,
          "success"
        );
      } else {
        showToast("Could not import local drivers — check migration status or duplicate DL numbers.", "error");
      }
    } finally {
      setImporting(false);
    }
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
              Synced to Supabase PostgreSQL — access drivers and DL expiry status from any device.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {operatorId && (
            <button
              type="button"
              onClick={loadFromServer}
              disabled={loading}
              aria-label="Refresh driver roster"
              className="p-1.5 rounded-xl border border-[#E5EAF0] hover:bg-[#F7F8FA] text-[#475569] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (showForm) resetForm();
              else setShowForm(true);
            }}
            disabled={!operatorId}
            className="px-3 py-1.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? "Cancel" : "Add Driver"}</span>
          </button>
        </div>
      </div>

      {/* Legacy localStorage import banner (only shown when found) */}
      {operatorId && legacyDrivers.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <Upload className="w-4 h-4 shrink-0" />
            <span>
              Found <strong>{legacyDrivers.length}</strong> driver{legacyDrivers.length > 1 ? "s" : ""} saved locally on this device before cloud sync.
            </span>
          </div>
          <button
            type="button"
            onClick={handleImportLegacy}
            disabled={importing}
            className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {importing ? "Importing..." : "Import from this device"}
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{errorMsg}</span>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2.5">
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
            <input
              type="date"
              value={licenseExpiry}
              onChange={(e) => setLicenseExpiry(e.target.value)}
              aria-label="Driving licence expiry date"
              className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs focus:outline-none focus:border-[#075E54]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs font-semibold text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Saving..." : editingId ? "Update Driver" : "Save Driver"}
            </button>
          </div>
        </form>
      )}

      {!operatorId ? (
        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-dashed border-[#CBD5E1] text-center text-xs text-[#718096]">
          Sign in as a Fleet Partner to manage your Supabase-synced driver roster.
        </div>
      ) : loading ? (
        <div className="p-4 rounded-xl bg-[#F7F8FA] text-center text-xs text-[#718096]">
          Loading saved drivers from Supabase...
        </div>
      ) : drivers.length === 0 && !errorMsg ? (
        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-dashed border-[#CBD5E1] text-center text-xs text-[#718096]">
          No saved drivers yet. Add your regular drivers to autofill trip sheets from any device.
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
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(d)}
                    aria-label={`Edit ${d.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#075E54] hover:bg-[#DDF7ED]/50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(d.id)}
                    aria-label={`Remove ${d.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
