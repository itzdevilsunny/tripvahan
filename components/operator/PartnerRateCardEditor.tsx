"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calculator, CheckCircle2, IndianRupee, Save, Trash2, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useToast } from "@/components/common/ToastProvider";
import {
  PARTNER_RATE_CARDS,
  SavedPartnerRateCard,
  VehicleRateCard,
  estimatePartnerCost,
} from "@/lib/routeUtils";

const TIER_ORDER: VehicleRateCard["id"][] = ["sedan", "suv", "tempo", "coach"];

export default function PartnerRateCardEditor() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [savedCards, setSavedCards] = useState<SavedPartnerRateCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedTier, setSelectedTier] = useState<VehicleRateCard["id"]>("suv");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Editor form state
  const [ratePerKm, setRatePerKm] = useState<string>(String(PARTNER_RATE_CARDS.suv.ratePerKm));
  const [minKmPerDay, setMinKmPerDay] = useState<string>(String(PARTNER_RATE_CARDS.suv.minKmPerDay));
  const [driverAllowance, setDriverAllowance] = useState<string>(
    String(PARTNER_RATE_CARDS.suv.driverAllowancePerDay)
  );
  const [tollFactor, setTollFactor] = useState<string>(String(PARTNER_RATE_CARDS.suv.tollFactorPerKm));
  const [nightCharge, setNightCharge] = useState<string>("0");
  const [notes, setNotes] = useState<string>("");

  // Live preview sample trip controls (default Golden Triangle 3D/2N)
  const [previewOneWayKm, setPreviewOneWayKm] = useState<number>(340);
  const [previewDays, setPreviewDays] = useState<number>(3);

  const getToken = useCallback(async () => {
    if (!isSupabaseConfigured) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token || null;
  }, []);

  const loadRateCards = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setSavedCards([]);
      setErrorMsg(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      if (!token) {
        setSavedCards([]);
        return;
      }
      const res = await fetch("/api/partner/rate-cards", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        throw new Error(`Unexpected response from rate cards API (HTTP ${res.status})`);
      }
      if (!res.ok) {
        setErrorMsg(json?.error || "Unable to load saved rate cards");
        return;
      }
      setSavedCards(Array.isArray(json?.data) ? json.data : []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Network error loading rate cards");
    } finally {
      setLoading(false);
    }
  }, [user, getToken]);

  useEffect(() => {
    loadRateCards();
  }, [loadRateCards]);

  // Populate editor inputs whenever selectedTier or savedCards change
  const activeSavedCard = useMemo(
    () => savedCards.find((c) => c.vehicle_category === selectedTier && !c.vehicle_id) || null,
    [savedCards, selectedTier]
  );

  useEffect(() => {
    const def = PARTNER_RATE_CARDS[selectedTier];
    if (activeSavedCard) {
      setRatePerKm(String(activeSavedCard.rate_per_km));
      setMinKmPerDay(String(activeSavedCard.min_km_per_day));
      setDriverAllowance(String(activeSavedCard.driver_allowance_per_day));
      setTollFactor(String(activeSavedCard.toll_factor_per_km ?? def.tollFactorPerKm));
      setNightCharge(String(activeSavedCard.night_charge_per_night ?? 0));
      setNotes(activeSavedCard.state_permit_notes || "");
    } else {
      setRatePerKm(String(def.ratePerKm));
      setMinKmPerDay(String(def.minKmPerDay));
      setDriverAllowance(String(def.driverAllowancePerDay));
      setTollFactor(String(def.tollFactorPerKm));
      setNightCharge("0");
      setNotes("");
    }
  }, [selectedTier, activeSavedCard]);

  const previewEstimate = useMemo(() => {
    return estimatePartnerCost({
      oneWayDistanceKm: Math.max(50, previewOneWayKm),
      duration: `${Math.max(1, previewDays)} Days`,
      circuitType: "Round Trip",
      tier: selectedTier,
      customRateCard: {
        ratePerKm: Number(ratePerKm) > 0 ? Number(ratePerKm) : undefined,
        minKmPerDay: Number(minKmPerDay) >= 0 ? Number(minKmPerDay) : undefined,
        driverAllowancePerDay: Number(driverAllowance) >= 0 ? Number(driverAllowance) : undefined,
        tollFactorPerKm: Number(tollFactor) >= 0 ? Number(tollFactor) : undefined,
        nightChargePerNight: Number(nightCharge) >= 0 ? Number(nightCharge) : 0,
      },
    });
  }, [previewOneWayKm, previewDays, selectedTier, ratePerKm, minKmPerDay, driverAllowance, tollFactor, nightCharge]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast("Sign in as a Fleet Partner to save rate cards.", "info");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      if (!token) {
        showToast("Session expired. Please sign in again.", "error");
        return;
      }
      const res = await fetch("/api/partner/rate-cards", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vehicle_category: selectedTier,
          rate_per_km: Number(ratePerKm),
          min_km_per_day: Number(minKmPerDay),
          driver_allowance_per_day: Number(driverAllowance),
          toll_factor_per_km: Number(tollFactor),
          night_charge_per_night: Number(nightCharge),
          state_permit_notes: notes,
          is_active: true,
        }),
      });
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        throw new Error(`Unexpected response from server (HTTP ${res.status})`);
      }
      if (!res.ok) {
        const msg = json?.error || "Failed to save rate card";
        setErrorMsg(msg);
        showToast(msg, "error");
        return;
      }
      showToast(
        `${PARTNER_RATE_CARDS[selectedTier].shortLabel} rate card saved to Supabase.`,
        "success"
      );
      await loadRateCards();
    } catch (err: any) {
      const msg = err?.message || "Failed to save rate card";
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    setDeletingId(id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/partner/rate-cards?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        throw new Error(`Unexpected response from server (HTTP ${res.status})`);
      }
      if (!res.ok) {
        showToast(json?.error || "Failed to reset rate card", "error");
        return;
      }
      showToast("Custom rate card removed — reverted to default reference.", "info");
      await loadRateCards();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete rate card", "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#DDF7ED] text-[#075E54] flex items-center justify-center shrink-0">
            <IndianRupee className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172B2A] leading-tight">
              Partner Rate Cards
            </h3>
            <p className="text-[11px] text-[#718096]">
              Manage your ₹/km, minimum km/day slab, and driver bata stored in Supabase.
            </p>
          </div>
        </div>
        <span
          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
            activeSavedCard
              ? "bg-[#DDF7ED] text-[#075E54]"
              : "bg-slate-100 text-[#475569]"
          }`}
        >
          {activeSavedCard ? "Saved in DB" : "Default Reference"}
        </span>
      </div>

      {/* Tier selector pills */}
      <div className="flex flex-wrap gap-1.5">
        {TIER_ORDER.map((tier) => {
          const card = PARTNER_RATE_CARDS[tier];
          const saved = savedCards.some((c) => c.vehicle_category === tier && !c.vehicle_id);
          const isSelected = selectedTier === tier;
          return (
            <button
              key={tier}
              type="button"
              onClick={() => setSelectedTier(tier)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                isSelected
                  ? "bg-[#075E54] text-white border-[#075E54]"
                  : "bg-[#F7F8FA] text-[#475569] border-[#E5EAF0] hover:border-[#075E54]/40"
              }`}
            >
              <span>{card.shortLabel}</span>
              {saved && (
                <CheckCircle2
                  className={`w-3 h-3 ${isSelected ? "text-[#DDF7ED]" : "text-[#075E54]"}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!user ? (
        <p className="text-xs text-[#718096] bg-[#F7F8FA] border border-[#E5EAF0] rounded-xl p-3">
          Sign in as a <strong>Fleet Partner</strong> to edit and save your custom rate cards. Showing default reference rates below.
        </p>
      ) : null}

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="text-[11px] font-medium text-[#172B2A] block mb-1">
              Rate (₹ / km)
            </label>
            <input
              type="number"
              step="0.5"
              min="1"
              max="500"
              value={ratePerKm}
              onChange={(e) => setRatePerKm(e.target.value)}
              disabled={!user || saving}
              required
              className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] disabled:bg-[#F7F8FA]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#172B2A] block mb-1">
              Min km / day
            </label>
            <input
              type="number"
              step="10"
              min="0"
              max="1000"
              value={minKmPerDay}
              onChange={(e) => setMinKmPerDay(e.target.value)}
              disabled={!user || saving}
              required
              className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] disabled:bg-[#F7F8FA]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#172B2A] block mb-1">
              Driver Bata (₹/day)
            </label>
            <input
              type="number"
              step="50"
              min="0"
              max="10000"
              value={driverAllowance}
              onChange={(e) => setDriverAllowance(e.target.value)}
              disabled={!user || saving}
              required
              className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] disabled:bg-[#F7F8FA]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#172B2A] block mb-1">
              Toll Factor (₹/km)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="50"
              value={tollFactor}
              onChange={(e) => setTollFactor(e.target.value)}
              disabled={!user || saving}
              className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] disabled:bg-[#F7F8FA]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#172B2A] block mb-1">
              Night Halt (₹/night)
            </label>
            <input
              type="number"
              step="50"
              min="0"
              max="5000"
              value={nightCharge}
              onChange={(e) => setNightCharge(e.target.value)}
              disabled={!user || saving}
              className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] disabled:bg-[#F7F8FA]"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="text-[11px] font-medium text-[#172B2A] block mb-1">
              Permit / Notes
            </label>
            <input
              type="text"
              maxLength={280}
              placeholder="e.g. UP/RJ border extra"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={!user || saving}
              className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54] disabled:bg-[#F7F8FA]"
            />
          </div>
        </div>

        {/* Live sample trip calculation preview */}
        <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#075E54] flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5" />
              Live Sample Trip Preview
            </span>
            <div className="flex items-center gap-1.5 text-[11px]">
              <input
                type="number"
                min="50"
                max="3000"
                value={previewOneWayKm}
                onChange={(e) => setPreviewOneWayKm(Number(e.target.value) || 100)}
                className="w-16 px-1.5 py-0.5 rounded border border-[#075E54]/30 bg-white text-[#172B2A] text-center"
              />
              <span className="text-[#475569]">km ·</span>
              <input
                type="number"
                min="1"
                max="15"
                value={previewDays}
                onChange={(e) => setPreviewDays(Number(e.target.value) || 1)}
                className="w-12 px-1.5 py-0.5 rounded border border-[#075E54]/30 bg-white text-[#172B2A] text-center"
              />
              <span className="text-[#475569]">d</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px] text-[#475569]">
            <div>
              <span className="block text-[10px]">Billable km</span>
              <strong className="text-[#172B2A]">{previewEstimate.billableKm} km</strong>
            </div>
            <div>
              <span className="block text-[10px]">Driver + Night</span>
              <strong className="text-[#172B2A]">
                ₹{previewEstimate.driverAllowance.toLocaleString("en-IN")}
              </strong>
            </div>
            <div className="text-right">
              <span className="block text-[10px]">Sample Total</span>
              <strong className="text-[#075E54] text-sm">
                ₹{previewEstimate.total.toLocaleString("en-IN")}
              </strong>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {activeSavedCard ? (
            <button
              type="button"
              onClick={() => handleDelete(activeSavedCard.id)}
              disabled={deletingId === activeSavedCard.id}
              className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletingId === activeSavedCard.id ? "Removing..." : "Revert to Default"}
            </button>
          ) : (
            <span className="text-[11px] text-[#718096]">
              {loading ? "Loading saved cards..." : "Using default reference rates"}
            </span>
          )}

          <button
            type="submit"
            disabled={!user || saving || (profile?.role !== "operator" && profile?.role !== "admin")}
            className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save Rate Card"}
          </button>
        </div>
      </form>
    </div>
  );
}
