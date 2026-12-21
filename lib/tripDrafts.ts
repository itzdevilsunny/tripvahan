export interface SavedTripDraft {
  id: string;
  title: string;
  origin: string;
  destination: string;
  stops: string[];
  circuit_type: string;
  duration: string;
  distance_km: number;
  start_date: string;
  end_date: string;
  pickup_time: string;
  pickup_address: string;
  adults_count: number;
  children_count: number;
  seniors_count: number;
  luggage_bags: number;
  target_budget: number;
  amenities: string[];
  notes?: string;
  updated_at: string;
}

const STORAGE_KEY = "tripvahan_saved_drafts_v1";
const MAX_DRAFTS = 20;

export function loadSavedDrafts(): SavedTripDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTripDraft(
  draft: Omit<SavedTripDraft, "id" | "updated_at"> & { id?: string }
): SavedTripDraft {
  const existing = loadSavedDrafts();
  const id = draft.id || `draft_${Date.now()}`;
  const record: SavedTripDraft = {
    ...draft,
    id,
    title: draft.title || `${draft.origin} → ${draft.destination}`,
    updated_at: new Date().toISOString(),
  };

  const next = [record, ...existing.filter((d) => d.id !== id)].slice(0, MAX_DRAFTS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("tripvahan:drafts-updated"));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  return record;
}

export function deleteTripDraft(id: string): SavedTripDraft[] {
  const next = loadSavedDrafts().filter((d) => d.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("tripvahan:drafts-updated"));
    } catch {
      // Ignore storage errors gracefully
    }
  }
  return next;
}
