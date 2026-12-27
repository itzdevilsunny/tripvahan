import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { emitNotification, emitNotifications, EmitNotificationInput } from "@/lib/notificationsServer";
import {
  encryptOtp,
  formatSafeTripSheet,
  generateOtp,
  hashOtp,
  verifyOtpHash,
} from "@/lib/tripSheetCrypto";

const MAX_OTP_ATTEMPTS = 5;

async function authorizeBookingParticipant(req: Request, bookingId: string) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return { ok: false as const, status: 401, error: "Unauthorized: Missing authentication token" };
  }

  const {
    data: { user },
    error: authErr,
  } = await serverSupabase.auth.getUser(token);

  if (authErr || !user) {
    return { ok: false as const, status: 401, error: "Unauthorized: Invalid or expired session" };
  }

  const { data: booking, error: bookingErr } = await serverSupabase
    .from("bookings")
    .select("id, booking_code, traveler_id, quotation_id, journey_status, vehicle_reg, circuit_title")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingErr) {
    return {
      ok: false as const,
      status: 503,
      error: `Database unavailable: ${bookingErr.message}`,
    };
  }

  if (!booking) {
    return { ok: false as const, status: 404, error: "Booking not found" };
  }

  let operatorId: string | null = null;
  if (booking.quotation_id) {
    const { data: quote } = await serverSupabase
      .from("quotations")
      .select("operator_id")
      .eq("id", booking.quotation_id)
      .maybeSingle();
    operatorId = quote?.operator_id || null;
  }

  const { data: profile } = await serverSupabase
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  const isTraveller = booking.traveler_id === user.id;
  const isOperator = Boolean(operatorId && operatorId === user.id);
  const isAdmin = profile?.role === "admin";

  if (!isTraveller && !isOperator && !isAdmin) {
    return {
      ok: false as const,
      status: 403,
      error: "Forbidden: You are not authorized to access this booking's trip sheet",
    };
  }

  return {
    ok: true as const,
    user,
    booking,
    operatorId,
    isTraveller,
    isOperator,
    isAdmin,
  };
}

function handleTableError(error: any) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  return NextResponse.json(
    {
      error: isMissingTable
        ? "Trip sheets table not migrated yet. Apply supabase/migrations/20261221_driver_assignment_trip_sheet.sql."
        : `Database error: ${error?.message || "Unknown error"}`,
      code: error?.code || null,
    },
    { status: 503 }
  );
}

