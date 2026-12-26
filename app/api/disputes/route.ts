import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set([
  "driver_late",
  "wrong_vehicle",
  "extra_charge",
  "safety_concern",
  "other",
]);
const ALLOWED_STATUSES = new Set(["open", "in_review", "resolved", "closed"]);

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
          "Disputes table not migrated yet. Apply supabase/migrations/20261229_trip_disputes.sql.",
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

    let query = serverSupabase
      .from("trip_disputes")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (auth.role !== "admin") {
      query = query.eq("raised_by", auth.user.id);
    }

    const { data, error } = await query;
    if (error) return dbErrorResponse(error, "Failed to load disputes.");

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load disputes." },
      { status: 500 }
    );
  }
}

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

    const booking_id = String(body?.booking_id || "").trim();
    const booking_code = body?.booking_code ? String(body.booking_code).trim().slice(0, 40) : null;
    const category = String(body?.category || "").trim();
    const description = String(body?.description || "").trim().slice(0, 1500);

    if (!booking_id) {
      return NextResponse.json({ error: "booking_id is required." }, { status: 400 });
    }
    if (!ALLOWED_CATEGORIES.has(category)) {
      return NextResponse.json({ error: "Invalid issue category." }, { status: 400 });
    }
    if (description.length < 10) {
      return NextResponse.json(
        { error: "Please describe the issue in at least 10 characters." },
        { status: 400 }
      );
    }

    const { data, error } = await serverSupabase
      .from("trip_disputes")
      .insert({
        booking_id,
        booking_code,
        raised_by: auth.user.id,
        category,
        description,
        status: "open",
      })
      .select("*")
      .single();

    if (error) return dbErrorResponse(error, "Failed to submit issue.");
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to submit issue." },
      { status: 500 }
    );
  }
}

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
    if (auth.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Only admins can update dispute status." },
        { status: 403 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();
    const admin_notes = body?.admin_notes ? String(body.admin_notes).trim().slice(0, 1000) : null;

    if (!id || !ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: "Valid id and status are required." }, { status: 400 });
    }

    const updatePayload: Record<string, any> = {
      status,
      admin_notes,
    };
    if (status === "resolved" || status === "closed") {
      updatePayload.resolved_by = auth.user.id;
      updatePayload.resolved_at = new Date().toISOString();
    }

    const { data, error } = await serverSupabase
      .from("trip_disputes")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) return dbErrorResponse(error, "Failed to update dispute.");
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update dispute." },
      { status: 500 }
    );
  }
}
