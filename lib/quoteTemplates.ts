export interface QuoteTemplate {
  id: string;
  name: string;
  validity_hours: number;
  include_tolls: boolean;
  operator_note: string;
  inclusions: string[];
  exclusions: string[];
  built_in?: boolean;
  updated_at: string;
}

const STORAGE_KEY = "tripvahan_quote_templates_v1";
const MAX_TEMPLATES = 15;

export const BUILT_IN_QUOTE_TEMPLATES: QuoteTemplate[] = [
  {
    id: "builtin_all_inclusive",
    name: "Standard All-Inclusive",
    validity_hours: 48,
    include_tolls: true,
    operator_note:
      "Commercial yellow-plate AC vehicle with sanitized interior, charging ports, valid interstate permits, and experienced highway chauffeur. Fuel, driver bata, and tolls included.",
    inclusions: [
      "Fuel for complete route itinerary",
      "Chauffeur uniform, night stay bata & meals",
      "All interstate entry permits",
      "Dual AC operation across highways & cities",
    ],
    exclusions: [
      "Monument entry tickets / Guide fee",
      "Hotel overnight parking charges (if levied)",
    ],
    built_in: true,
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin_actual_tolls",
    name: "Base + Actual Tolls",
    validity_hours: 24,
    include_tolls: false,
    operator_note:
      "Fixed vehicle, fuel, and driver allowance quotation. FASTag highway tolls, state border taxes, and parking are billed transparently at actuals with receipts.",
    inclusions: [
      "Fuel for booked km slab",
      "Experienced commercial chauffeur & bata",
      "AC throughout the journey",
    ],
    exclusions: [
      "FASTag tolls & state border permits (at actuals)",
      "Parking & monument entry fees",
    ],
    built_in: true,
    updated_at: "2026-01-01T00:00:00.000Z",
  },
];

export function loadQuoteTemplates(): QuoteTemplate[] {
  if (typeof window === "undefined") return BUILT_IN_QUOTE_TEMPLATES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return BUILT_IN_QUOTE_TEMPLATES;
    const parsed = JSON.parse(raw);
    const custom = Array.isArray(parsed) ? parsed : [];
    return [...BUILT_IN_QUOTE_TEMPLATES, ...custom];
  } catch {
    return BUILT_IN_QUOTE_TEMPLATES;
  }
}

export function saveQuoteTemplate(
  input: Omit<QuoteTemplate, "id" | "updated_at" | "built_in"> & { id?: string }
): QuoteTemplate[] {
  if (typeof window === "undefined") return BUILT_IN_QUOTE_TEMPLATES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const existing: QuoteTemplate[] = raw ? JSON.parse(raw) : [];
    const safeExisting = Array.isArray(existing) ? existing : [];
    const id = input.id || `qt_${Date.now()}`;
    const record: QuoteTemplate = {
      ...input,
      id,
      name: input.name.trim() || "Custom Template",
      built_in: false,
      updated_at: new Date().toISOString(),
    };
    const next = [record, ...safeExisting.filter((t) => t.id !== id)].slice(0, MAX_TEMPLATES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return [...BUILT_IN_QUOTE_TEMPLATES, ...next];
  } catch {
    return loadQuoteTemplates();
  }
}

export function deleteQuoteTemplate(id: string): QuoteTemplate[] {
  if (typeof window === "undefined") return BUILT_IN_QUOTE_TEMPLATES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const existing: QuoteTemplate[] = raw ? JSON.parse(raw) : [];
    const next = (Array.isArray(existing) ? existing : []).filter((t) => t.id !== id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return [...BUILT_IN_QUOTE_TEMPLATES, ...next];
  } catch {
    return loadQuoteTemplates();
  }
}
