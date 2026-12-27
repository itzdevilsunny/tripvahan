"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  ShieldCheck,
  Car,
  Compass,
  RotateCcw,
  BookmarkCheck,
  Trash2,
  Send,
  Upload,
  Receipt,
  Camera,
  MapPin,
  Navigation,
  Phone,
  LogOut,
  Check,
  ExternalLink,
  ChevronDown,
} from "lucide-react";
import { UserRole } from "@/lib/types";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/components/common/ToastProvider";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { SavedTripDraft, deleteTripDraft, loadSavedDrafts } from "@/lib/tripDrafts";
import {
  clearGstBillingProfile,
  isValidGstin,
  loadGstBillingProfile,
  saveGstBillingProfile,
} from "@/lib/gstBillingProfile";
import {
  buildGoogleMapsLink,
  loadUserProfileExtras,
  saveUserProfileExtras,
} from "@/lib/userProfileExtras";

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
    description: "Manage vehicles, rate cards, open requests & trip sheets",
    icon: Car,
  },
  {
    id: "admin",
    label: "Admin",
    description: "Verification console, disputes & platform compliance",
    icon: ShieldCheck,
  },
];

function formatRoleLabel(role: UserRole): string {
  if (role === "operator") return "Fleet Partner";
  if (role === "admin") return "Admin";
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
  const { user, profile, role: authRole, signOut, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [savedDrafts, setSavedDrafts] = useState<SavedTripDraft[]>([]);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string>("");
  const [contactPhone, setContactPhone] = useState("");
  const [savedAddress, setSavedAddress] = useState("");
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [locating, setLocating] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [gstCompany, setGstCompany] = useState("");
  const [gstin, setGstin] = useState("");
  const [gstAddress, setGstAddress] = useState("");
  const [gstMsg, setGstMsg] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("tripvahan_theme_v1") === "dark";
      setDarkMode(saved);
      document.documentElement.classList.toggle("tv-dark", saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("tv-dark", next);
    try {
      window.localStorage.setItem("tripvahan_theme_v1", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSavedDrafts(loadSavedDrafts());
    setProfileMsg(null);
    setGstMsg(null);

    const extras = loadUserProfileExtras(user?.id);
    setAvatarDataUrl(extras.avatarDataUrl || "");
    setContactPhone(extras.phone || profile?.phone || "");
    setSavedAddress(extras.savedAddress || "");
    setCoords({
      lat: typeof extras.latitude === "number" ? extras.latitude : null,
      lng: typeof extras.longitude === "number" ? extras.longitude : null,
    });

    const existingGst = loadGstBillingProfile();
    setGstCompany(existingGst?.companyName || "");
    setGstin(existingGst?.gstin || "");
    setGstAddress(existingGst?.billingAddress || "");

    // Hydrate latest profile DP & saved address from Supabase across devices
    let active = true;
    if (user?.id && isSupabaseConfigured) {
      (async () => {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session?.access_token) return;
          const res = await fetch("/api/profile", {
            headers: { Authorization: `Bearer ${session.access_token}` },
            cache: "no-store",
          });
          if (!res.ok || !active) return;
          const json = await res.json();
          const row = json?.profile;
          if (!row) return;
          const cloudPatch: Record<string, any> = {};
          if (typeof row.avatar_data_url === "string" && row.avatar_data_url) {
            setAvatarDataUrl(row.avatar_data_url);
            cloudPatch.avatarDataUrl = row.avatar_data_url;
          }
          if (typeof row.phone === "string" && row.phone) {
            setContactPhone(row.phone);
            cloudPatch.phone = row.phone;
          }
          if (typeof row.saved_address === "string" && row.saved_address) {
            setSavedAddress(row.saved_address);
            cloudPatch.savedAddress = row.saved_address;
          }
          if (typeof row.saved_lat === "number" && typeof row.saved_lng === "number") {
            setCoords({ lat: row.saved_lat, lng: row.saved_lng });
            cloudPatch.latitude = row.saved_lat;
            cloudPatch.longitude = row.saved_lng;
          }
          if (Object.keys(cloudPatch).length > 0) {
            saveUserProfileExtras(user.id, cloudPatch);
          }
        } catch {
          // Keep existing device cache cleanly on network failure
        }
      })();
    }

    const refreshDrafts = () => setSavedDrafts(loadSavedDrafts());
    window.addEventListener("tripvahan:drafts-updated", refreshDrafts);
    return () => {
      active = false;
      window.removeEventListener("tripvahan:drafts-updated", refreshDrafts);
    };
  }, [isOpen, user?.id, profile?.phone]);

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
  const visibleRoleOptions = ROLE_OPTIONS.filter((opt) => opt.id !== "admin" || isAdminAccount);

  const mapsLink = buildGoogleMapsLink({
    savedAddress,
    latitude: coords.lat,
    longitude: coords.lng,
  });

  const syncProfileToCloud = async (payload: Record<string, unknown>): Promise<boolean> => {
    if (!user?.id || !isSupabaseConfigured) return false;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return false;
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    if (!file.type.startsWith("image/")) {
      setProfileMsg("Please select a valid image file (JPG, PNG, WEBP).");
      return;
    }
    if (file.size > 400 * 1024) {
      setProfileMsg("Please choose an image smaller than 400 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      setAvatarDataUrl(dataUrl);
      saveUserProfileExtras(user.id, { avatarDataUrl: dataUrl });
      const synced = await syncProfileToCloud({ avatar_data_url: dataUrl });
      setProfileMsg(synced ? "Profile photo synced to your account!" : "Profile photo updated on this device.");
      showToast(synced ? "Profile photo synced" : "Profile photo updated", "success");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = async () => {
    if (!user?.id) return;
    setAvatarDataUrl("");
    saveUserProfileExtras(user.id, { avatarDataUrl: "" });
    const synced = await syncProfileToCloud({ avatar_data_url: null });
    setProfileMsg(synced ? "Profile photo removed from your account." : "Profile photo removed.");
  };

  const handleUseLiveLocation = () => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setProfileMsg("Live location is not supported in this browser.");
      return;
    }
    setLocating(true);
    setProfileMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });

        let resolvedAddress = "";
        try {
          const res = await fetch(
            `/api/reverse-geocode?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const data = await res.json();
            if (typeof data?.address === "string" && data.address.trim()) {
              resolvedAddress = data.address.trim();
            } else if (typeof data?.shortLabel === "string" && data.shortLabel.trim()) {
              resolvedAddress = data.shortLabel.trim();
            }
          }
        } catch {
          // Handled cleanly below without filling raw GPS numbers
        }

        if (resolvedAddress) {
          setSavedAddress(resolvedAddress);
          if (user?.id) {
            saveUserProfileExtras(user.id, {
              latitude: lat,
              longitude: lng,
              savedAddress: resolvedAddress,
            });
          }
          setProfileMsg("Live address detected! Click Open in Google Maps for exact directions.");
          showToast("Live address updated", "success");
        } else {
          if (user?.id) {
            saveUserProfileExtras(user.id, {
              latitude: lat,
              longitude: lng,
            });
          }
          setProfileMsg("Exact pin saved for Google Maps. Could not fetch street address—please type it or retry.");
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
        setProfileMsg("Location permission denied. You can still type your address manually.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveProfileDetails = async () => {
    if (!user?.id) return;
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const cleanPhone = contactPhone.trim();
      const cleanAddr = savedAddress.trim();
      saveUserProfileExtras(user.id, {
        phone: cleanPhone,
        savedAddress: cleanAddr,
        latitude: coords.lat,
        longitude: coords.lng,
      });

      if (isSupabaseConfigured) {
        const synced = await syncProfileToCloud({
          phone: cleanPhone || null,
          saved_address: cleanAddr || null,
          saved_lat: coords.lat,
          saved_lng: coords.lng,
        });
        if (synced) {
          await refreshProfile();
          setProfileMsg("Profile synced to your account!");
          showToast("Profile synced across devices", "success");
          return;
        }
      }
      setProfileMsg("Profile details saved on this device.");
      showToast("Profile updated", "success");
    } catch {
      setProfileMsg("Saved locally on this device.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    onClose();
    showToast("Logged out successfully", "info");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5EAF0] flex flex-col"
      >
        {/* Clean Editorial White Header (no bulky AI dark slab) */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#E5EAF0] px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="profile-modal-title" className="text-base font-bold text-[#172B2A] tracking-tight">
              {user ? "My Profile" : "Account"}
            </h2>
            <p className="text-[11px] text-[#718096]">
              {user ? "Details, saved drafts & preferences" : "Sign in to manage your profile & trips"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-8 h-8 rounded-full bg-[#F7F8FA] hover:bg-slate-200/70 flex items-center justify-center text-[#475569] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 flex-1">
          {/* #6 Optional Dark / Light Theme Toggle */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] text-xs">
            <span className="font-semibold text-[#172B2A]">Appearance</span>
            <button
              type="button"
              onClick={handleToggleDarkMode}
              className="px-3 py-1 rounded-lg bg-white border border-[#E5EAF0] hover:border-[#075E54] text-[11px] font-semibold text-[#075E54] cursor-pointer transition-colors"
            >
              {darkMode ? "Switch to Light" : "Switch to Dark"}
            </button>
          </div>
          {user ? (
            <>
              {/* Profile Identity & Editable DP */}
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  {avatarDataUrl ? (
                    <img
                      src={avatarDataUrl}
                      alt="Your profile"
                      className="w-16 h-16 rounded-full object-cover border-2 border-[#E5EAF0]"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-[#075E54] text-white flex items-center justify-center font-bold text-xl">
                      {profile?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"}
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Change profile photo"
                    aria-label="Change profile photo"
                    className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-white border border-[#E5EAF0] shadow-sm hover:bg-[#F7F8FA] flex items-center justify-center text-[#075E54] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold text-[#172B2A] truncate">
                    {profile?.full_name || "Tripvahan Member"}
                  </p>
                  <p className="text-xs text-[#718096] truncate">{user.email}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {accountRole && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54]">
                        {formatRoleLabel(accountRole)}
                      </span>
                    )}
                    {avatarDataUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        className="text-[10px] font-medium text-[#718096] hover:text-red-600 cursor-pointer"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional Contact & Saved Address + Live Location */}
              <div className="space-y-3 pt-1 border-t border-[#E5EAF0]">
                <h3 className="text-xs font-bold text-[#172B2A]">Contact &amp; Pickup Address <span className="font-normal text-[#718096]">(optional)</span></h3>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[#475569] flex items-center gap-1">
                    <Phone className="w-3 h-3 text-[#075E54]" /> Contact Number
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] focus:bg-white text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-medium text-[#475569] flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#075E54]" /> Saved Address
                    </label>
                    <button
                      type="button"
                      onClick={handleUseLiveLocation}
                      disabled={locating}
                      className="text-[11px] font-semibold text-[#075E54] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Navigation className={`w-3 h-3 ${locating ? "animate-pulse" : ""}`} />
                      {locating ? "Locating..." : "Use Live Location"}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={savedAddress}
                    onChange={(e) => setSavedAddress(e.target.value)}
                    placeholder="House / Street, Area, City"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] focus:bg-white text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                  />
                  {mapsLink && (
                    <a
                      href={mapsLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#075E54] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open in Google Maps
                    </a>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  {profileMsg ? (
                    <span className="text-[11px] font-medium text-[#075E54] flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      {profileMsg}
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#718096]">Helps partners reach you for trip queries</span>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveProfileDetails}
                    disabled={savingProfile}
                    className="px-3.5 py-1.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {savingProfile ? "Saving..." : "Save Profile"}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0] text-center space-y-2.5">
              <p className="text-xs font-semibold text-[#172B2A]">Sign in to view your profile</p>
              <p className="text-[11px] text-[#718096]">
                Manage your photo, contact number, saved address, trip drafts, and bookings.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold cursor-pointer"
              >
                Sign In / Register
              </button>
            </div>
          )}

          {/* Saved Trip Drafts */}
          <div className="space-y-2 pt-3 border-t border-[#E5EAF0]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BookmarkCheck className="w-3.5 h-3.5 text-[#075E54]" />
                <h3 className="text-xs font-bold text-[#172B2A]">
                  Saved Trip Drafts ({savedDrafts.length})
                </h3>
              </div>
              <span className="text-[10px] text-[#718096]">On this device</span>
            </div>

            {savedDrafts.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] text-[11px] text-[#718096]">
                No saved drafts yet. Save a route in <strong>Plan Trip</strong> to find it here.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                {savedDrafts.map((draft) => {
                  const pax =
                    (draft.adults_count || 0) +
                    (draft.children_count || 0) +
                    (draft.seniors_count || 0);
                  return (
                    <div
                      key={draft.id}
                      className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#172B2A] truncate">
                            {draft.title || `${draft.origin} → ${draft.destination}`}
                          </p>
                          <p className="text-[10px] text-[#718096] truncate">
                            {draft.stops.length > 0 ? `Via ${draft.stops.join(", ")} · ` : ""}
                            {draft.duration} · {pax} pax · ₹
                            {Number(draft.target_budget || 0).toLocaleString("en-IN")}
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

          {/* Collapsible GST Billing Profile */}
          <details className="group rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/60 overflow-hidden">
            <summary className="px-3.5 py-2.5 text-xs font-semibold text-[#172B2A] cursor-pointer list-none flex items-center justify-between select-none">
              <span className="inline-flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#075E54]" />
                GST Billing Profile <span className="font-normal text-[#718096]">(optional)</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#718096] transition-transform group-open:rotate-180" />
            </summary>
            <div className="p-3.5 pt-2 space-y-2 border-t border-[#E5EAF0] bg-white">
              <input
                type="text"
                value={gstCompany}
                onChange={(e) => setGstCompany(e.target.value)}
                placeholder="Company / Organization name"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] text-xs focus:outline-none focus:border-[#075E54]"
              />
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
                placeholder="GSTIN (15 chars, e.g. 07ABCDE1234F1Z5)"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] text-xs font-mono uppercase focus:outline-none focus:border-[#075E54]"
              />
              <input
                type="text"
                value={gstAddress}
                onChange={(e) => setGstAddress(e.target.value)}
                placeholder="Billing address (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[#E5EAF0] text-xs focus:outline-none focus:border-[#075E54]"
              />
              <div className="flex items-center justify-between gap-2 pt-1">
                {gstMsg ? (
                  <span className="text-[10px] font-medium text-[#075E54]">{gstMsg}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      clearGstBillingProfile();
                      setGstCompany("");
                      setGstin("");
                      setGstAddress("");
                      setGstMsg("Cleared GST profile.");
                    }}
                    className="text-[10px] font-medium text-[#718096] hover:text-red-600 cursor-pointer"
                  >
                    Clear
                  </button>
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
                    setGstMsg("Saved!");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Save GST
                </button>
              </div>
            </div>
          </details>

          {/* Collapsible Workspace View Switcher */}
          <details className="group rounded-xl border border-[#E5EAF0] bg-[#F7F8FA]/60 overflow-hidden">
            <summary className="px-3.5 py-2.5 text-xs font-semibold text-[#172B2A] cursor-pointer list-none flex items-center justify-between select-none">
              <span>Switch Workspace View ({formatRoleLabel(currentRole)})</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#718096] transition-transform group-open:rotate-180" />
            </summary>
            <div className="p-3 space-y-1.5 border-t border-[#E5EAF0] bg-white">
              {isPreviewOverride && accountRole && (
                <button
                  type="button"
                  onClick={() => {
                    onRoleChange(accountRole);
                    onClose();
                  }}
                  className="text-[11px] font-semibold text-[#075E54] hover:underline flex items-center gap-1 mb-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset to {formatRoleLabel(accountRole)}
                </button>
              )}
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
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? "bg-[#F0FAF6] border-[#075E54]"
                        : "bg-white border-[#E5EAF0] hover:bg-[#F7F8FA]"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#075E54]" : "text-[#718096]"}`} />
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold text-[#172B2A] block">{opt.label}</span>
                      <span className="text-[10px] text-[#718096] block truncate">{opt.description}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </details>
        </div>

        {/* Sticky Log Out Footer when signed in */}
        {user && (
          <div className="sticky bottom-0 bg-white border-t border-[#E5EAF0] p-4 space-y-2.5">
            {/* #3 Referral Invite Card (Pilot) */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 text-[11px]">
              <div className="min-w-0">
                <span className="font-bold text-[#075E54] block truncate">
                  Invite Friends · Code TV-{user.id.slice(0, 6).toUpperCase()}
                </span>
                <span className="text-[10px] text-[#475569]">Pilot referral link for group organizers</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const code = `TV-${user.id.slice(0, 6).toUpperCase()}`;
                  const txt = `Plan verified yellow-plate outstation group trips on Tripvahan! Use my referral code ${code}: https://tripvahan.vercel.app`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank", "noopener,noreferrer");
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-[10px] font-semibold cursor-pointer shrink-0"
              >
                Invite
              </button>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 px-4 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
