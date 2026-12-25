import { supabase } from "@/lib/supabase";

export interface SavedDriver {
  id: string;
  operator_id?: string;
  name: string;
  phone: string;
  license_no: string;
  license_expiry: string; // YYYY-MM-DD or ""
  created_at: string;
  updated_at?: string;
}

const STORAGE_PREFIX = "tripvahan_driver_roster_v1";

function storageKey(operatorId?: string | null): string {
  return `${STORAGE_PREFIX}:${operatorId || "local"}`;
}

function mapApiDriver(row: any): SavedDriver {
  return {
    id: String(row.id),
    operator_id: row.operator_id,
    name: String(row.full_name ?? row.name ?? ""),
    phone: String(row.phone ?? ""),
    license_no: String(row.dl_number ?? row.license_no ?? ""),
    license_expiry: row.dl_expiry ? String(row.dl_expiry) : "",
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return headers;
}

/**
 * Legacy localStorage helpers (ONLY used to detect & import pre-migration drivers).
 */
export function loadLegacyLocalDrivers(operatorId?: string | null): SavedDriver[] {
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

export function clearLegacyLocalDrivers(operatorId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey(operatorId));
  } catch {
    // Non-blocking
  }
}

/**
 * Live Supabase-backed driver roster API calls.
 */
export async function fetchPartnerDrivers(): Promise<{
  drivers: SavedDriver[];
  error: string | null;
  migrationRequired?: boolean;
}> {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) {
    return { drivers: [], error: null };
  }
  const res = await fetch("/api/partner/drivers", { headers, cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      drivers: [],
      error: json?.error || `Failed to load drivers (HTTP ${res.status})`,
      migrationRequired: Boolean(json?.migration_required),
    };
  }
  return {
    drivers: Array.isArray(json?.data) ? json.data.map(mapApiDriver) : [],
    error: null,
  };
}

export async function createPartnerDriver(input: {
  name: string;
  phone: string;
  license_no: string;
  license_expiry?: string;
}): Promise<SavedDriver> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/partner/drivers", {
    method: "POST",
    headers,
    body: JSON.stringify({
      full_name: input.name,
      phone: input.phone,
      dl_number: input.license_no,
      dl_expiry: input.license_expiry || null,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data) {
    throw new Error(json?.error || `Failed to save driver (HTTP ${res.status})`);
  }
  return mapApiDriver(json.data);
}

export async function updatePartnerDriver(input: {
  id: string;
  name: string;
  phone: string;
  license_no: string;
  license_expiry?: string;
}): Promise<SavedDriver> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/partner/drivers", {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      id: input.id,
      full_name: input.name,
      phone: input.phone,
      dl_number: input.license_no,
      dl_expiry: input.license_expiry || null,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data) {
    throw new Error(json?.error || `Failed to update driver (HTTP ${res.status})`);
  }
  return mapApiDriver(json.data);
}

export async function deletePartnerDriver(driverId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/partner/drivers?id=${encodeURIComponent(driverId)}`, {
    method: "DELETE",
    headers,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || `Failed to delete driver (HTTP ${res.status})`);
  }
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
