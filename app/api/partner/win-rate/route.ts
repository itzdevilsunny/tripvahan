import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

/**
 * GET /api/partner/win-rate
 * Returns real quote submission & win-rate analytics for the authenticated fleet partner.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Win-rate analytics unavailable: Supabase server credentials are not configured" },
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

    const { data: quotes, error: qErr } = await serverSupabase
      .from("quotations")
      .select("id, trip_request_id, status, total_quote, vehicle_category, created_at")
      .eq("operator_id", user.id);

    if (qErr) {
      return NextResponse.json({ error: `Database error: ${qErr.message}` }, { status: 503 });
    }

    const allQuotes = quotes || [];
    const submitted = allQuotes.length;
    const won = allQuotes.filter((q) => q.status === "accepted").length;
    const pending = allQuotes.filter((q) => q.status === "pending" || !q.status).length;
    const declined = allQuotes.filter((q) => q.status === "declined" || q.status === "expired").length;
    const winRatePct = submitted > 0 ? Math.round((won / submitted) * 100) : null;

    // Group by vehicle category
    const byCategoryMap = new Map<string, { category: string; submitted: number; won: number }>();
    for (const q of allQuotes) {
      const cat = q.vehicle_category || "Cab";
      const cur = byCategoryMap.get(cat) || { category: cat, submitted: 0, won: 0 };
      cur.submitted += 1;
      if (q.status === "accepted") cur.won += 1;
      byCategoryMap.set(cat, cur);
    }

    return NextResponse.json({
      success: true,
      submitted,
      won,
      pending,
      declined,
      win_rate_pct: winRatePct,
      by_category: Array.from(byCategoryMap.values()).sort((a, b) => b.submitted - a.submitted),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to compute win-rate analytics" },
      { status: 500 }
    );
  }
}
