import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

async function authorizeParticipant(req: Request, bookingId: string) {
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
    .select("id, traveler_id, quotation_id, trip_request_id")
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
      error: "Forbidden: You are not authorized to access this booking's group expenses",
    };
  }

  return { ok: true as const, user, booking, isTraveller, isAdmin };
}

function handleTableError(error: any) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  return NextResponse.json(
    {
      error: isMissingTable
        ? "Group expenses table not migrated yet. Apply supabase/migrations/20261231_batch1_odometer_and_expenses.sql."
        : `Database error: ${error?.message || "Unknown error"}`,
      code: error?.code || null,
    },
    { status: 503 }
  );
}

/** GET /api/bookings/[id]/expenses */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Group expenses unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data, error } = await serverSupabase
      .from("group_expenses")
      .select("*")
      .eq("booking_id", id)
      .order("created_at", { ascending: false });

    if (error) return handleTableError(error);

    return NextResponse.json({
      success: true,
      data: (data || []).map((row) => ({
        ...row,
        amount_inr: Number(row.amount_inr || 0),
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load group expenses" },
      { status: 500 }
    );
  }
}

/** POST /api/bookings/[id]/expenses */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Group expenses unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const payer = typeof body?.payer === "string" ? body.payer.trim().slice(0, 80) : "";
    const description =
      typeof body?.description === "string" ? body.description.trim().slice(0, 160) : "";
    const amountInr = Number(body?.amount_inr);
    const rawParticipants: string[] = Array.isArray(body?.participants)
      ? body.participants
          .map((p: unknown) => (typeof p === "string" ? p.trim().slice(0, 60) : ""))
          .filter(Boolean)
      : [];

    const participants = Array.from(new Set(rawParticipants));

    if (!payer) {
      return NextResponse.json({ error: "Payer name is required." }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json({ error: "Expense description is required." }, { status: 400 });
    }
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 10000000) {
      return NextResponse.json(
        { error: "amount_inr must be a positive number." },
        { status: 400 }
      );
    }
    if (participants.length === 0) {
      return NextResponse.json(
        { error: "At least one participant is required." },
        { status: 400 }
      );
    }

    const { data, error } = await serverSupabase
      .from("group_expenses")
      .insert({
        booking_id: id,
        trip_id: auth.booking.trip_request_id || null,
        created_by: auth.user.id,
        payer,
        description,
        amount_inr: Math.round(amountInr * 100) / 100,
        participants,
      })
      .select("*")
      .single();

    if (error) return handleTableError(error);

    return NextResponse.json(
      {
        success: true,
        data: { ...data, amount_inr: Number(data.amount_inr || 0) },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to save group expense" },
      { status: 500 }
    );
  }
}

/** DELETE /api/bookings/[id]/expenses?expenseId=<uuid> */
export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Group expenses unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const url = new URL(req.url);
    const expenseId = url.searchParams.get("expenseId")?.trim();
    if (!expenseId) {
      return NextResponse.json({ error: "Missing expenseId query parameter" }, { status: 400 });
    }

    const { error } = await serverSupabase
      .from("group_expenses")
      .delete()
      .eq("id", expenseId)
      .eq("booking_id", id);

    if (error) return handleTableError(error);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete group expense" },
      { status: 500 }
    );
  }
}
