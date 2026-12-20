import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { emitNotifications, EmitNotificationInput } from "@/lib/notificationsServer";
import {
  computePaymentSummary,
  createRazorpayOrder,
  getRazorpayPublicKeyId,
  isRazorpayConfigured,
  verifyRazorpaySignature,
} from "@/lib/razorpayServer";
import { BookingPayment } from "@/lib/types";

async function authorizeBookingParticipant(req: Request, bookingId: string) {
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
    .select("id, booking_code, traveler_id, quotation_id, total_amount, journey_status, circuit_title")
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
      error: "Forbidden: You are not authorized to access payments for this booking",
    };
  }

  return {
    ok: true as const,
    user,
    booking,
    operatorId,
    isTraveller,
    isOperator,
    isAdmin,
  };
}

function handleTableError(error: any) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  return NextResponse.json(
    {
      error: isMissingTable
        ? "Payments table not migrated yet. Apply supabase/migrations/20261222_advance_payments_balance.sql."
        : `Database error: ${error?.message || "Unknown error"}`,
      code: error?.code || null,
    },
    { status: 503 }
  );
}

/**
 * GET /api/bookings/[id]/payment
 * Returns authoritative payment summary and ledger history for booking participants.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Payments unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBookingParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data: ledgerRows, error } = await serverSupabase
      .from("booking_payments")
      .select("*")
      .eq("booking_id", id)
      .order("created_at", { ascending: false });

    if (error) return handleTableError(error);

    const payments = (ledgerRows || []) as BookingPayment[];
    const summary = computePaymentSummary(
      Number(auth.booking.total_amount || 0),
      payments,
      auth.booking.journey_status
    );

    return NextResponse.json({
      success: true,
      summary,
      payments,
      razorpay_configured: isRazorpayConfigured(),
      razorpay_key_id: isRazorpayConfigured() ? getRazorpayPublicKeyId() : null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load booking payment summary" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/bookings/[id]/payment
 * Supports:
 * - action: 'create_order'    -> creates real Razorpay Order (503 if unconfigured)
 * - action: 'verify_razorpay' -> verifies HMAC SHA-256 signature & records verified payment
 * - action: 'record_upi'      -> records UPI reference (or operator cash_at_pickup balance settlement)
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Payments unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeBookingParticipant(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (auth.booking.journey_status === "Cancelled") {
      return NextResponse.json(
        { error: "Conflict: Cannot record payments on a cancelled booking." },
        { status: 409 }
      );
    }

    const { data: ledgerRows, error: ledgerErr } = await serverSupabase
      .from("booking_payments")
      .select("*")
      .eq("booking_id", id)
      .order("created_at", { ascending: false });

    if (ledgerErr) return handleTableError(ledgerErr);

    const existingPayments = (ledgerRows || []) as BookingPayment[];
    const currentSummary = computePaymentSummary(
      Number(auth.booking.total_amount || 0),
      existingPayments,
      auth.booking.journey_status
    );

    const body = await req.json();
    const action = body?.action;
    const stage: "advance" | "balance" = body?.stage === "balance" ? "balance" : "advance";

    if (!["create_order", "verify_razorpay", "record_upi"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Use 'create_order', 'verify_razorpay', or 'record_upi'." },
        { status: 400 }
      );
    }

    // 1. Create real Razorpay Order
    if (action === "create_order") {
      if (!auth.isTraveller && !auth.isAdmin) {
        return NextResponse.json(
          { error: "Forbidden: Only the booking traveller can initiate an online payment order." },
          { status: 403 }
        );
      }

      if (!isRazorpayConfigured()) {
        return NextResponse.json(
          {
            error: "Razorpay gateway is not configured (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET).",
            code: "RAZORPAY_UNCONFIGURED",
          },
          { status: 503 }
        );
      }

      if (currentSummary.balance_due_inr <= 0) {
        return NextResponse.json(
          { error: "Conflict: Booking is already fully paid." },
          { status: 409 }
        );
      }

      const defaultAmount =
        stage === "advance" && currentSummary.advance_paid_inr === 0
          ? Math.min(currentSummary.advance_required_inr, currentSummary.balance_due_inr)
          : currentSummary.balance_due_inr;

      const requestedAmount =
        body?.amount_inr !== undefined ? Number(body.amount_inr) : defaultAmount;

      if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
        return NextResponse.json({ error: "amount_inr must be a positive number." }, { status: 400 });
      }
      if (requestedAmount > currentSummary.balance_due_inr) {
        return NextResponse.json(
          { error: `amount_inr cannot exceed remaining balance due (₹${currentSummary.balance_due_inr}).` },
          { status: 400 }
        );
      }

      const order = await createRazorpayOrder({
        amountInr: requestedAmount,
        receipt: `${auth.booking.booking_code || id}_${stage}_${Date.now()}`,
        notes: { booking_id: id, stage },
      });

      return NextResponse.json({
        success: true,
        order,
        amount_inr: requestedAmount,
        stage,
        razorpay_key_id: getRazorpayPublicKeyId(),
      });
    }

    // 2. Verify Razorpay Checkout signature & persist verified payment
    if (action === "verify_razorpay") {
      if (!auth.isTraveller && !auth.isAdmin) {
        return NextResponse.json(
          { error: "Forbidden: Only the booking traveller can verify Razorpay payments." },
          { status: 403 }
        );
      }

      if (!isRazorpayConfigured()) {
        return NextResponse.json(
          { error: "Razorpay gateway is not configured on the server." },
          { status: 503 }
        );
      }

      const orderId = String(body?.razorpay_order_id || "").trim();
      const paymentId = String(body?.razorpay_payment_id || "").trim();
      const signature = String(body?.razorpay_signature || "").trim();
      const amountInr = Number(body?.amount_inr || 0);

      if (!orderId || !paymentId || !signature) {
        return NextResponse.json(
          { error: "razorpay_order_id, razorpay_payment_id, and razorpay_signature are required." },
          { status: 400 }
        );
      }

      if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > currentSummary.balance_due_inr) {
        return NextResponse.json(
          { error: `amount_inr must be between ₹1 and ₹${currentSummary.balance_due_inr}.` },
          { status: 400 }
        );
      }

      if (!verifyRazorpaySignature({ orderId, paymentId, signature })) {
        return NextResponse.json(
          { error: "Invalid Razorpay payment signature." },
          { status: 400 }
        );
      }

      const now = new Date().toISOString();
      const row = {
        id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        booking_id: id,
        payer_user_id: auth.user.id,
        method: "razorpay",
        stage,
        amount_inr: Math.round(amountInr * 100) / 100,
        gateway_order_id: orderId,
        gateway_payment_id: paymentId,
        status: "verified",
        notes: `Verified Razorpay ${stage} payment`,
        created_at: now,
        updated_at: now,
      };

      const { data: inserted, error: insErr } = await serverSupabase
        .from("booking_payments")
        .insert([row])
        .select("*")
        .single();

      if (insErr) {
        if (insErr.code === "23505") {
          return NextResponse.json(
            { error: "Conflict: This Razorpay payment ID has already been recorded." },
            { status: 409 }
          );
        }
        return handleTableError(insErr);
      }

      const updatedLedger = [inserted as BookingPayment, ...existingPayments];
      const updatedSummary = computePaymentSummary(
        Number(auth.booking.total_amount || 0),
        updatedLedger,
        auth.booking.journey_status
      );

      await serverSupabase
        .from("bookings")
        .update({
          advance_required_inr: updatedSummary.advance_required_inr,
          advance_paid_inr: updatedSummary.advance_paid_inr,
          balance_due_inr: updatedSummary.balance_due_inr,
          payment_status: updatedSummary.payment_status,
        })
        .eq("id", id);

      const notifications: EmitNotificationInput[] = [
        {
          recipient_user_id: auth.booking.traveler_id,
          recipient_role: "traveller",
          title: "Payment Verified",
          message: `₹${amountInr.toLocaleString("en-IN")} (${stage}) verified for booking ${auth.booking.booking_code || id}. Balance due: ₹${updatedSummary.balance_due_inr.toLocaleString("en-IN")}.`,
          event_type: "payment_verified",
          entity_type: "booking",
          entity_id: id,
        },
      ];
      if (auth.operatorId) {
        notifications.push({
          recipient_user_id: auth.operatorId,
          recipient_role: "operator",
          title: stage === "advance" ? "Advance Payment Received" : "Balance Payment Received",
          message: `₹${amountInr.toLocaleString("en-IN")} paid via Razorpay for ${auth.booking.booking_code || id}.`,
          event_type: "payment_verified",
          entity_type: "booking",
          entity_id: id,
        });
      }
      await emitNotifications(notifications);

      return NextResponse.json({
        success: true,
        payment: inserted,
        summary: updatedSummary,
        message: "Razorpay payment verified and ledger updated.",
      });
    }

    // 3. Record UPI reference or Operator Cash-at-Pickup balance settlement
    const method: "upi" | "cash_at_pickup" =
      body?.method === "cash_at_pickup" ? "cash_at_pickup" : "upi";
    const reference = String(body?.reference || "").trim();

    if (method === "cash_at_pickup" && !auth.isOperator && !auth.isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Only the assigned operator or admin can record cash-at-pickup settlement." },
        { status: 403 }
      );
    }

    if (method === "upi" && !reference) {
      return NextResponse.json(
        { error: "A valid UPI transaction reference (UTR) is required." },
        { status: 400 }
      );
    }

    const defaultAmount =
      stage === "advance" && currentSummary.advance_paid_inr === 0
        ? Math.min(currentSummary.advance_required_inr, currentSummary.balance_due_inr)
        : currentSummary.balance_due_inr;
    const amountInr = body?.amount_inr !== undefined ? Number(body.amount_inr) : defaultAmount;

    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      return NextResponse.json({ error: "amount_inr must be a positive number." }, { status: 400 });
    }
    if (currentSummary.balance_due_inr <= 0) {
      return NextResponse.json({ error: "Conflict: Booking is already fully paid." }, { status: 409 });
    }
    if (amountInr > currentSummary.balance_due_inr) {
      return NextResponse.json(
        { error: `amount_inr cannot exceed remaining balance due (₹${currentSummary.balance_due_inr}).` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const row = {
      id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      booking_id: id,
      payer_user_id: auth.user.id,
      method,
      stage,
      amount_inr: Math.round(amountInr * 100) / 100,
      gateway_order_id: null,
      gateway_payment_id: method === "upi" ? reference : null,
      status: "verified",
      notes:
        typeof body?.notes === "string" && body.notes.trim()
          ? body.notes.trim().slice(0, 300)
          : method === "upi"
          ? `UPI Ref: ${reference}`
          : "Cash settlement recorded at pickup",
      created_at: now,
      updated_at: now,
    };

    const { data: inserted, error: insErr } = await serverSupabase
      .from("booking_payments")
      .insert([row])
      .select("*")
      .single();

    if (insErr) {
      if (insErr.code === "23505") {
        return NextResponse.json(
          { error: "Conflict: This UPI reference has already been recorded." },
          { status: 409 }
        );
      }
      return handleTableError(insErr);
    }

    const updatedLedger = [inserted as BookingPayment, ...existingPayments];
    const updatedSummary = computePaymentSummary(
      Number(auth.booking.total_amount || 0),
      updatedLedger,
      auth.booking.journey_status
    );

    await serverSupabase
      .from("bookings")
      .update({
        advance_required_inr: updatedSummary.advance_required_inr,
        advance_paid_inr: updatedSummary.advance_paid_inr,
        balance_due_inr: updatedSummary.balance_due_inr,
        payment_status: updatedSummary.payment_status,
      })
      .eq("id", id);

    const notifications: EmitNotificationInput[] = [
      {
        recipient_user_id: auth.booking.traveler_id,
        recipient_role: "traveller",
        title: "Payment Recorded",
        message: `₹${amountInr.toLocaleString("en-IN")} (${stage}) recorded via ${method === "upi" ? "UPI" : "Cash"} for ${auth.booking.booking_code || id}. Balance due: ₹${updatedSummary.balance_due_inr.toLocaleString("en-IN")}.`,
        event_type: "payment_recorded",
        entity_type: "booking",
        entity_id: id,
      },
    ];
    if (auth.operatorId) {
      notifications.push({
        recipient_user_id: auth.operatorId,
        recipient_role: "operator",
        title: stage === "advance" ? "Advance Recorded" : "Balance Settled",
        message: `₹${amountInr.toLocaleString("en-IN")} recorded for ${auth.booking.booking_code || id}.`,
        event_type: "payment_recorded",
        entity_type: "booking",
        entity_id: id,
      });
    }
    await emitNotifications(notifications);

    return NextResponse.json({
      success: true,
      payment: inserted,
      summary: updatedSummary,
      message: `${method === "upi" ? "UPI" : "Cash"} payment recorded successfully.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to process booking payment" },
      { status: 500 }
    );
  }
}
