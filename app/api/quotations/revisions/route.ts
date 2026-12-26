import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

async function authenticateUser(req: Request) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return {
      authorized: false as const,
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
      authorized: false as const,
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
  return { authorized: true as const, user, role };
}

function dbErrorResponse(error: any, fallbackMessage: string) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  if (isMissingTable) {
    return NextResponse.json(
      {
        error:
          "Quote revisions table not migrated yet. Apply supabase/migrations/20261227_quote_revisions.sql.",
        code: error?.code || null,
      },
      { status: 503 }
    );
  }
  return NextResponse.json(
    { error: error?.message || fallbackMessage, code: error?.code || null },
    { status: 500 }
  );
}

/**
 * GET /api/quotations/revisions?trip_request_id=...&quotation_id=...
 * Returns revision requests scoped to the authenticated traveller, owning operator, or admin.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Supabase server credentials are not configured." },
        { status: 503 }
      );
    }

    const auth = await authenticateUser(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode });
    }

    const { searchParams } = new URL(req.url);
    const tripRequestId = searchParams.get("trip_request_id");
    const quotationId = searchParams.get("quotation_id");

    let query = serverSupabase
      .from("quote_revisions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (auth.role !== "admin") {
      query = query.or(`traveler_id.eq.${auth.user.id},operator_id.eq.${auth.user.id}`);
    }
    if (tripRequestId) query = query.eq("trip_request_id", tripRequestId);
    if (quotationId) query = query.eq("quotation_id", quotationId);

    const { data, error } = await query;
    if (error) return dbErrorResponse(error, "Failed to load quote revisions.");

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load quote revisions." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/quotations/revisions
 * Creates a quote revision request from the authenticated traveller.
 */
export async function POST(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Supabase server credentials are not configured." },
        { status: 503 }
      );
    }

    const auth = await authenticateUser(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const quotation_id = String(body?.quotation_id || "").trim();
    const trip_request_id = String(body?.trip_request_id || "").trim();
    const operator_id = String(body?.operator_id || "").trim();
    const operator_name = String(body?.operator_name || "Fleet Partner").trim().slice(0, 120);
    const vehicle_name = body?.vehicle_name ? String(body.vehicle_name).trim().slice(0, 120) : null;
    const trip_code = body?.trip_code ? String(body.trip_code).trim().slice(0, 40) : null;
    const circuit_title = body?.circuit_title ? String(body.circuit_title).trim().slice(0, 200) : null;
    const requested_changes = Array.isArray(body?.requested_changes)
      ? body.requested_changes
          .map((item: any) => String(item || "").trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 10)
      : [];
    const note = String(body?.note || "").trim().slice(0, 600);

    if (!quotation_id || !trip_request_id || !operator_id) {
      return NextResponse.json(
        { error: "quotation_id, trip_request_id, and operator_id are required." },
        { status: 400 }
      );
    }
    if (requested_changes.length === 0 && !note) {
      return NextResponse.json(
        { error: "Select at least one change or provide a note." },
        { status: 400 }
      );
    }

    const { data, error } = await serverSupabase
      .from("quote_revisions")
      .insert({
        quotation_id,
        trip_request_id,
        trip_code,
        circuit_title,
        traveler_id: auth.user.id,
        operator_id,
        operator_name,
        vehicle_name,
        requested_changes,
        note,
        status: "open",
      })
      .select("*")
      .single();

    if (error) return dbErrorResponse(error, "Failed to create quote revision.");
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to create quote revision." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/quotations/revisions
 * Updates status ('open' | 'addressed') for an authorized participant.
 */
export async function PATCH(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Supabase server credentials are not configured." },
        { status: 503 }
      );
    }

    const auth = await authenticateUser(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();
    if (!id || (status !== "open" && status !== "addressed")) {
      return NextResponse.json(
        { error: "Valid id and status ('open' or 'addressed') are required." },
        { status: 400 }
      );
    }

    const { data: existing, error: fetchErr } = await serverSupabase
      .from("quote_revisions")
      .select("id, traveler_id, operator_id")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) return dbErrorResponse(fetchErr, "Failed to verify revision ownership.");
    if (!existing) {
      return NextResponse.json({ error: "Quote revision not found." }, { status: 404 });
    }
    if (
      auth.role !== "admin" &&
      existing.traveler_id !== auth.user.id &&
      existing.operator_id !== auth.user.id
    ) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data, error } = await serverSupabase
      .from("quote_revisions")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return dbErrorResponse(error, "Failed to update quote revision.");
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update quote revision." },
      { status: 500 }
    );
  }
}
