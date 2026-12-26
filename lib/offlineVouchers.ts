import { Booking } from "./types";

export interface OfflineVoucherRecord {
  booking_id: string;
  booking_code: string;
  circuit_title: string;
  pickup_date: string;
  duration: string;
  vehicle_name: string;
  vehicle_reg: string;
  operator_name: string;
  driver_name?: string;
  driver_phone?: string;
  total_amount: number;
  balance_due_inr?: number;
  journey_status: string;
  saved_at: string;
}

export const OFFLINE_VOUCHERS_EVENT = "tripvahan:offline-vouchers-updated";
const STORAGE_KEY = "tripvahan_offline_vouchers_v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function emitUpdate(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_VOUCHERS_EVENT));
  }
}

export function loadOfflineVouchers(): OfflineVoucherRecord[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineVoucherRecord =>
        Boolean(item) && typeof item.booking_id === "string" && typeof item.booking_code === "string"
    );
  } catch {
    return [];
  }
}

export function isVoucherSavedOffline(bookingId: string): boolean {
  return loadOfflineVouchers().some((v) => v.booking_id === bookingId);
}

/**
 * Stores a non-sensitive offline snapshot for zero-signal travel (e.g. Manali, Leh, Kedarnath).
 * Never stores Start/End OTPs, auth tokens, or payment secrets.
 */
export function saveVoucherOffline(input: {
  booking: Booking;
  formattedDate: string;
  driverName?: string;
  driverPhone?: string;
  balanceDueInr?: number;
}): OfflineVoucherRecord[] {
  if (!isBrowser()) return [];
  const record: OfflineVoucherRecord = {
    booking_id: input.booking.id,
    booking_code: input.booking.booking_code,
    circuit_title: input.booking.circuit_title,
    pickup_date: input.formattedDate,
    duration: input.booking.duration,
    vehicle_name: input.booking.vehicle_name,
    vehicle_reg: input.booking.vehicle_reg,
    operator_name: input.booking.operator_name,
    driver_name: input.driverName,
    driver_phone: input.driverPhone,
    total_amount: input.booking.total_amount,
    balance_due_inr: input.balanceDueInr,
    journey_status: input.booking.journey_status,
    saved_at: new Date().toISOString(),
  };
  const next = [
    record,
    ...loadOfflineVouchers().filter((v) => v.booking_id !== input.booking.id),
  ];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors gracefully
  }
  emitUpdate();
  return next;
}

export function removeOfflineVoucher(bookingId: string): OfflineVoucherRecord[] {
  if (!isBrowser()) return [];
  const next = loadOfflineVouchers().filter((v) => v.booking_id !== bookingId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors gracefully
  }
  emitUpdate();
  return next;
}
