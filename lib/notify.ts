/**
 * Optional server-side transactional notification helper (Resend Email + WhatsApp Cloud API).
 * Gracefully skips when provider keys are not configured — never fakes delivery.
 */

export interface NotificationResult {
  channel: "email" | "whatsapp";
  sent: boolean;
  skipped?: boolean;
  reason?: string;
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<NotificationResult> {
  const apiKey = process.env.RESEND_API_KEY || "";
  const from = process.env.RESEND_FROM_EMAIL || "Tripvahan <notifications@tripvahan.in>";
  if (!apiKey) {
    return {
      channel: "email",
      sent: false,
      skipped: true,
      reason: "RESEND_API_KEY is not configured.",
    };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
    });
    if (!res.ok) {
      return { channel: "email", sent: false, reason: `HTTP ${res.status}` };
    }
    return { channel: "email", sent: true };
  } catch (err: any) {
    return { channel: "email", sent: false, reason: err?.message || "Email send failed" };
  }
}

export async function sendWhatsAppMessage(params: {
  toE164Digits: string;
  text: string;
}): Promise<NotificationResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  if (!token || !phoneNumberId) {
    return {
      channel: "whatsapp",
      sent: false,
      skipped: true,
      reason: "WhatsApp Cloud API credentials are not configured.",
    };
  }
  try {
    const to = params.toE164Digits.replace(/[^0-9]/g, "");
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: params.text },
        }),
      }
    );
    if (!res.ok) {
      return { channel: "whatsapp", sent: false, reason: `HTTP ${res.status}` };
    }
    return { channel: "whatsapp", sent: true };
  } catch (err: any) {
    return { channel: "whatsapp", sent: false, reason: err?.message || "WhatsApp send failed" };
  }
}
