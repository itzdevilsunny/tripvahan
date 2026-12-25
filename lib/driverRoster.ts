export interface SavedDriver {
  id: string;
  name: string;
  phone: string;
  license_no: string;
  license_expiry: string; // YYYY-MM-DD or ""
  created_at: string;
}

const STORAGE_PREFIX = "tripvahan_driver_roster_v1";

function storageKey(operatorId?: string | null): string {
  return `${STORAGE_PREFIX}:${operatorId || "local"}`;
}

export function loadSavedDrivers(operatorId?: string | null): SavedDriver[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(operatorId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDriver(
  driver: Omit<SavedDriver, "id" | "created_at"> & { id?: string },
  operatorId?: string | null
): SavedDriver[] {
  const existing = loadSavedDrivers(operatorId);
  const now = new Date().toISOString();
  const normalized: SavedDriver = {
    id: driver.id || `drv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: driver.name.trim(),
    phone: driver.phone.trim(),
    license_no: driver.license_no.trim().toUpperCase(),
    license_expiry: driver.license_expiry.trim(),
    created_at: now,
  };
  const next = [normalized, ...existing.filter((d) => d.id !== normalized.id)].slice(0, 50);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey(operatorId), JSON.stringify(next));
    } catch {
      // Non-blocking storage error
    }
  }
  return next;
}

export function deleteDriver(driverId: string, operatorId?: string | null): SavedDriver[] {
  const next = loadSavedDrivers(operatorId).filter((d) => d.id !== driverId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey(operatorId), JSON.stringify(next));
    } catch {
      // Non-blocking
    }
  }
  return next;
}

export type DlExpiryStatus = "valid" | "expiring_soon" | "expired" | "unset";

export function getDlExpiryStatus(expiryDate?: string): {
  status: DlExpiryStatus;
  daysLeft: number | null;
  label: string;
} {
  if (!expiryDate) return { status: "unset", daysLeft: null, label: "No expiry set" };
  const target = new Date(`${expiryDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) {
    return { status: "unset", daysLeft: null, label: "Invalid date" };
  }
  const diffDays = Math.ceil((target.getTime() - Date.now()) / 86400000);
  if (diffDays < 0) {
    return { status: "expired", daysLeft: diffDays, label: `Expired (${Math.abs(diffDays)}d ago)` };
  }
  if (diffDays <= 30) {
    return { status: "expiring_soon", daysLeft: diffDays, label: `Expiring in ${diffDays}d` };
  }
  return { status: "valid", daysLeft: diffDays, label: `Valid (${diffDays}d left)` };
}
