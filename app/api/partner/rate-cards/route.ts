import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { validateRateCardInput } from "@/lib/routeUtils";

export const dynamic = "force-dynamic";

async function authenticatePartner(req: Request) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return {
      authorized: false,
      statusCode: 401,
      error: "Unauthorized: Missing authentication token",
    };
  }

  const {
    data: { user },
    error,
  } = await serverSupabase.auth.getUser(token);

  if (error || !user) {
    return {
      authorized: false,
      statusCode: 401,
      error: "Unauthorized: Invalid or expired session",
    };
  }

  const { data: profile } = await serverSupabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role || user.user_metadata?.role || "traveller";
  return { authorized: true, user, role };
}

function handleDbError(error: any, fallbackMessage: string) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  return NextResponse.json(
    {
      error: isMissingTable
        ? "Partner rate cards table not migrated yet. Apply supabase/migrations/20261225_partner_rate_cards.sql."
        : `${fallbackMessage}: ${error?.message || "Database error"}`,
      code: error?.code || null,
    },
    { status: 503 }
  );
}

/**
 * GET /api/partner/rate-cards
 * Returns the authenticated partner's saved Supabase rate cards.
 * Admins may optionally pass ?operator_id=... to inspect a partner's rate cards.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Rate cards unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { searchParams } = new URL(req.url);
    const requestedOperatorId = searchParams.get("operator_id");
    let targetOperatorId = auth.user.id;

    if (requestedOperatorId && requestedOperatorId !== auth.user.id) {
      if (auth.role !== "admin") {
        return NextResponse.json(
          { error: "Forbidden: You can only view your own partner rate cards" },
          { status: 403 }
        );
      }
      targetOperatorId = requestedOperatorId;
    }

    const { data, error } = await serverSupabase
      .from("partner_rate_cards")
      .select("*")
      .eq("operator_id", targetOperatorId)
      .order("vehicle_category", { ascending: true });

    if (error) return handleDbError(error, "Failed to load rate cards");

    return NextResponse.json({
      success: true,
      operator_id: targetOperatorId,
      data: data || [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load partner rate cards" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/partner/rate-cards
 * Creates or updates (upserts) a rate card for the authenticated fleet partner.
 */
export async function POST(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Rate cards unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    if (auth.role !== "operator" && auth.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Only fleet partner accounts can manage rate cards" },
        { status: 403 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    if (body?.operator_id && body.operator_id !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: Cannot create or modify another operator's rate card" },
        { status: 403 }
      );
    }

    const validation = validateRateCardInput(body);
    if (!validation.valid || !validation.sanitized) {
      return NextResponse.json(
        {
          error: validation.errors.join("; "),
          validation_errors: validation.errors,
        },
        { status: 400 }
      );
    }

    const payload = validation.sanitized;

    // If vehicle_id is provided, confirm it belongs to this operator
    if (payload.vehicle_id) {
      const { data: veh, error: vehErr } = await serverSupabase
        .from("vehicles")
        .select("id, operator_id")
        .eq("id", payload.vehicle_id)
        .maybeSingle();

      if (vehErr) {
        return NextResponse.json(
          { error: `Failed to verify vehicle ownership: ${vehErr.message}` },
          { status: 503 }
        );
      }
      if (!veh || veh.operator_id !== auth.user.id) {
        return NextResponse.json(
          { error: "Forbidden: Vehicle does not belong to your fleet" },
          { status: 403 }
        );
      }
    }

    // Check for existing rate card matching (operator_id, vehicle_category, vehicle_id)
    let existingQuery = serverSupabase
      .from("partner_rate_cards")
      .select("id")
      .eq("operator_id", auth.user.id)
      .eq("vehicle_category", payload.vehicle_category);

    existingQuery = payload.vehicle_id
      ? existingQuery.eq("vehicle_id", payload.vehicle_id)
      : existingQuery.is("vehicle_id", null);

    const { data: existing, error: findErr } = await existingQuery.maybeSingle();
    if (findErr) return handleDbError(findErr, "Failed to check existing rate card");

    if (existing?.id) {
      const { data: updated, error: updateErr } = await serverSupabase
        .from("partner_rate_cards")
        .update({
          rate_per_km: payload.rate_per_km,
          min_km_per_day: payload.min_km_per_day,
          driver_allowance_per_day: payload.driver_allowance_per_day,
          toll_factor_per_km: payload.toll_factor_per_km,
          night_charge_per_night: payload.night_charge_per_night,
          state_permit_notes: payload.state_permit_notes,
          is_active: payload.is_active,
        })
        .eq("id", existing.id)
        .eq("operator_id", auth.user.id)
        .select("*")
        .single();

      if (updateErr) return handleDbError(updateErr, "Failed to update rate card");

      return NextResponse.json({
        success: true,
        action: "updated",
        data: updated,
      });
    }

    const { data: inserted, error: insertErr } = await serverSupabase
      .from("partner_rate_cards")
      .insert([
        {
          operator_id: auth.user.id,
          ...payload,
        },
      ])
      .select("*")
      .single();

    if (insertErr) return handleDbError(insertErr, "Failed to save rate card");

    return NextResponse.json(
      {
        success: true,
        action: "created",
        data: inserted,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to save partner rate card" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  return POST(req);
}

/**
 * DELETE /api/partner/rate-cards?id=<uuid>
 * Deletes a rate card owned by the authenticated partner.
 */
export async function DELETE(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Rate cards unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "Missing required query parameter: id" },
        { status: 400 }
      );
    }

    const { data: existing, error: findErr } = await serverSupabase
      .from("partner_rate_cards")
      .select("id, operator_id")
      .eq("id", id)
      .maybeSingle();

    if (findErr) return handleDbError(findErr, "Failed to look up rate card");
    if (!existing) {
      return NextResponse.json({ error: "Rate card not found" }, { status: 404 });
    }
    if (existing.operator_id !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: You can only delete your own rate cards" },
        { status: 403 }
      );
    }

    const { error: delErr } = await serverSupabase
      .from("partner_rate_cards")
      .delete()
      .eq("id", id)
      .eq("operator_id", auth.user.id);

    if (delErr) return handleDbError(delErr, "Failed to delete rate card");

    return NextResponse.json({ success: true, deleted_id: id });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete partner rate card" },
      { status: 500 }
    );
  }
}
