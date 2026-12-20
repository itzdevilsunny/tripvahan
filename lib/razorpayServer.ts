import crypto from "crypto";
import { BookingPayment, PaymentStatus, PaymentSummary } from "@/lib/types";

export const DEFAULT_ADVANCE_RATIO = 0.2; // 20% advance deposit

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() &&
    process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

export function getRazorpayPublicKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID?.trim() || null;
}

/**
 * Create a live Razorpay Order via REST API (no external SDK required).
 * Throws if Razorpay credentials are missing or the gateway returns an error.
 */
export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; status: string }> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    throw new Error("Razorpay is not configured on the server.");
  }

  const amountPaise = Math.round(params.amountInr * 100);
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: params.receipt.slice(0, 40),
      notes: params.notes || {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText || "Gateway error"}`);
  }

  return res.json();
}

/** Timing-safe HMAC SHA-256 verification of Razorpay checkout signatures. */
export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret || !params.orderId || !params.paymentId || !params.signature) {
    return false;
  }

  const payload = `${params.orderId}|${params.paymentId}`;
  const expectedHex = crypto
    .createHmac("sha256", keySecret)
    .update(payload)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(params.signature.trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Deterministically compute authoritative booking payment summary from total fare
 * and verified ledger rows (never trusting client-supplied balances).
 */
export function computePaymentSummary(
  totalAmountInr: number,
  ledger: BookingPayment[],
  journeyStatus?: string
): PaymentSummary {
  const total = Math.max(0, Math.round(Number(totalAmountInr || 0) * 100) / 100);
  const advanceRequired = Math.round(total * DEFAULT_ADVANCE_RATIO);

  let paidSum = 0;
  let refundedSum = 0;

  for (const row of ledger) {
    const amt = Number(row.amount_inr || 0);
    if (row.stage === "refund" && (row.status === "verified" || row.status === "refunded")) {
      refundedSum += amt;
    } else if (row.status === "verified" && (row.stage === "advance" || row.stage === "balance")) {
      paidSum += amt;
    }
  }

  const netPaid = Math.max(0, Math.round((paidSum - refundedSum) * 100) / 100);
  const balanceDue = Math.max(0, Math.round((total - netPaid) * 100) / 100);

  let status: PaymentStatus = "pending_advance";
  if (journeyStatus === "Cancelled") {
    status = netPaid > 0 ? "refund_pending" : refundedSum > 0 ? "refunded" : "pending_advance";
  } else if (balanceDue <= 0 && total > 0) {
    status = "fully_paid";
  } else if (netPaid > 0) {
    status = "partially_paid";
  }

  return {
    total_amount_inr: total,
    advance_required_inr: advanceRequired,
    advance_paid_inr: netPaid,
    balance_due_inr: balanceDue,
    payment_status: status,
  };
}
