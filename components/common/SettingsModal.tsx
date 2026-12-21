"use client";

import React, { useEffect } from "react";
import { X, ShieldCheck, Car, Compass, Bell, UserCheck, RotateCcw, Settings } from "lucide-react";
import { UserRole } from "@/lib/types";
import { useAuth } from "@/lib/authContext";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  onOpenAuth: () => void;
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
}: SettingsModalProps) {
  const { user, profile, role: authRole } = useAuth();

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

  // Admin workspace option is strictly reserved for authenticated Admin accounts
  const visibleRoleOptions = ROLE_OPTIONS.filter(
    (opt) => opt.id !== "admin" || isAdminAccount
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
