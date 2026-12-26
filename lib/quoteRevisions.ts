export type RevisionStatus = "open" | "addressed";

export interface QuoteRevisionRequest {
  id: string;
  quotation_id: string;
  trip_request_id: string;
  trip_code?: string;
  circuit_title?: string;
  traveler_id?: string;
  operator_id?: string;
  operator_name: string;
  vehicle_name?: string;
  requested_changes: string[];
  note: string;
  status: RevisionStatus;
  created_at: string;
  updated_at: string;
  synced?: boolean;
}

export const REVISION_QUICK_TAGS = [
  "Add extra stop",
  "Include tolls & permits",
  "Upgrade vehicle",
  "Adjust pickup time",
  "Lower driver allowance",
  "Clarify extra km rate",
] as const;

export const QUOTE_REVISIONS_EVENT = "tripvahan:revisions-updated";
const STORAGE_KEY = "tripvahan_quote_revisions_v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function emitUpdate(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(QUOTE_REVISIONS_EVENT));
  }
}

export function loadQuoteRevisions(): QuoteRevisionRequest[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QuoteRevisionRequest =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.quotation_id === "string" &&
        typeof item.trip_request_id === "string"
    );
  } catch {
    return [];
  }
}

function saveQuoteRevisions(items: QuoteRevisionRequest[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
  emitUpdate();
}

export function getOpenRevisionForQuote(quotationId: string): QuoteRevisionRequest | undefined {
  return loadQuoteRevisions().find(
    (r) => r.quotation_id === quotationId && r.status === "open"
  );
}

export function getRevisionsForQuote(quotationId: string): QuoteRevisionRequest[] {
  return loadQuoteRevisions()
    .filter((r) => r.quotation_id === quotationId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function createQuoteRevision(input: {
  quotation_id: string;
  trip_request_id: string;
  trip_code?: string;
  circuit_title?: string;
  operator_name: string;
  vehicle_name?: string;
  requested_changes: string[];
  note: string;
}): QuoteRevisionRequest {
  const now = new Date().toISOString();
  const item: QuoteRevisionRequest = {
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    quotation_id: input.quotation_id,
    trip_request_id: input.trip_request_id,
    trip_code: input.trip_code,
    circuit_title: input.circuit_title,
    operator_name: input.operator_name,
    vehicle_name: input.vehicle_name,
    requested_changes: input.requested_changes,
    note: input.note.trim(),
    status: "open",
    created_at: now,
    updated_at: now,
  };
  const existing = loadQuoteRevisions();
  saveQuoteRevisions([item, ...existing]);
  return item;
}

export function updateQuoteRevisionStatus(
  id: string,
  status: RevisionStatus
): QuoteRevisionRequest | null {
  const items = loadQuoteRevisions();
  let updated: QuoteRevisionRequest | null = null;
  const next = items.map((item) => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      status,
      updated_at: new Date().toISOString(),
    };
    return updated;
  });
  if (updated) {
    saveQuoteRevisions(next);
  }
  return updated;
}

export function deleteQuoteRevision(id: string): void {
  const items = loadQuoteRevisions();
  const next = items.filter((item) => item.id !== id);
  if (next.length !== items.length) {
    saveQuoteRevisions(next);
  }
}

export async function createQuoteRevisionApi(
  accessToken: string,
  input: {
    quotation_id: string;
    trip_request_id: string;
    trip_code?: string;
    circuit_title?: string;
    operator_id: string;
    operator_name: string;
    vehicle_name?: string;
    requested_changes: string[];
    note: string;
  }
): Promise<{ ok: true; data: QuoteRevisionRequest } | { ok: false; error: string; status: number }> {
  try {
    const res = await fetch("/api/quotations/revisions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(input),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: body?.error || `Failed to save revision (HTTP ${res.status})`,
      };
    }
    emitUpdate();
    return { ok: true, data: { ...body.data, synced: true } };
  } catch (err: any) {
    return { ok: false, status: 0, error: err?.message || "Network error" };
  }
}
