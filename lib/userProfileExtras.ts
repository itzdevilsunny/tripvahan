export interface UserProfileExtras {
  avatarDataUrl?: string;
  phone?: string;
  savedAddress?: string;
  latitude?: number | null;
  longitude?: number | null;
  updatedAt?: string;
}

export const PROFILE_EXTRAS_EVENT = "tripvahan:profile-extras-updated";
const STORAGE_PREFIX = "tripvahan_profile_extras_v1_";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function getKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function emitUpdate(userId: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PROFILE_EXTRAS_EVENT, { detail: { userId } }));
  }
}

export function loadUserProfileExtras(userId?: string | null): UserProfileExtras {
  if (!isBrowser() || !userId) return {};
  try {
    const raw = window.localStorage.getItem(getKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveUserProfileExtras(
  userId: string,
  patch: Partial<UserProfileExtras>
): UserProfileExtras {
  if (!isBrowser() || !userId) return {};
  const existing = loadUserProfileExtras(userId);
  const next: UserProfileExtras = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(getKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
  emitUpdate(userId);
  return next;
}

export function buildGoogleMapsLink(extras: {
  savedAddress?: string;
  latitude?: number | null;
  longitude?: number | null;
}): string | null {
  if (
    typeof extras.latitude === "number" &&
    Number.isFinite(extras.latitude) &&
    typeof extras.longitude === "number" &&
    Number.isFinite(extras.longitude)
  ) {
    return `https://www.google.com/maps?q=${extras.latitude},${extras.longitude}`;
  }
  const addr = String(extras.savedAddress || "").trim();
  if (addr) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
  }
  return null;
}
