export const QUOTE_SHORTLIST_EVENT = "tripvahan:shortlist-updated";
const STORAGE_KEY = "tripvahan_quote_shortlist_v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function emitUpdate(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(QUOTE_SHORTLIST_EVENT));
  }
}

export function loadShortlistedQuoteIds(): string[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string" && id.length > 0);
  } catch {
    return [];
  }
}

export function toggleShortlistedQuoteId(quoteId: string): string[] {
  if (!isBrowser() || !quoteId) return [];
  const current = loadShortlistedQuoteIds();
  const next = current.includes(quoteId)
    ? current.filter((id) => id !== quoteId)
    : [quoteId, ...current];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
  emitUpdate();
  return next;
}
