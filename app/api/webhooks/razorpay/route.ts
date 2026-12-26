import crypto from "crypto";
import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  const actualBuf = Buffer.from(signature, "hex");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * POST /api/webhooks/razorpay
 * Idempotent Razorpay webhook handler for payment.captured, payment.failed, and refund.processed.
 * Requires RAZORPAY_WEBHOOK_SECRET on the server and validates x-razorpay-signature strictly.
 */
export async function POST(req: Request) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
    if (!webhookSecret) {
      return NextResponse.json(
        { error: "Razorpay webhook is not configured on this server." },
        { status: 503 }
      );
    }

    const signature = req.headers.get("x-razorpay-signature") || "";
    if (!signature) {
      return NextResponse.json(
        { error: "Unauthorized: Missing x-razorpay-signature header." },
        { status: 401 }
      );
    }

    const rawBody = await req.text();
    let isValid = false;
    try {
      isValid = verifyWebhookSignature(rawBody, signature, webhookSecret);
    } catch {
      isValid = false;
    }

    if (!isValid) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid webhook signature." },
        { status: 401 }
      );
    }

    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Supabase server credentials are not configured." },
        { status: 503 }
      );
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const eventType = String(payload?.event || "");
    const paymentEntity = payload?.payload?.payment?.entity || null;
    const refundEntity = payload?.payload?.refund?.entity || null;

    if (eventType === "payment.captured" && paymentEntity?.order_id) {
      const orderId = String(paymentEntity.order_id);
      const paymentId = String(paymentEntity.id || "");
      const { error } = await serverSupabase
        .from("booking_payments")
        .update({
          status: "paid",
          gateway_payment_id: paymentId || null,
          updated_at: new Date().toISOString(),
        })
        .eq("gateway_order_id", orderId)
        .neq("status", "paid");

      if (error && error.code !== "PGRST205" && error.code !== "42P01") {
        return NextResponse.json({ error: "Failed to reconcile captured payment." }, { status: 500 });
      }
      return NextResponse.json({ received: true, event: eventType });
    }

    if (eventType === "payment.failed" && paymentEntity?.order_id) {
      const orderId = String(paymentEntity.order_id);
      const failureReason = String(
        paymentEntity.error_description || paymentEntity.error_code || "Payment failed"
      ).slice(0, 240);

      const { error } = await serverSupabase
        .from("booking_payments")
        .update({
          status: "failed",
          notes: failureReason,
          updated_at: new Date().toISOString(),
        })
        .eq("gateway_order_id", orderId)
        .eq("status", "pending");

      if (error && error.code !== "PGRST205" && error.code !== "42P01") {
        return NextResponse.json({ error: "Failed to record failed payment." }, { status: 500 });
      }
      return NextResponse.json({ received: true, event: eventType });
    }

    if (eventType === "refund.processed" && refundEntity?.payment_id) {
      const paymentId = String(refundEntity.payment_id);
      const { error } = await serverSupabase
        .from("booking_payments")
        .update({
          status: "refunded",
          updated_at: new Date().toISOString(),
        })
        .eq("gateway_payment_id", paymentId)
        .neq("status", "refunded");

      if (error && error.code !== "PGRST205" && error.code !== "42P01") {
        return NextResponse.json({ error: "Failed to record processed refund." }, { status: 500 });
      }
      return NextResponse.json({ received: true, event: eventType });
    }

    // Acknowledge unhandled event types cleanly with 200 so Razorpay does not retry needlessly
    return NextResponse.json({ received: true, event: eventType || "ignored" });
  } catch {
    return NextResponse.json(
      { error: "Webhook processing error." },
      { status: 500 }
    );
  }
}
