import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

const BUCKET = "odometer-photos";
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

async function authorizeOperatorForBooking(req: Request, bookingId: string) {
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
    .select("id, quotation_id")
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

  const isOperator = Boolean(operatorId && operatorId === user.id);
  const isAdmin = profile?.role === "admin";
  if (!isOperator && !isAdmin) {
    return {
      ok: false as const,
      status: 403,
      error: "Forbidden: Only the assigned fleet partner or an admin can upload odometer photos",
    };
  }

  return { ok: true as const, user };
}

/**
 * POST /api/bookings/[id]/odometer-photo
 * Accepts multipart/form-data: `stage` ("start" | "end") and `file` (JPEG/PNG/WEBP <= 5MB).
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Odometer upload unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const auth = await authorizeOperatorForBooking(req, id);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const formData = await req.formData();
    const stageRaw = String(formData.get("stage") || "").toLowerCase();
    if (stageRaw !== "start" && stageRaw !== "end") {
      return NextResponse.json(
        { error: "Invalid stage: must be 'start' or 'end'" },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing image file" }, { status: 400 });
    }

    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Allowed: JPEG, PNG, WEBP." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }

    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const storagePath = `${id}/${stageRaw}-${Date.now()}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: uploadErr } = await serverSupabase.storage
      .from(BUCKET)
      .upload(storagePath, bytes, {
        contentType: file.type,
        upsert: true,
      });

    if (uploadErr) {
      const msg = uploadErr.message || "Storage upload failed";
      const missingBucket = msg.toLowerCase().includes("bucket") || msg.toLowerCase().includes("not found");
      return NextResponse.json(
        {
          error: missingBucket
            ? "Odometer storage bucket 'odometer-photos' not migrated yet. Apply supabase/migrations/20261231_batch1_odometer_and_expenses.sql."
            : msg,
        },
        { status: 503 }
      );
    }

    const {
      data: { publicUrl },
    } = serverSupabase.storage.from(BUCKET).getPublicUrl(storagePath);

    const column =
      stageRaw === "start" ? "odometer_start_photo_url" : "odometer_end_photo_url";

    const { error: updErr } = await serverSupabase
      .from("trip_sheets")
      .update({
        [column]: publicUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("booking_id", id);

    if (updErr) {
      return NextResponse.json(
        {
          error: `Photo uploaded to storage, but updating trip_sheets failed: ${updErr.message}. Ensure migration 20261231_batch1_odometer_and_expenses.sql is applied.`,
          photo_url: publicUrl,
          storage_path: storagePath,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      stage: stageRaw,
      photo_url: publicUrl,
      storage_path: storagePath,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to upload odometer photo" },
      { status: 500 }
    );
  }
}
