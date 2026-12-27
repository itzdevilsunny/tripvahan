import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

function normCity(s?: string | null): string {
  return String(s || "").trim().toLowerCase().split(",")[0].trim();
}

function datesWithinWindow(a?: string | null, b?: string | null, maxDays = 3): boolean {
  if (!a || !b) return true;
  const t1 = new Date(a).getTime();
  const t2 = new Date(b).getTime();
  if (Number.isNaN(t1) || Number.isNaN(t2)) return true;
  return Math.abs(t1 - t2) <= maxDays * 24 * 60 * 60 * 1000;
}

/**
 * GET /api/empty-leg-matches
 * Matches real active bookings against open/bidding return-corridor trip requests.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Empty-leg matcher unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized: Missing authentication token" }, { status: 401 });
    }

    const {
      data: { user },
      error: authErr,
    } = await serverSupabase.auth.getUser(token);
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized: Invalid or expired session" }, { status: 401 });
    }

    const [{ data: bookings, error: bErr }, { data: openTrips, error: tErr }] = await Promise.all([
      serverSupabase
        .from("bookings")
        .select("id, booking_code, trip_request_id, circuit_title, vehicle_name, vehicle_reg, start_date, return_date, journey_status")
        .in("journey_status", ["Confirmed", "Dispatched", "Ongoing"])
        .limit(50),
      serverSupabase
        .from("trip_requests")
        .select("id, trip_code, origin, destination, start_date, travellers_count, matched_vehicle_class, target_budget, status")
        .in("status", ["open", "bidding"])
        .limit(60),
    ]);

    if (bErr || tErr) {
      return NextResponse.json(
        { error: `Database error: ${bErr?.message || tErr?.message}` },
        { status: 503 }
      );
    }

    const tripMap = new Map<string, any>();
    for (const t of openTrips || []) tripMap.set(t.id, t);

    // Fetch origins/destinations of booked trips
    const bookedTripIds = Array.from(
      new Set((bookings || []).map((b) => b.trip_request_id).filter(Boolean))
    );
    if (bookedTripIds.length > 0) {
      const { data: bookedTrips } = await serverSupabase
        .from("trip_requests")
        .select("id, origin, destination")
        .in("id", bookedTripIds);
      for (const bt of bookedTrips || []) {
        tripMap.set(bt.id, bt);
      }
    }

    const matches: Array<{
      id: string;
      booking_code: string;
      vehicle_name: string;
      vehicle_reg: string;
      return_trip_code: string;
      corridor: string;
      booking_date: string | null;
      return_date: string | null;
      travellers_count: number;
      matched_vehicle_class: string;
      target_budget: number;
    }> = [];

    for (const b of bookings || []) {
      const bt = tripMap.get(b.trip_request_id);
      if (!bt) continue;
      const bOrigin = normCity(bt.origin);
      const bDest = normCity(bt.destination);
      if (!bOrigin || !bDest) continue;

      for (const reqTrip of openTrips || []) {
        if (reqTrip.id === b.trip_request_id) continue;
        const rOrigin = normCity(reqTrip.origin);
        const rDest = normCity(reqTrip.destination);
        const isReverse = rOrigin === bDest && rDest === bOrigin;
        const isPartial = rOrigin === bDest || rDest === bOrigin;
        if (!isReverse && !isPartial) continue;
        if (!datesWithinWindow(b.return_date || b.start_date, reqTrip.start_date, 3)) continue;

        matches.push({
          id: `${b.id}-${reqTrip.id}`,
          booking_code: b.booking_code,
          vehicle_name: b.vehicle_name,
          vehicle_reg: b.vehicle_reg,
          return_trip_code: reqTrip.trip_code,
          corridor: `${reqTrip.origin} → ${reqTrip.destination}`,
          booking_date: b.return_date || b.start_date || null,
          return_date: reqTrip.start_date || null,
          travellers_count: Number(reqTrip.travellers_count || 0),
          matched_vehicle_class: reqTrip.matched_vehicle_class || "Cab",
          target_budget: Number(reqTrip.target_budget || 0),
        });
      }
    }

    return NextResponse.json({
      success: true,
      matches: matches.slice(0, 12),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to compute empty-leg matches" },
      { status: 500 }
    );
  }
}
