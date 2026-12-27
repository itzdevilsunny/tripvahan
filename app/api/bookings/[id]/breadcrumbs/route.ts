import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

async function authorizeBooking(req: Request, bookingId: string) {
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
    .select("id, traveler_id, quotation_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingErr) {
    return { ok: false as const, status: 503, error: `Database unavailable: ${bookingErr.message}` };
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
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  const isTraveller = booking.traveler_id === user.id;
  const isOperator = Boolean(operatorId && operatorId === user.id);
  const isAdmin = profile?.role === "admin";

  if (!isTraveller && !isOperator && !isAdmin) {
    return {
      ok: false as const,
      status: 403,
      error: "Forbidden: You are not authorized to access this booking's live location",
    };
  }

  return { ok: true as const, user, isOperator, isAdmin, isTraveller };
}

function handleTableError(error: any) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  return NextResponse.json(
    {
      error: isMissingTable
        ? "GPS breadcrumbs table not migrated yet. Apply supabase/migrations/20270101_batch2_live_gps_breadcrumbs.sql."
        : `Database error: ${error?.message || "Unknown error"}`,
      code: error?.code || null,
    },
    { status: 503 }
  );
}

/** GET /api/bookings/[id]/breadcrumbs */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Live GPS unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBooking(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data, error } = await serverSupabase
      .from("booking_location_breadcrumbs")
      .select("id, booking_id, lat, lng, heading, speed_kmh, recorded_at")
      .eq("booking_id", id)
      .order("recorded_at", { ascending: false })
      .limit(25);

    if (error) return handleTableError(error);

    const trail = data || [];
    return NextResponse.json({
      success: true,
      latest: trail[0] || null,
      data: trail,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load GPS breadcrumbs" },
      { status: 500 }
    );
  }
}

/** POST /api/bookings/[id]/breadcrumbs */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Live GPS unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBooking(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (!auth.isOperator && !auth.isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Only the assigned fleet partner or an admin can publish live GPS pings" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const headingRaw = body?.heading;
    const speedRaw = body?.speed_kmh;

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return NextResponse.json({ error: "lat must be between -90 and 90" }, { status: 400 });
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      return NextResponse.json({ error: "lng must be between -180 and 180" }, { status: 400 });
    }

    const heading =
      headingRaw !== null && headingRaw !== undefined && headingRaw !== "" && Number.isFinite(Number(headingRaw))
        ? Math.min(360, Math.max(0, Number(headingRaw)))
        : null;
    const speedKmh =
      speedRaw !== null && speedRaw !== undefined && speedRaw !== "" && Number.isFinite(Number(speedRaw))
        ? Math.max(0, Number(speedRaw))
        : null;

    const { data, error } = await serverSupabase
      .from("booking_location_breadcrumbs")
      .insert({
        booking_id: id,
        recorded_by: auth.user.id,
        lat,
        lng,
        heading,
        speed_kmh: speedKmh,
      })
      .select("id, booking_id, lat, lng, heading, speed_kmh, recorded_at")
      .single();

    if (error) return handleTableError(error);

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to record GPS breadcrumb" },
      { status: 500 }
    );
  }
}
