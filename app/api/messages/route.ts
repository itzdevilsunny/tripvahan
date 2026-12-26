import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

function maskContactInfo(text: string): string {
  // Mask raw 10-digit Indian phone numbers and email addresses in pre-booking chat
  return text
    .replace(/(\+91[\s-]?)?[6-9]\d{9}\b/g, "[phone hidden until booking]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email hidden until booking]");
}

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
          "Chat table not migrated yet. Apply supabase/migrations/20261228_trip_messages.sql.",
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
 * GET /api/messages?trip_request_id=...&operator_id=...
 * Returns messages scoped strictly to trip participants or admins.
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
    const operatorId = searchParams.get("operator_id");

    let query = serverSupabase
      .from("trip_messages")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(100);

    if (auth.role !== "admin") {
      query = query.or(`traveler_id.eq.${auth.user.id},operator_id.eq.${auth.user.id}`);
    }
    if (tripRequestId) query = query.eq("trip_request_id", tripRequestId);
    if (operatorId) query = query.eq("operator_id", operatorId);

    const { data, error } = await query;
    if (error) return dbErrorResponse(error, "Failed to load messages.");

    return NextResponse.json({ success: true, data: data || [] });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load messages." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/messages
 * Sends a message in a traveller <-> operator thread (contact info masked pre-booking).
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

    const trip_request_id = String(body?.trip_request_id || "").trim();
    const quotation_id = body?.quotation_id ? String(body.quotation_id).trim() : null;
    const traveler_id = String(body?.traveler_id || "").trim();
    const operator_id = String(body?.operator_id || "").trim();
    const rawMessage = String(body?.body || "").trim();

    if (!trip_request_id || !traveler_id || !operator_id || !rawMessage) {
      return NextResponse.json(
        { error: "trip_request_id, traveler_id, operator_id, and message body are required." },
        { status: 400 }
      );
    }
    if (rawMessage.length > 1000) {
      return NextResponse.json(
        { error: "Message cannot exceed 1,000 characters." },
        { status: 400 }
      );
    }
    if (
      auth.role !== "admin" &&
      auth.user.id !== traveler_id &&
      auth.user.id !== operator_id
    ) {
      return NextResponse.json(
        { error: "Forbidden: You are not a participant in this conversation." },
        { status: 403 }
      );
    }

    const safeBody = maskContactInfo(rawMessage);
    const sender_role =
      auth.role === "admin"
        ? "admin"
        : auth.user.id === operator_id
        ? "operator"
        : "traveller";

    const { data, error } = await serverSupabase
      .from("trip_messages")
      .insert({
        trip_request_id,
        quotation_id,
        traveler_id,
        operator_id,
        sender_id: auth.user.id,
        sender_role,
        body: safeBody,
      })
      .select("*")
      .single();

    if (error) return dbErrorResponse(error, "Failed to send message.");
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to send message." },
      { status: 500 }
    );
  }
}
