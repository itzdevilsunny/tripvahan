export interface GstBillingProfile {
  companyName: string;
  gstin: string;
  billingAddress: string;
}

const STORAGE_KEY = "tripvahan_gst_billing_v1";
export const GST_PROFILE_EVENT = "tripvahan:gst-updated";

export function loadGstBillingProfile(): GstBillingProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GstBillingProfile>;
    if (!parsed.companyName && !parsed.gstin) return null;
    return {
      companyName: String(parsed.companyName || "").trim(),
      gstin: String(parsed.gstin || "").trim().toUpperCase(),
      billingAddress: String(parsed.billingAddress || "").trim(),
    };
  } catch {
    return null;
  }
}

export function saveGstBillingProfile(profile: GstBillingProfile): GstBillingProfile {
  const normalized: GstBillingProfile = {
    companyName: profile.companyName.trim(),
    gstin: profile.gstin.trim().toUpperCase(),
    billingAddress: profile.billingAddress.trim(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(GST_PROFILE_EVENT, { detail: normalized }));
    } catch {
      // Non-blocking
    }
  }
  return normalized;
}

export function clearGstBillingProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(GST_PROFILE_EVENT, { detail: null }));
  } catch {
    // Non-blocking
  }
}

export function isValidGstin(gstin: string): boolean {
  const clean = gstin.trim().toUpperCase();
  if (!clean) return true; // optional
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(clean);
}
