import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

async function authenticateCaller(req: Request) {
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

  return { authorized: true, user };
}

/**
 * GET /api/notifications
 * Returns authenticated user's persisted notifications and unread count.
 * Never returns fabricated/in-memory data.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Notifications unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticateCaller(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || "30");
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 100) : 30;

    const { data, error } = await serverSupabase
      .from("notifications")
      .select("*")
      .eq("recipient_user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      const isMissingTable = error.code === "PGRST205" || error.code === "42P01";
      return NextResponse.json(
        {
          error: isMissingTable
            ? "Notifications table not migrated yet. Apply supabase/migrations/20261220_notifications_realtime.sql."
            : `Failed to fetch notifications: ${error.message}`,
          code: error.code || null,
        },
        { status: 503 }
      );
    }

    const notifications = data || [];
    const unreadCount = notifications.filter((n) => !n.read_at).length;

    return NextResponse.json({
      success: true,
      data: notifications,
      unread_count: unreadCount,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load notifications" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/notifications
 * Marks either a single notification (`{ id }`) or all unread notifications (`{ mark_all: true }`)
 * as read for the authenticated user only.
 */
export async function PATCH(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Notifications unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticateCaller(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const body = await req.json();
    const { id, mark_all } = body || {};
    const now = new Date().toISOString();

    if (mark_all === true) {
      const { error } = await serverSupabase
        .from("notifications")
        .update({ read_at: now })
        .eq("recipient_user_id", auth.user.id)
        .is("read_at", null);

      if (error) {
        return NextResponse.json(
          { error: `Failed to mark notifications read: ${error.message}`, code: error.code || null },
          { status: 503 }
        );
      }

      return NextResponse.json({ success: true, mark_all: true, read_at: now });
    }

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { error: "Provide either a notification 'id' or 'mark_all: true'" },
        { status: 400 }
      );
    }

    const { data, error } = await serverSupabase
      .from("notifications")
      .update({ read_at: now })
      .eq("id", id)
      .eq("recipient_user_id", auth.user.id)
      .select("id, read_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: `Failed to update notification: ${error.message}`, code: error.code || null },
        { status: 503 }
      );
    }

    if (!data) {
      return NextResponse.json({ error: "Notification not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update notification" },
      { status: 500 }
    );
  }
}
