import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { emitNotification } from "@/lib/notificationsServer";

function handleTableError(error: any) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  return NextResponse.json(
    {
      error: isMissingTable
        ? "Reviews table not migrated yet. Apply supabase/migrations/20261223_verified_post_trip_reviews.sql."
        : `Database error: ${error?.message || "Unknown error"}`,
      code: error?.code || null,
    },
    { status: 503 }
  );
}

async function authenticateCaller(req: Request) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return { ok: false as const, status: 401, error: "Unauthorized: Missing authentication token" };
  }
  const {
    data: { user },
    error,
  } = await serverSupabase.auth.getUser(token);
  if (error || !user) {
    return { ok: false as const, status: 401, error: "Unauthorized: Invalid or expired session" };
  }
  return { ok: true as const, user };
}

/**
 * GET /api/bookings/[id]/review
 * Returns the verified review for a booking (if submitted). Auth required.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Reviews unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticateCaller(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await context.params;
    const { data: review, error } = await serverSupabase
      .from("trip_reviews")
      .select("*")
      .eq("booking_id", id)
      .maybeSingle();

    if (error) return handleTableError(error);

    return NextResponse.json({ success: true, data: review || null });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch review" }, { status: 500 });
  }
}

/**
 * POST /api/bookings/[id]/review
 * Traveller submits a verified post-trip review strictly after booking is Completed.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Reviews unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticateCaller(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await context.params;
    const { data: booking, error: bookingErr } = await serverSupabase
      .from("bookings")
      .select("id, booking_code, traveler_id, quotation_id, journey_status, circuit_title")
      .eq("id", id)
      .maybeSingle();

    if (bookingErr) return handleTableError(bookingErr);
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (booking.traveler_id !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: Only the booking traveller can submit a verified review." },
        { status: 403 }
      );
    }

    if (booking.journey_status !== "Completed") {
      return NextResponse.json(
        {
          error: `Reviews unlock only after trip completion (current status: ${booking.journey_status}).`,
        },
        { status: 409 }
      );
    }

    // Check trip sheet completion if one exists for this booking
    try {
      const { data: sheet } = await serverSupabase
        .from("trip_sheets")
        .select("trip_status")
        .eq("booking_id", id)
        .maybeSingle();
      if (sheet && sheet.trip_status !== "completed") {
        return NextResponse.json(
          {
            error: `Digital trip sheet must be completed before reviewing (current status: ${sheet.trip_status}).`,
          },
          { status: 409 }
        );
      }
    } catch {
      // If trip_sheets isn't migrated yet, booking.journey_status === 'Completed' governs
    }

    const body = await req.json();
    const rating = Number(body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Rating must be an integer between 1 and 5." },
        { status: 400 }
      );
    }

    const punctuality =
      body?.punctuality_rating !== undefined && body?.punctuality_rating !== null && body?.punctuality_rating !== ""
        ? Number(body.punctuality_rating)
        : null;
    if (punctuality !== null && (!Number.isInteger(punctuality) || punctuality < 1 || punctuality > 5)) {
      return NextResponse.json(
        { error: "punctuality_rating must be an integer between 1 and 5." },
        { status: 400 }
      );
    }

    const condition =
      body?.vehicle_condition_rating !== undefined && body?.vehicle_condition_rating !== null && body?.vehicle_condition_rating !== ""
        ? Number(body.vehicle_condition_rating)
        : null;
    if (condition !== null && (!Number.isInteger(condition) || condition < 1 || condition > 5)) {
      return NextResponse.json(
        { error: "vehicle_condition_rating must be an integer between 1 and 5." },
        { status: 400 }
      );
    }

    const comment =
      typeof body?.comment === "string" && body.comment.trim()
        ? body.comment.trim().slice(0, 1000)
        : null;

    // Resolve operator_id and vehicle_id from authoritative quotation record
    let operatorId: string | null = null;
    let vehicleId: string | null = null;
    if (booking.quotation_id) {
      const { data: quote } = await serverSupabase
        .from("quotations")
        .select("operator_id, vehicle_id")
        .eq("id", booking.quotation_id)
        .maybeSingle();
      operatorId = quote?.operator_id || null;
      vehicleId = quote?.vehicle_id || null;
    }

    if (!operatorId) {
      return NextResponse.json(
        { error: "Unable to resolve operator for this booking." },
        { status: 422 }
      );
    }

    const now = new Date().toISOString();
    const row = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      booking_id: id,
      traveller_id: auth.user.id,
      operator_id: operatorId,
      vehicle_id: vehicleId,
      rating,
      punctuality_rating: punctuality,
      vehicle_condition_rating: condition,
      comment,
      created_at: now,
      updated_at: now,
    };

    const { data: inserted, error: insErr } = await serverSupabase
      .from("trip_reviews")
      .insert([row])
      .select("*")
      .single();

    if (insErr) {
      if (insErr.code === "23505") {
        return NextResponse.json(
          { error: "Conflict: A verified review has already been submitted for this booking." },
          { status: 409 }
        );
      }
      if (insErr.code === "42501") {
        return NextResponse.json({ error: insErr.message }, { status: 403 });
      }
      if (insErr.code === "22023") {
        return NextResponse.json({ error: insErr.message }, { status: 409 });
      }
      return handleTableError(insErr);
    }

    // Recompute authoritative operator rating from verified reviews
    try {
      const { data: opReviews } = await serverSupabase
        .from("trip_reviews")
        .select("rating")
        .eq("operator_id", operatorId);
      if (opReviews && opReviews.length > 0) {
        const avg =
          Math.round(
            (opReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / opReviews.length) * 100
          ) / 100;
        await serverSupabase
          .from("profiles")
          .update({ rating: avg, reviews_count: opReviews.length })
          .eq("id", operatorId);
      }
    } catch {
      // Non-blocking aggregate update
    }

    await emitNotification({
      recipient_user_id: operatorId,
      recipient_role: "operator",
      title: `New ${rating}★ Verified Review`,
      message: `A traveller left a ${rating}/5 verified review for booking ${booking.booking_code || booking.circuit_title}.`,
      event_type: "review_submitted",
      entity_type: "booking",
      entity_id: id,
    });

    return NextResponse.json(
      { success: true, data: inserted, message: "Verified review submitted. Thank you!" },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to submit review" }, { status: 500 });
  }
}
