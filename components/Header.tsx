"use client";

import React, { useEffect, useState } from "react";
import { Car, LogIn, Bell, CheckCheck } from "lucide-react";
import { UserRole } from "@/lib/types";
import { useAuth } from "@/lib/authContext";
import { useRealtimeNotifications } from "@/lib/useRealtimeNotifications";
import { PROFILE_EXTRAS_EVENT, loadUserProfileExtras } from "@/lib/userProfileExtras";
import AuthModal from "./common/AuthModal";
import SettingsModal from "./common/SettingsModal";
import { SavedTripDraft } from "@/lib/tripDrafts";
import type { TabType } from "./BottomNav";

interface HeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  currentTab?: TabType;
  onTabChange?: (tab: TabType) => void;
  offersCount?: number;
  requestsCount?: number;
  onOpenDbModal?: () => void;
  onLoadDraft?: (draft: SavedTripDraft) => void;
  onSubmitDraft?: (draft: SavedTripDraft) => void;
  unreadCount?: number;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function Header({
  currentRole,
  onRoleChange,
  currentTab,
  onTabChange,
  offersCount = 0,
  requestsCount = 0,
  onLoadDraft,
  onSubmitDraft,
  unreadCount: externalUnreadCount = 0,
}: HeaderProps) {
  const { user, profile } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const isAdminAccount = Boolean(user && profile?.role === "admin");

  useEffect(() => {
    const syncAvatar = () => {
      if (!user?.id) {
        setAvatarUrl(null);
        return;
      }
      const extras = loadUserProfileExtras(user.id);
      setAvatarUrl(extras.avatarDataUrl || null);
    };
    syncAvatar();
    window.addEventListener(PROFILE_EXTRAS_EVENT, syncAvatar);
    return () => window.removeEventListener(PROFILE_EXTRAS_EVENT, syncAvatar);
  }, [user?.id]);

  const {
    notifications,
    unreadCount: liveUnreadCount,
    loading: notificationsLoading,
    error: notificationsError,
    markAsRead,
    markAllAsRead,
    refresh,
  } = useRealtimeNotifications({ enabled: isAdminAccount });

  useEffect(() => {
    if (!user && showNotifications) {
      setShowNotifications(false);
    }
  }, [user, showNotifications]);

  const effectiveUnreadCount = isAdminAccount ? liveUnreadCount : externalUnreadCount;

  const handleToggleNotifications = () => {
    if (!user) return;
    const next = !showNotifications;
    setShowNotifications(next);
    if (next && isAdminAccount) {
      refresh();
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#E5EAF0]/90 transition-all">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand / Logo */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#075E54] flex items-center justify-center text-white shadow-xs shrink-0">
              <Car className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 leading-tight">
                <span className="font-bold text-[#172B2A] tracking-tight text-base sm:text-lg">
                  Tripvahan
                </span>
                <span className="text-[9px] font-semibold bg-[#DDF7ED] text-[#075E54] px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                  {currentRole === "operator"
                    ? "Partner"
                    : currentRole === "admin"
                    ? "Admin"
                    : "Verified"}
                </span>
              </div>
              <p className="text-[10px] text-[#718096] font-medium tracking-tight truncate">
                {currentRole === "operator"
                  ? "Fleet Partner Console"
                  : currentRole === "admin"
                  ? "Platform Compliance & Verification Portal"
                  : "Group Travel & Cab Marketplace"}
              </p>
            </div>
          </div>

          {/* Desktop Web Navigation (md+) */}
          {onTabChange && currentRole !== "admin" && (
            <nav className="hidden md:flex items-center gap-1 bg-[#F7F8FA] p-1 rounded-full border border-[#E5EAF0]">
              {(currentRole === "operator"
                ? ([
                    { id: "requests", label: "Trip Requests", badge: requestsCount },
                    { id: "partner_hub", label: "Partner Hub", badge: 0 },
                    { id: "bookings", label: "Bookings", badge: 0 },
                    { id: "explore", label: "Routes", badge: 0 },
                  ] as const)
                : ([
                    { id: "explore", label: "Explore", badge: 0 },
                    { id: "plan", label: "Plan Trip", badge: 0 },
                    { id: "offers", label: "Cab Offers", badge: offersCount },
                    { id: "bookings", label: "Bookings", badge: 0 },
                  ] as const)
              ).map((item) => {
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? "bg-[#075E54] text-white shadow-xs"
                        : "text-[#475569] hover:text-[#172B2A] hover:bg-white"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge > 0 && (
                      <span
                        className={`min-w-[18px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
                          active ? "bg-white text-[#075E54]" : "bg-[#DDF7ED] text-[#075E54]"
                        }`}
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right side controls: List Your Fleet, Admin Notification Bell, Settings, Auth / Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Show "List Your Fleet" only to signed-out visitors; signed-in users switch workspaces inside Profile */}
            {!user && currentRole !== "operator" && currentRole !== "admin" && (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-semibold text-[#075E54] hover:bg-[#DDF7ED]/70 border border-[#075E54]/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Car className="w-3.5 h-3.5" />
                <span>List Your Fleet</span>
              </button>
            )}

            {/* Notification Bell next to Profile when signed in */}
            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  aria-label="Notifications"
                  className="relative w-9 h-9 rounded-full flex items-center justify-center text-[#475569] hover:text-[#172B2A] hover:bg-[#F6F7F9] border border-transparent hover:border-[#E5EAF0] transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {effectiveUnreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#075E54] text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                      {effectiveUnreadCount > 9 ? "9+" : effectiveUnreadCount}
                    </span>
                  )}
                </button>

                {/* Notification Popover */}
                {showNotifications && (
                  <div className="absolute right-0 top-10 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-[#E5EAF0] shadow-lg p-3.5 z-50 space-y-2.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between border-b border-[#E5EAF0] pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-[#172B2A]">Notifications</span>
                        {effectiveUnreadCount > 0 && (
                          <span className="text-[10px] font-semibold bg-[#DDF7ED] text-[#075E54] px-1.5 py-0.5 rounded-full">
                            {effectiveUnreadCount} new
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {effectiveUnreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllAsRead}
                            className="text-[11px] font-medium text-[#075E54] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCheck className="w-3 h-3" />
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotifications(false)}
                          className="text-[11px] text-[#718096] hover:text-[#172B2A] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>

                    {notificationsError ? (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                        {notificationsError}
                      </div>
                    ) : notificationsLoading && notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#718096]">
                        Loading notifications...
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="py-6 text-center space-y-1.5">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                          <Bell className="w-4 h-4" />
                        </div>
                        <p className="text-xs font-medium text-[#172B2A]">No new notifications</p>
                        <p className="text-[11px] text-[#718096] max-w-[220px] mx-auto">
                          You will receive live compliance, verification, and platform alerts here.
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y divide-[#E5EAF0]">
                        {notifications.map((item) => {
                          const isUnread = !item.read_at;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (isUnread) markAsRead(item.id);
                              }}
                              className={`w-full text-left py-2.5 px-2 rounded-lg transition-colors cursor-pointer ${
                                isUnread ? "bg-[#F0FAF6] hover:bg-[#DDF7ED]/60" : "hover:bg-[#F7F8FA]"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-semibold text-[#172B2A] leading-tight">
                                  {item.title}
                                </span>
                                <span className="text-[10px] text-[#718096] shrink-0">
                                  {formatRelativeTime(item.created_at)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#4A5568] mt-0.5 leading-snug">
                                {item.message}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Profile Avatar (opens unified Profile, Drafts & Log Out panel) */}
            {user ? (
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-full bg-[#F6F7F9] border border-[#E5EAF0] hover:border-[#075E54]/40 transition-all cursor-pointer"
                title={`${profile?.full_name || user.email} (Open Profile)`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile avatar"
                    className="w-6 h-6 rounded-full object-cover shrink-0 border border-[#E5EAF0]"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#075E54] text-white flex items-center justify-center font-semibold text-[11px] shrink-0">
                    {profile?.full_name?.charAt(0) || user.email?.charAt(0).toUpperCase() || "U"}
                  </span>
                )}
                <span className="text-[11px] font-semibold text-[#172B2A] max-w-[84px] truncate hidden sm:inline">
                  {profile?.full_name?.split(" ")[0] || "Profile"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="h-9 px-4 rounded-full bg-[#075E54] hover:bg-[#064e46] text-white flex items-center justify-center gap-1.5 font-semibold text-xs shadow-xs transition-colors cursor-pointer"
                title="Sign In"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Auth Modal */}
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />

      {/* Settings Modal (contains moved Traveller / Partner / Admin workspace switcher) */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        currentRole={currentRole}
        onRoleChange={onRoleChange}
        onOpenAuth={() => setShowAuthModal(true)}
        onLoadDraft={onLoadDraft}
        onSubmitDraft={onSubmitDraft}
      />
    </>
  );
}
