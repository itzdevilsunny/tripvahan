import crypto from "crypto";
import { TripSheet } from "@/lib/types";

function getEncryptionKey(): Buffer {
  const secret =
    process.env.TRIP_SHEET_OTP_SECRET?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";

  if (!secret) {
    throw new Error("Server OTP encryption secret is not configured (set SUPABASE_SECRET_KEY or TRIP_SHEET_OTP_SECRET).");
  }

  return crypto.scryptSync(secret, "tripvahan-trip-sheet-otp-v1", 32);
}

/** Generate a cryptographically random numeric OTP string (default 6 digits). */
export function generateOtp(digits = 6): string {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits);
  return String(crypto.randomInt(min, max));
}

/** Hash an OTP with a per-code random salt using scrypt. */
export function hashOtp(otp: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(otp, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

/** Timing-safe OTP hash verification. */
export function verifyOtpHash(otp: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(otp, salt, 32);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/** Encrypt OTP with AES-256-GCM so only server routes can reveal it to the traveller. */
export function encryptOtp(otp: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(otp, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/** Decrypt AES-256-GCM OTP payload. Returns null if invalid or tampered. */
export function decryptOtp(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split(":");
  if (parts.length !== 3) return null;
  try {
    const key = getEncryptionKey();
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * Strip all secret OTP hashes/ciphertexts before sending a trip sheet to any client.
 * Only reveal plaintext pending OTPs when `includeTravellerOtps` is true.
 */
export function formatSafeTripSheet(row: any, includeTravellerOtps: boolean): TripSheet {
  const odoStart = row.odometer_start_km !== null && row.odometer_start_km !== undefined
    ? Number(row.odometer_start_km)
    : null;
  const odoEnd = row.odometer_end_km !== null && row.odometer_end_km !== undefined
    ? Number(row.odometer_end_km)
    : null;

  const totalDistance =
    odoStart !== null && odoEnd !== null && odoEnd >= odoStart
      ? Math.round((odoEnd - odoStart) * 10) / 10
      : null;

  const sheet: TripSheet = {
    id: row.id,
    booking_id: row.booking_id,
    driver_name: row.driver_name || null,
    driver_phone: row.driver_phone || null,
    driver_license_no: row.driver_license_no || null,
    assigned_at: row.assigned_at || null,
    assigned_by: row.assigned_by || null,
    trip_status: row.trip_status || "unassigned",
    start_otp_verified_at: row.start_otp_verified_at || null,
    end_otp_verified_at: row.end_otp_verified_at || null,
    otp_attempts_start: Number(row.otp_attempts_start || 0),
    otp_attempts_end: Number(row.otp_attempts_end || 0),
    odometer_start_km: odoStart,
    odometer_end_km: odoEnd,
    odometer_start_photo_url: row.odometer_start_photo_url || null,
    odometer_end_photo_url: row.odometer_end_photo_url || null,
    total_distance_km: totalDistance,
    trip_notes: row.trip_notes || null,
    updated_at: row.updated_at || new Date().toISOString(),
  };

  if (includeTravellerOtps) {
    if (row.trip_status === "assigned" && !row.start_otp_verified_at) {
      sheet.start_otp = decryptOtp(row.start_otp_encrypted);
    }
    if (row.trip_status === "in_progress" && !row.end_otp_verified_at) {
      sheet.end_otp = decryptOtp(row.end_otp_encrypted);
    }
  }

  return sheet;
}
