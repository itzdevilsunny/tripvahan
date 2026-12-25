"use client";

import React, { useEffect, useState } from "react";
import { X, ShieldCheck, Car, Compass, Bell, UserCheck, RotateCcw, Settings, BookmarkCheck, Trash2, Send, Upload, Presentation, Receipt } from "lucide-react";
import { UserRole } from "@/lib/types";
import { useAuth } from "@/lib/authContext";
import { SavedTripDraft, deleteTripDraft, loadSavedDrafts } from "@/lib/tripDrafts";
import {
  clearGstBillingProfile,
  isValidGstin,
  loadGstBillingProfile,
  saveGstBillingProfile,
} from "@/lib/gstBillingProfile";
import {
  SHOWCASE_EVENT,
  isShowcaseModeEnabled,
  setShowcaseModeEnabled,
} from "@/lib/showcaseMode";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  onOpenAuth: () => void;
  onLoadDraft?: (draft: SavedTripDraft) => void;
  onSubmitDraft?: (draft: SavedTripDraft) => void;
}

const ROLE_OPTIONS: {
  id: UserRole;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "traveller",
    label: "Traveller",
    description: "Plan trips, compare quotes, manage bookings & reviews",
    icon: Compass,
  },
  {
    id: "operator",
    label: "Fleet Partner",
    description: "Manage vehicles, compliance docs, quotes & trip sheets",
    icon: Car,
  },
  {
    id: "admin",
    label: "Admin",
    description: "Platform verification, compliance oversight & alerts",
    icon: ShieldCheck,
  },
];

function formatRoleLabel(role: UserRole): string {
  if (role === "operator") return "Fleet Partner";
  if (role === "admin") return "Platform Admin";
  return "Traveller";
}

