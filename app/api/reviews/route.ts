import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

/**
 * GET /api/reviews?operator_id=...&vehicle_id=...
 * Returns verified reviews (from completed trips only) and aggregate rating summary.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Reviews unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(req.url);
    const operatorId = searchParams.get("operator_id");
    const vehicleId = searchParams.get("vehicle_id");

    let query = serverSupabase
      .from("trip_reviews")
      .select("id, booking_id, operator_id, vehicle_id, rating, punctuality_rating, vehicle_condition_rating, comment, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (operatorId) query = query.eq("operator_id", operatorId);
    if (vehicleId) query = query.eq("vehicle_id", vehicleId);

    const { data, error } = await query;
    if (error) {
      const isMissingTable = error.code === "PGRST205" || error.code === "42P01";
      return NextResponse.json(
        {
          error: isMissingTable
            ? "Reviews table not migrated yet. Apply supabase/migrations/20261223_verified_post_trip_reviews.sql."
            : `Failed to fetch reviews: ${error.message}`,
          code: error.code || null,
        },
        { status: 503 }
      );
    }

    const rows = data || [];
    const reviewsCount = rows.length;
    const averageRating =
      reviewsCount > 0
        ? Math.round((rows.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewsCount) * 100) / 100
        : 0;

    return NextResponse.json({
      success: true,
      summary: {
        average_rating: averageRating,
        reviews_count: reviewsCount,
      },
      data: rows,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load reviews" }, { status: 500 });
  }
}
