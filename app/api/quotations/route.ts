import { NextResponse } from "next/server";
import { serverSupabase as supabase } from "@/lib/supabaseServer";
import { emitNotification } from "@/lib/notificationsServer";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tripRequestId = searchParams.get("trip_request_id");
    const operatorId = searchParams.get("operator_id");

    let query = supabase.from("quotations").select("*").order("total_quote", { ascending: true });

    if (tripRequestId) {
      query = query.eq("trip_request_id", tripRequestId);
    }
    if (operatorId) {
      query = query.eq("operator_id", operatorId);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ data: [], warning: error.message }, { status: 200 });
    }

    return NextResponse.json({ data: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: Valid authentication token required to submit quotations" },
        { status: 401 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid or expired authentication session" },
        { status: 401 }
      );
    }

    // Verify caller role and operator profile
    const { data: operatorProfile, error: profErr } = await supabase
      .from("profiles")
      .select("id, role, operator_name, verified, rating, reviews_count")
      .eq("id", user.id)
      .maybeSingle();

    if (profErr || !operatorProfile || operatorProfile.role !== "operator") {
      return NextResponse.json(
        { error: "Forbidden: Verified operator profile required to submit quotations" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      trip_request_id,
      trip_code,
      operator_id,
      operator_name,
      operator_rating,
      reviews_count,
      vehicle_id,
      vehicle_name,
      vehicle_category,
      vehicle_reg,
      vehicle_image,
      model_year = 2023,
      badge,
      base_vehicle_fuel_rate,
      driver_night_allowance,
      tolls_state_permit_taxes,
      travellers_count = 1,
      inclusions = [],
      exclusions = [],
      validity_hours = 48,
      operator_note = "",
    } = body;

    if (!trip_request_id || !vehicle_id) {
      return NextResponse.json(
        { error: "trip_request_id and vehicle_id are required" },
        { status: 400 }
      );
    }

    // Prohibit cross-operator impersonation
    if (operator_id && operator_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: You cannot submit quotations on behalf of another operator" },
        { status: 403 }
      );
    }

    // Verify operator compliance verification
    if (operatorProfile.verified !== true) {
      return NextResponse.json(
        {
          error: "Forbidden: Commercial compliance verification required. Unverified fleet partners cannot submit quotations to passenger circuits until approved by platform administrators.",
        },
        { status: 403 }
      );
    }

    const authoritativeOperatorId = user.id;
    const authoritativeOperatorName = operatorProfile.operator_name || operator_name || "Commercial Fleet Partner";

    // Server-side strict numeric calculation (avoiding floating point errors)
    const baseRate = Math.round(Number(base_vehicle_fuel_rate) || 0);
    const driverAllowance = Math.round(Number(driver_night_allowance) || 0);
    const tollsTaxes = Math.round(Number(tolls_state_permit_taxes) || 0);

    const calculatedTotal = baseRate + driverAllowance + tollsTaxes;

    if (calculatedTotal <= 0) {
      return NextResponse.json(
        { error: "Quotation total must be greater than zero" },
        { status: 400 }
      );
    }

    const passengerCount = Math.max(1, Number(travellers_count));
    const perPersonFare = Math.round(calculatedTotal / passengerCount);

    // Verify vehicle ownership, bidding eligibility, and capacity
    try {
      const { data: vehicleRecord } = await supabase
        .from("vehicles")
        .select("id, operator_id, seating_capacity, luggage_capacity, status, bidding_suspended, suspension_reason")
        .eq("id", vehicle_id)
        .maybeSingle();

      if (vehicleRecord) {
        // 1. Authorization & Ownership Check
        if (vehicleRecord.operator_id !== authoritativeOperatorId) {
          return NextResponse.json(
            { error: "Forbidden: You are not authorized to quote using another operator's vehicle" },
            { status: 403 }
          );
        }

        // 2. Fleet Bidding Suspension / Compliance Check
        if (vehicleRecord.bidding_suspended === true) {
          return NextResponse.json(
            {
              error: `Forbidden: Vehicle bidding is suspended due to expired compliance documents${
                vehicleRecord.suspension_reason ? ` (${vehicleRecord.suspension_reason})` : ""
              }. Renew and sync compliance documents to resume quoting.`,
            },
            { status: 403 }
          );
        }

        // 3. Capacity Validation Check
        if (vehicleRecord.seating_capacity < passengerCount) {
          return NextResponse.json(
            {
              error: `Vehicle seating capacity (${vehicleRecord.seating_capacity} seats) is insufficient for ${passengerCount} passengers`,
            },
            { status: 400 }
          );
        }
      }
    } catch {
      // Continue if table query fails (legacy schema compatibility)
    }

    // Prevent duplicate quote for the same vehicle on the same trip
    try {
      const { data: existingQuote } = await supabase
        .from("quotations")
        .select("id")
        .eq("trip_request_id", trip_request_id)
        .eq("vehicle_id", vehicle_id)
        .maybeSingle();

      if (existingQuote) {
        return NextResponse.json(
          { error: "A quotation with this vehicle has already been submitted for this trip" },
          { status: 409 }
        );
      }
    } catch {
      // In case tables are not yet loaded
    }

    const assignedBadge = badge || "Tier-1 Verified Partner";

    const quoteId = `quo_${Date.now()}`;
    const newQuotation = {
      id: quoteId,
      trip_request_id,
      trip_code: trip_code || "TRP",
      operator_id: authoritativeOperatorId,
      operator_name: authoritativeOperatorName,
      operator_rating: typeof operatorProfile.rating === "number" ? operatorProfile.rating : Number(operator_rating) || 0,
      reviews_count: typeof operatorProfile.reviews_count === "number" ? operatorProfile.reviews_count : Number(reviews_count) || 0,
      vehicle_id,
      vehicle_name,
      vehicle_category,
      vehicle_reg,
      vehicle_image: vehicle_image || null,
      model_year: Number(model_year),
      badge: assignedBadge,
      base_vehicle_fuel_rate: baseRate,
      driver_night_allowance: driverAllowance,
      tolls_state_permit_taxes: tollsTaxes,
      total_quote: calculatedTotal,
      per_person_fare: perPersonFare,
      inclusions,
      exclusions,
      validity_hours: Number(validity_hours) || 48,
      operator_note,
      status: "pending",
    };

    const { data, error } = await supabase.from("quotations").insert([newQuotation]).select().single();

    if (error) {
      return NextResponse.json(
        { error: `Database insertion failed: ${error.message}` },
        { status: 500 }
      );
    }

    // Increment quotes_count on trip_requests
    try {
      await supabase.rpc("increment_quotes_count", { target_trip_id: trip_request_id });
    } catch {
      // rpc optional
    }

    // Best-effort real-time notification to the trip's traveller
    try {
      const { data: tripMeta } = await supabase
        .from("trip_requests")
        .select("traveler_id, circuit_title, trip_code")
        .eq("id", trip_request_id)
        .maybeSingle();

      if (tripMeta?.traveler_id) {
        await emitNotification({
          recipient_user_id: tripMeta.traveler_id,
          recipient_role: "traveller",
          title: "New Quotation Received",
          message: `${newQuotation.operator_name} quoted ₹${Number(calculatedTotal).toLocaleString("en-IN")} for ${tripMeta.circuit_title || tripMeta.trip_code || "your trip"}.`,
          event_type: "quote_submitted",
          entity_type: "quotation",
          entity_id: data.id,
        });
      }
    } catch {
      // non-blocking after quotation insert
    }

    return NextResponse.json({ data, database_synced: true }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