export default function SettingsModal({
  isOpen,
  onClose,
  currentRole,
  onRoleChange,
  onOpenAuth,
  onLoadDraft,
  onSubmitDraft,
}: SettingsModalProps) {
  const { user, profile, role: authRole } = useAuth();
  const [savedDrafts, setSavedDrafts] = useState<SavedTripDraft[]>([]);
  const [showcaseEnabled, setShowcaseEnabled] = useState(false);
  const [gstCompany, setGstCompany] = useState("");
  const [gstin, setGstin] = useState("");
  const [gstAddress, setGstAddress] = useState("");
  const [gstMsg, setGstMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSavedDrafts(loadSavedDrafts());
    setShowcaseEnabled(isShowcaseModeEnabled());
    const existingGst = loadGstBillingProfile();
    setGstCompany(existingGst?.companyName || "");
    setGstin(existingGst?.gstin || "");
    setGstAddress(existingGst?.billingAddress || "");
    setGstMsg(null);
    const refreshDrafts = () => setSavedDrafts(loadSavedDrafts());
    const refreshShowcase = () => setShowcaseEnabled(isShowcaseModeEnabled());
    window.addEventListener("tripvahan:drafts-updated", refreshDrafts);
    window.addEventListener(SHOWCASE_EVENT, refreshShowcase);
    return () => {
      window.removeEventListener("tripvahan:drafts-updated", refreshDrafts);
      window.removeEventListener(SHOWCASE_EVENT, refreshShowcase);
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const accountRole: UserRole | null = !user
    ? null
    : profile?.role === "admin" || profile?.role === "operator" || profile?.role === "traveller"
    ? profile.role
    : authRole;
  const isAdminAccount = accountRole === "admin";
  const isPreviewOverride = Boolean(accountRole && accountRole !== currentRole);

  // Admin workspace option is reserved for authenticated Admin accounts (or explicit Demo Showcase Mode)
  const visibleRoleOptions = ROLE_OPTIONS.filter(
    (opt) => opt.id !== "admin" || isAdminAccount || showcaseEnabled
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-xl border border-[#E5EAF0] relative"
      >
        {/* Header */}
        <div className="bg-[#075E54] text-white p-5 relative sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 mb-1">
            <Settings className="w-4 h-4 text-[#DDF7ED]" />
            <span className="text-[11px] uppercase font-medium tracking-wider bg-white/15 text-white px-2 py-0.5 rounded-full">
              Settings
            </span>
          </div>
          <h2 id="settings-modal-title" className="text-lg font-semibold tracking-tight">
            Account &amp; Workspace
          </h2>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            Manage your session, notification preferences, and workspace view.
          </p>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Account & Session */}
          <div className="p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#075E54] text-white flex items-center justify-center font-semibold text-sm shrink-0">
                {user
                  ? profile?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"
                  : <UserCheck className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#172B2A] truncate">
                  {user ? profile?.full_name || "Tripvahan Member" : "Browsing as Guest"}
                </p>
                <p className="text-[11px] text-[#718096] truncate">
                  {user ? user.email : "Sign in to sync trips, quotes & bookings"}
                </p>
                {accountRole && (
                  <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54] uppercase">
                    Account Role: {formatRoleLabel(accountRole)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#E5EAF0] text-xs font-semibold text-[#075E54] hover:bg-[#DDF7ED]/50 transition-colors shrink-0 cursor-pointer"
            >
              {user ? "Account" : "Sign In"}
            </button>
          </div>

          {/* Demo Showcase Mode Toggle (SEVA First Innovation Challenge) */}
          <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Presentation className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-950">Demo Showcase Mode</p>
                <p className="text-[11px] text-amber-900/80 mt-0.5 leading-snug">
                  Enables SEVA First role switcher &amp; no-login browser demo quotes. All server APIs, RLS &amp; payment checks stay strictly protected.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showcaseEnabled}
              aria-label="Toggle Demo Showcase Mode"
              onClick={() => {
                const next = !showcaseEnabled;
                setShowcaseModeEnabled(next);
                setShowcaseEnabled(next);
              }}
              className={`w-10 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                showcaseEnabled ? "bg-amber-600" : "bg-slate-300"
              }`}
            >
              <div
                className={`bg-white w-5 h-5 rounded-full shadow-xs transform transition-transform ${
                  showcaseEnabled ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Admin-only Notifications Note */}
          <div className="p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] flex items-start gap-2.5">
            <Bell className="w-4 h-4 text-[#075E54] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-[#172B2A]">Top-Bar Notifications</p>
              <p className="text-[11px] text-[#718096] mt-0.5 leading-snug">
                {isAdminAccount
                  ? "Enabled for your Admin account in the main header for live compliance and verification alerts."
                  : "Top-bar notification bell alerts are restricted to authenticated Admin accounts."}
              </p>
            </div>
          </div>

          {/* Saved Trip Drafts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BookmarkCheck className="w-3.5 h-3.5 text-[#075E54]" />
                <h3 className="text-xs font-semibold text-[#172B2A]">Saved Trip Drafts</h3>
              </div>
              <span className="text-[10px] text-[#718096]">Saved on this device</span>
            </div>

            {savedDrafts.length === 0 ? (
              <div className="p-3 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] text-[11px] text-[#718096]">
                No saved drafts yet. Click <strong>Save Trip Plan as Draft</strong> in Plan Trip to keep a draft here.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                {savedDrafts.map((draft) => {
                  const pax = (draft.adults_count || 0) + (draft.children_count || 0) + (draft.seniors_count || 0);
                  return (
                    <div
                      key={draft.id}
                      className="p-3 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#172B2A] truncate">
                            {draft.title || `${draft.origin} → ${draft.destination}`}
                          </p>
                          <p className="text-[10px] text-[#718096] truncate">
                            {draft.stops.length > 0 ? `Via ${draft.stops.join(", ")} · ` : ""}
                            {draft.duration} · {pax} pax · ₹{Number(draft.target_budget || 0).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSavedDrafts(deleteTripDraft(draft.id))}
                          aria-label={`Delete draft ${draft.title}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onLoadDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              onLoadDraft(draft);
                              onClose();
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-white border border-[#E5EAF0] hover:border-[#075E54] text-[11px] font-semibold text-[#172B2A] flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Upload className="w-3 h-3 text-[#075E54]" />
                            Load
                          </button>
                        )}
                        {onSubmitDraft && (
                          <button
                            type="button"
                            onClick={() => {
                              onSubmitDraft(draft);
                              onClose();
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-[11px] font-semibold text-white flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            Submit Query
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Saved Corporate GST Billing Profile */}
          <div className="p-3.5 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#075E54]" />
                <h3 className="text-xs font-semibold text-[#172B2A]">GST Billing Profile (Optional)</h3>
              </div>
              {(gstCompany || gstin) && (
                <button
                  type="button"
                  onClick={() => {
                    clearGstBillingProfile();
                    setGstCompany("");
                    setGstin("");
                    setGstAddress("");
                    setGstMsg("Cleared GST billing profile.");
                  }}
                  className="text-[10px] font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#718096] leading-snug">
              Auto-fills buyer GSTIN details on printable SAC 996412 booking vouchers.
            </p>
            <div className="space-y-2">
              <input
                type="text"
                value={gstCompany}
                onChange={(e) => setGstCompany(e.target.value)}
                placeholder="Company / Organization name"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs focus:outline-none focus:border-[#075E54]"
              />
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
                placeholder="GSTIN (15 chars, e.g. 07ABCDE1234F1Z5)"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs font-mono uppercase focus:outline-none focus:border-[#075E54]"
              />
              <input
                type="text"
                value={gstAddress}
                onChange={(e) => setGstAddress(e.target.value)}
                placeholder="Billing address (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-white text-xs focus:outline-none focus:border-[#075E54]"
              />
              <div className="flex items-center justify-between gap-2">
                {gstMsg ? (
                  <span className="text-[10px] font-medium text-[#075E54]">{gstMsg}</span>
                ) : (
                  <span className="text-[10px] text-[#718096]">Saved on this device</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (gstin && !isValidGstin(gstin)) {
                      setGstMsg("Enter a valid 15-character GSTIN.");
                      return;
                    }
                    saveGstBillingProfile({
                      companyName: gstCompany,
                      gstin,
                      billingAddress: gstAddress,
                    });
                    setGstMsg("GST profile saved!");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Save GST
                </button>
              </div>
            </div>
          </div>

          {/* Workspace View / Role Switcher */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[#172B2A]">Workspace View</h3>
                <p className="text-[11px] text-[#718096]">
                  Preview {isAdminAccount ? "Traveller, Fleet Partner, or Admin" : "Traveller or Fleet Partner"} consoles. Protected APIs always enforce your real Supabase role.
                </p>
              </div>
              {isPreviewOverride && accountRole && (
                <button
                  type="button"
                  onClick={() => {
                    onRoleChange(accountRole);
                    onClose();
                  }}
                  className="text-[11px] font-semibold text-[#075E54] hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-2">
              {visibleRoleOptions.map((opt) => {
                const Icon = opt.icon;
                const active = currentRole === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onRoleChange(opt.id);
                      onClose();
                    }}
                    className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center gap-3 cursor-pointer ${
                      active
                        ? "bg-[#F0FAF6] border-[#075E54] shadow-xs"
                        : "bg-white border-[#E5EAF0] hover:border-[#075E54]/40 hover:bg-[#F7F8FA]"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? "bg-[#075E54] text-white" : "bg-[#F7F8FA] text-[#718096]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#172B2A]">{opt.label}</span>
                        {active && (
                          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54]">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#718096] leading-snug">{opt.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
