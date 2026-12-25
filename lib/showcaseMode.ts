import { Quotation, TripRequest } from "@/lib/types";

const MODE_KEY = "tripvahan_showcase_mode_v1";
const QUOTES_KEY = "tripvahan_showcase_quotes_v1";
const TRIPS_KEY = "tripvahan_showcase_trips_v1";
export const SHOWCASE_EVENT = "tripvahan:showcase-updated";
const MAX_QUOTES = 30;
const MAX_TRIPS = 20;

export function isShowcaseEnvEnabled(): boolean {
  return process.env.NEXT_PUBLIC_SHOWCASE_MODE === "true";
}

export function isShowcaseModeEnabled(): boolean {
  if (typeof window === "undefined") return isShowcaseEnvEnabled();
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // Ignore storage read issues
  }
  return isShowcaseEnvEnabled();
}

export function setShowcaseModeEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MODE_KEY, enabled ? "true" : "false");
    window.dispatchEvent(new CustomEvent(SHOWCASE_EVENT, { detail: { enabled } }));
  } catch {
    // Non-blocking
  }
}

export function loadShowcaseQuotes(tripRequestId?: string): Quotation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const quotes = parsed as Quotation[];
    return tripRequestId
      ? quotes.filter((q) => q.trip_request_id === tripRequestId)
      : quotes;
  } catch {
    return [];
  }
}

export function saveShowcaseQuote(quote: Quotation): Quotation[] {
  const existing = loadShowcaseQuotes();
  const next = [quote, ...existing.filter((q) => q.id !== quote.id)].slice(0, MAX_QUOTES);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(QUOTES_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(SHOWCASE_EVENT, { detail: { quote } }));
    } catch {
      // Non-blocking
    }
  }
  return next;
}

export function clearShowcaseQuotes(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(QUOTES_KEY);
    window.dispatchEvent(new CustomEvent(SHOWCASE_EVENT, { detail: { cleared: true } }));
  } catch {
    // Non-blocking
  }
}

export function loadShowcaseTrips(): TripRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TripRequest[]) : [];
  } catch {
    return [];
  }
}

export function saveShowcaseTrip(trip: TripRequest): TripRequest[] {
  const existing = loadShowcaseTrips();
  const next = [trip, ...existing.filter((t) => t.id !== trip.id)].slice(0, MAX_TRIPS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(TRIPS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(SHOWCASE_EVENT, { detail: { trip } }));
    } catch {
      // Non-blocking
    }
  }
  return next;
}

export function clearShowcaseTrips(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TRIPS_KEY);
    window.dispatchEvent(new CustomEvent(SHOWCASE_EVENT, { detail: { clearedTrips: true } }));
  } catch {
    // Non-blocking
  }
}

export function isShowcaseTrip(trip: TripRequest): boolean {
  return String(trip.id || "").startsWith("showcase-trip-");
}

export function isShowcaseQuote(quote: Quotation): boolean {
  return (
    String(quote.id || "").startsWith("showcase-quote-") ||
    quote.badge === "Demo Showcase"
  );
}