/**
 * GET /api/bookings/[id]/trip-sheet
 * Returns safe trip sheet details. Pending Start/End OTPs are revealed ONLY to the booking's traveller.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Trip sheet unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBookingParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data: row, error } = await serverSupabase
      .from("trip_sheets")
      .select("*")
      .eq("booking_id", id)
      .maybeSingle();

    if (error) return handleTableError(error);

    if (!row) {
      return NextResponse.json({
        success: true,
        data: null,
        trip_status: auth.booking.journey_status === "Cancelled" ? "cancelled" : "unassigned",
      });
    }

    return NextResponse.json({
      success: true,
      data: formatSafeTripSheet(row, auth.isTraveller),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load trip sheet" },
      { status: 500 }
    );
  }
}

async function assignDriverHandler(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Trip sheet unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBookingParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (!auth.isOperator && !auth.isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Only the assigned operator or an admin can assign a driver" },
        { status: 403 }
      );
    }

    if (["Cancelled", "Completed"].includes(auth.booking.journey_status)) {
      return NextResponse.json(
        { error: `Conflict: Cannot assign a driver to a ${auth.booking.journey_status} booking` },
        { status: 409 }
      );
    }

    const body = await req.json();
    const driverName = String(body?.driver_name || "").trim();
    const driverPhone = String(body?.driver_phone || "").trim();
    const driverLicenseNo = String(body?.driver_license_no || "").trim().toUpperCase();

    if (!driverName || !driverPhone || !driverLicenseNo) {
      return NextResponse.json(
        { error: "driver_name, driver_phone, and driver_license_no are all required" },
        { status: 400 }
      );
    }

    const { data: existing, error: fetchErr } = await serverSupabase
      .from("trip_sheets")
      .select("*")
      .eq("booking_id", id)
      .maybeSingle();

    if (fetchErr) return handleTableError(fetchErr);

    if (existing && ["in_progress", "completed"].includes(existing.trip_status)) {
      return NextResponse.json(
        { error: `Conflict: Cannot reassign driver once trip is ${existing.trip_status}` },
        { status: 409 }
      );
    }

    const startOtp = generateOtp(6);
    const now = new Date().toISOString();

    const payload = {
      id: existing?.id || `ts_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      booking_id: id,
      driver_name: driverName,
      driver_phone: driverPhone,
      driver_license_no: driverLicenseNo,
      assigned_at: now,
      assigned_by: auth.user.id,
      trip_status: "assigned",
      start_otp_hash: hashOtp(startOtp),
      start_otp_encrypted: encryptOtp(startOtp),
      start_otp_verified_at: null,
      otp_attempts_start: 0,
      updated_at: now,
    };

    const { data: saved, error: saveErr } = await serverSupabase
      .from("trip_sheets")
      .upsert(payload, { onConflict: "booking_id" })
      .select("*")
      .single();

    if (saveErr) return handleTableError(saveErr);

    await emitNotification({
      recipient_user_id: auth.booking.traveler_id,
      recipient_role: "traveller",
      title: "Driver Assigned — Start OTP Ready",
      message: `${driverName} (${driverPhone}) has been assigned to ${auth.booking.booking_code || auth.booking.circuit_title}. Open your voucher to view your Start OTP.`,
      event_type: "driver_assigned",
      entity_type: "booking",
      entity_id: id,
    });

    return NextResponse.json({
      success: true,
      data: formatSafeTripSheet(saved, false),
      message: "Driver assigned and Start OTP generated for the traveller.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to assign driver" },
      { status: 500 }
    );
  }
}

export const POST = assignDriverHandler;
export const PUT = assignDriverHandler;

/**
 * PATCH /api/bookings/[id]/trip-sheet
 * Operator verifies Start OTP (`action: 'start_trip'`) or End OTP (`action: 'complete_trip'`).
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Trip sheet unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBookingParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (!auth.isOperator && !auth.isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Only the assigned operator or an admin can verify trip OTPs" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = body?.action;
    const otp = String(body?.otp || "").trim();

    if (!["start_trip", "complete_trip"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Use 'start_trip' or 'complete_trip'." },
        { status: 400 }
      );
    }

    if (!/^\d{4,6}$/.test(otp)) {
      return NextResponse.json(
        { error: "Please provide a valid numeric OTP code." },
        { status: 400 }
      );
    }

    const { data: sheet, error: sheetErr } = await serverSupabase
      .from("trip_sheets")
      .select("*")
      .eq("booking_id", id)
      .maybeSingle();

    if (sheetErr) return handleTableError(sheetErr);
    if (!sheet) {
      return NextResponse.json(
        { error: "Trip sheet not found. Assign a driver first." },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();

    if (action === "start_trip") {
      if (sheet.trip_status !== "assigned") {
        return NextResponse.json(
          { error: `Conflict: Trip cannot be started from status '${sheet.trip_status}'.` },
          { status: 409 }
        );
      }

      if (Number(sheet.otp_attempts_start || 0) >= MAX_OTP_ATTEMPTS) {
        return NextResponse.json(
          { error: "Start OTP verification locked after maximum attempts. Reassign driver to issue a fresh OTP." },
          { status: 429 }
        );
      }

      if (!verifyOtpHash(otp, sheet.start_otp_hash)) {
        const nextAttempts = Number(sheet.otp_attempts_start || 0) + 1;
        await serverSupabase
          .from("trip_sheets")
          .update({ otp_attempts_start: nextAttempts, updated_at: now })
          .eq("id", sheet.id);

        return NextResponse.json(
          { error: `Invalid Start OTP. ${Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts)} attempt(s) remaining.` },
          { status: 400 }
        );
      }

      const odoStartRaw = body?.odometer_start_km;
      const odoStart = odoStartRaw !== undefined && odoStartRaw !== "" && odoStartRaw !== null
        ? Number(odoStartRaw)
        : null;
      if (odoStart !== null && (!Number.isFinite(odoStart) || odoStart < 0)) {
        return NextResponse.json({ error: "odometer_start_km must be a non-negative number." }, { status: 400 });
      }

      const odoStartPhotoUrl =
        typeof body?.odometer_start_photo_url === "string" && body.odometer_start_photo_url.trim()
          ? body.odometer_start_photo_url.trim().slice(0, 600)
          : sheet.odometer_start_photo_url || null;

      const endOtp = generateOtp(6);
      const { data: updated, error: updErr } = await serverSupabase
        .from("trip_sheets")
        .update({
          trip_status: "in_progress",
          start_otp_verified_at: now,
          start_otp_encrypted: null,
          end_otp_hash: hashOtp(endOtp),
          end_otp_encrypted: encryptOtp(endOtp),
          otp_attempts_end: 0,
          odometer_start_km: odoStart,
          odometer_start_photo_url: odoStartPhotoUrl,
          updated_at: now,
        })
        .eq("id", sheet.id)
        .select("*")
        .single();

      if (updErr) return handleTableError(updErr);

      await serverSupabase
        .from("bookings")
        .update({ journey_status: "Ongoing" })
        .eq("id", id);

      await emitNotification({
        recipient_user_id: auth.booking.traveler_id,
        recipient_role: "traveller",
        title: "Trip Started — End OTP Ready",
        message: `Your trip ${auth.booking.booking_code || auth.booking.circuit_title} has started. Open your voucher to view your End OTP when the trip concludes.`,
        event_type: "trip_started",
        entity_type: "booking",
        entity_id: id,
      });

      return NextResponse.json({
        success: true,
        data: formatSafeTripSheet(updated, false),
        message: "Start OTP verified. Trip is now in progress.",
      });
    }

    // action === "complete_trip"
    if (sheet.trip_status !== "in_progress") {
      return NextResponse.json(
        { error: `Conflict: Trip cannot be completed from status '${sheet.trip_status}'.` },
        { status: 409 }
      );
    }

    if (Number(sheet.otp_attempts_end || 0) >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        { error: "End OTP verification locked after maximum attempts. Contact platform support." },
        { status: 429 }
      );
    }

    const odoEndRaw = body?.odometer_end_km;
    const odoEnd = odoEndRaw !== undefined && odoEndRaw !== "" && odoEndRaw !== null
      ? Number(odoEndRaw)
      : null;
    if (odoEnd !== null && (!Number.isFinite(odoEnd) || odoEnd < 0)) {
      return NextResponse.json({ error: "odometer_end_km must be a non-negative number." }, { status: 400 });
    }
    if (
      odoEnd !== null &&
      sheet.odometer_start_km !== null &&
      sheet.odometer_start_km !== undefined &&
      odoEnd < Number(sheet.odometer_start_km)
    ) {
      return NextResponse.json(
        { error: "odometer_end_km cannot be less than odometer_start_km." },
        { status: 400 }
      );
    }

    if (!verifyOtpHash(otp, sheet.end_otp_hash)) {
      const nextAttempts = Number(sheet.otp_attempts_end || 0) + 1;
      await serverSupabase
        .from("trip_sheets")
        .update({ otp_attempts_end: nextAttempts, updated_at: now })
        .eq("id", sheet.id);

      return NextResponse.json(
        { error: `Invalid End OTP. ${Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts)} attempt(s) remaining.` },
        { status: 400 }
      );
    }

    const notes = typeof body?.trip_notes === "string" ? body.trip_notes.trim().slice(0, 500) : null;
    const odoEndPhotoUrl =
      typeof body?.odometer_end_photo_url === "string" && body.odometer_end_photo_url.trim()
        ? body.odometer_end_photo_url.trim().slice(0, 600)
        : sheet.odometer_end_photo_url || null;

    const { data: completed, error: compErr } = await serverSupabase
      .from("trip_sheets")
      .update({
        trip_status: "completed",
        end_otp_verified_at: now,
        end_otp_encrypted: null,
        odometer_end_km: odoEnd,
        odometer_end_photo_url: odoEndPhotoUrl,
        trip_notes: notes,
        updated_at: now,
      })
      .eq("id", sheet.id)
      .select("*")
      .single();

    if (compErr) return handleTableError(compErr);

    await serverSupabase
      .from("bookings")
      .update({ journey_status: "Completed" })
      .eq("id", id);

    const recipients: EmitNotificationInput[] = [
      {
        recipient_user_id: auth.booking.traveler_id,
        recipient_role: "traveller",
        title: "Trip Completed",
        message: `Your trip ${auth.booking.booking_code || auth.booking.circuit_title} has been completed and verified.`,
        event_type: "trip_completed",
        entity_type: "booking",
        entity_id: id,
      },
    ];
    if (auth.operatorId) {
      recipients.push({
        recipient_user_id: auth.operatorId,
        recipient_role: "operator",
        title: "Trip Sheet Completed",
        message: `End OTP verified for ${auth.booking.booking_code || auth.booking.circuit_title}.`,
        event_type: "trip_completed",
        entity_type: "booking",
        entity_id: id,
      });
    }
    await emitNotifications(recipients);

    return NextResponse.json({
      success: true,
      data: formatSafeTripSheet(completed, false),
      message: "End OTP verified. Trip sheet completed.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to verify trip OTP" },
      { status: 500 }
    );
  }
}
