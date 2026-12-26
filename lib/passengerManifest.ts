export interface PassengerEntry {
  id: string;
  full_name: string;
  age?: string;
  emergency_phone?: string;
}

const STORAGE_PREFIX = "tripvahan_manifest_v1_";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadPassengerManifest(bookingId: string): PassengerEntry[] {
  if (!isBrowser() || !bookingId) return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${bookingId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PassengerEntry =>
        Boolean(item) && typeof item.id === "string" && typeof item.full_name === "string"
    );
  } catch {
    return [];
  }
}

export function savePassengerManifest(bookingId: string, entries: PassengerEntry[]): void {
  if (!isBrowser() || !bookingId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${bookingId}`, JSON.stringify(entries));
  } catch {
    // ignore quota errors gracefully
  }
}
