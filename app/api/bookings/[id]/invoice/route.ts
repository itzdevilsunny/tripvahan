import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { buildGstInvoicePdfBuffer } from "@/lib/gstInvoicePdf";

function getFinancialYear(d = new Date()): string {
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1..12
  const start = month >= 4 ? year : year - 1;
  const endShort = String(start + 1).slice(-2);
  return `${start}-${endShort}`;
}

/**
 * GET /api/bookings/[id]/invoice
 * Issues (idempotently via atomic Postgres sequence) and downloads sequential GST invoice PDF.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "GST invoice unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized: Missing authentication token" }, { status: 401 });
    }

    const {
      data: { user },
      error: authErr,
    } = await serverSupabase.auth.getUser(token);
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized: Invalid or expired session" }, { status: 401 });
    }

    const { id } = await context.params;
    const { data: booking, error: bookingErr } = await serverSupabase
      .from("bookings")
      .select(
        "id, booking_code, traveler_id, traveler_name, quotation_id, operator_name, vehicle_name, vehicle_reg, circuit_title, total_amount, journey_status"
      )
      .eq("id", id)
      .maybeSingle();

    if (bookingErr) {
      return NextResponse.json({ error: `Database error: ${bookingErr.message}` }, { status: 503 });
    }
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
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

    const isAllowed =
      booking.traveler_id === user.id ||
      (operatorId && operatorId === user.id) ||
      profile?.role === "admin";
    if (!isAllowed) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to download this GST invoice" },
        { status: 403 }
      );
    }

    if (booking.journey_status === "Cancelled") {
      return NextResponse.json(
        { error: "GST invoices cannot be issued for cancelled bookings." },
        { status: 409 }
      );
    }

    const fy = getFinancialYear();
    const { data: invoice, error: rpcErr } = await serverSupabase.rpc("issue_gst_invoice", {
      p_booking_id: booking.id,
      p_financial_year: fy,
      p_issued_to: booking.traveler_name || "Traveller",
      p_issued_by: booking.operator_name || "Verified Fleet Partner",
      p_circuit_title: booking.circuit_title || "Outstation Trip",
      p_vehicle_label: `${booking.vehicle_name || "Cab"} (${booking.vehicle_reg || "TBD"})`,
      p_total_amount_inr: Number(booking.total_amount || 0),
      p_gst_rate_pct: 5.0,
    });

    if (rpcErr || !invoice) {
      const msg = rpcErr?.message || "Failed to issue GST invoice";
      const missingFn = msg.toLowerCase().includes("issue_gst_invoice") || rpcErr?.code === "PGRST202";
      return NextResponse.json(
        {
          error: missingFn
            ? "GST invoice RPC not migrated yet. Apply supabase/migrations/20270102_batch3_gst_invoices.sql."
            : msg,
        },
        { status: 503 }
      );
    }

    const url = new URL(req.url);
    if (url.searchParams.get("format") === "json") {
      return NextResponse.json({ success: true, data: invoice });
    }

    const pdfBuf = buildGstInvoicePdfBuffer({
      invoice_number: invoice.invoice_number,
      financial_year: invoice.financial_year,
      sac_code: invoice.sac_code || "996412",
      booking_code: booking.booking_code,
      issued_to: invoice.issued_to,
      issued_by: invoice.issued_by,
      circuit_title: invoice.circuit_title,
      vehicle_label: invoice.vehicle_label,
      taxable_amount_inr: Number(invoice.taxable_amount_inr || 0),
      gst_rate_pct: Number(invoice.gst_rate_pct || 5),
      cgst_amount_inr: Number(invoice.cgst_amount_inr || 0),
      sgst_amount_inr: Number(invoice.sgst_amount_inr || 0),
      total_amount_inr: Number(invoice.total_amount_inr || 0),
      issued_at: invoice.issued_at || new Date().toISOString(),
    });

    const safeFileName = `Tripvahan-GST-${String(invoice.invoice_number).replace(/[^A-Za-z0-9-]/g, "-")}.pdf`;
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to generate GST invoice PDF" },
      { status: 500 }
    );
  }
}
