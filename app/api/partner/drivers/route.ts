import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

function computeExpiryInfo(expiryDate?: string | null) {
  if (!expiryDate) {
    return { expiry_status: "unset", days_left: null as number | null };
  }
  const target = new Date(`${expiryDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) {
    return { expiry_status: "unset", days_left: null as number | null };
  }
  const diffDays = Math.ceil((target.getTime() - Date.now()) / 86400000);
  if (diffDays < 0) return { expiry_status: "expired", days_left: diffDays };
  if (diffDays <= 30) return { expiry_status: "expiring_soon", days_left: diffDays };
  return { expiry_status: "valid", days_left: diffDays };
}

function enrichDriver(row: any) {
  return {
    id: row.id,
    operator_id: row.operator_id,
    full_name: row.full_name,
    phone: row.phone,
    dl_number: row.dl_number,
    dl_expiry: row.dl_expiry || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ...computeExpiryInfo(row.dl_expiry),
  };
}

function validateDriverPayload(body: any) {
  const errors: string[] = [];
  const full_name = String(body?.full_name ?? body?.name ?? "").trim();
  const phone = String(body?.phone ?? "").trim();
  const dl_number = String(body?.dl_number ?? body?.license_no ?? "").trim().toUpperCase();
  const rawExpiry = body?.dl_expiry ?? body?.license_expiry ?? "";
  const dl_expiry = rawExpiry ? String(rawExpiry).trim() : null;

  if (full_name.length < 2) {
    errors.push("Driver full name must be at least 2 characters.");
  }
  const digitsOnly = phone.replace(/[^0-9]/g, "");
  if (digitsOnly.length < 10 || digitsOnly.length > 15) {
    errors.push("Phone number must contain 10 to 15 digits.");
  }
  if (dl_number.length < 5) {
    errors.push("Driving licence (DL) number must be at least 5 characters.");
  }
  if (dl_expiry && !/^\d{4}-\d{2}-\d{2}$/.test(dl_expiry)) {
    errors.push("DL expiry date must use YYYY-MM-DD format.");
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { full_name, phone, dl_number, dl_expiry },
  };
}

async function authenticatePartner(req: Request) {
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

  const { data: profile } = await serverSupabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role || user.user_metadata?.role || "traveller";
  return { authorized: true, user, role };
}

function handleDbError(error: any, fallbackMessage: string) {
  const isMissingTable = error?.code === "PGRST205" || error?.code === "42P01";
  if (error?.code === "23505") {
    return NextResponse.json(
      { error: "A driver with this DL number is already saved in your roster." },
      { status: 409 }
    );
  }
  return NextResponse.json(
    {
      error: isMissingTable
        ? "Partner drivers table not migrated yet. Apply supabase/migrations/20261226_partner_drivers.sql."
        : `${fallbackMessage}: ${error?.message || "Database error"}`,
      code: error?.code || null,
      migration_required: isMissingTable,
    },
    { status: 503 }
  );
}

/**
 * GET /api/partner/drivers
 * Returns the authenticated partner's saved drivers (or ?operator_id=... for admins).
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Partner drivers unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { searchParams } = new URL(req.url);
    const requestedOperatorId = searchParams.get("operator_id");
    let targetOperatorId = auth.user.id;

    if (requestedOperatorId && requestedOperatorId !== auth.user.id) {
      if (auth.role !== "admin") {
        return NextResponse.json(
          { error: "Forbidden: You can only view your own saved drivers" },
          { status: 403 }
        );
      }
      targetOperatorId = requestedOperatorId;
    }

    const { data, error } = await serverSupabase
      .from("partner_drivers")
      .select("*")
      .eq("operator_id", targetOperatorId)
      .order("created_at", { ascending: false });

    if (error) return handleDbError(error, "Failed to load saved drivers");

    return NextResponse.json({
      success: true,
      operator_id: targetOperatorId,
      data: (data || []).map(enrichDriver),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load saved drivers" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/partner/drivers
 * Creates a new saved driver for the authenticated partner.
 */
export async function POST(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Partner drivers unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    if (auth.role !== "operator" && auth.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Only fleet partner accounts can manage saved drivers" },
        { status: 403 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    if (body?.operator_id && body.operator_id !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: Cannot create drivers for another operator" },
        { status: 403 }
      );
    }

    const validation = validateDriverPayload(body);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.errors.join("; "), validation_errors: validation.errors },
        { status: 400 }
      );
    }

    const { data, error } = await serverSupabase
      .from("partner_drivers")
      .insert([{ operator_id: auth.user.id, ...validation.sanitized }])
      .select("*")
      .single();

    if (error) return handleDbError(error, "Failed to save driver");

    return NextResponse.json({ success: true, data: enrichDriver(data) }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to save driver" },
      { status: 500 }
    );
  }
}

/**
 * PATCH / PUT /api/partner/drivers
 * Updates an existing saved driver owned by the authenticated partner.
 */
export async function PATCH(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Partner drivers unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    if (auth.role !== "operator" && auth.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Only fleet partner accounts can update saved drivers" },
        { status: 403 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Missing required field: id" }, { status: 400 });
    }

    const validation = validateDriverPayload(body);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.errors.join("; "), validation_errors: validation.errors },
        { status: 400 }
      );
    }

    const { data: existing, error: findErr } = await serverSupabase
      .from("partner_drivers")
      .select("id, operator_id")
      .eq("id", id)
      .maybeSingle();

    if (findErr) return handleDbError(findErr, "Failed to look up driver");
    if (!existing) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }
    if (existing.operator_id !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: You can only update your own saved drivers" },
        { status: 403 }
      );
    }

    const { data: updated, error: updateErr } = await serverSupabase
      .from("partner_drivers")
      .update(validation.sanitized)
      .eq("id", id)
      .eq("operator_id", auth.user.id)
      .select("*")
      .single();

    if (updateErr) return handleDbError(updateErr, "Failed to update driver");

    return NextResponse.json({ success: true, data: enrichDriver(updated) });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update driver" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  return PATCH(req);
}

/**
 * DELETE /api/partner/drivers?id=<uuid>
 * Deletes a saved driver owned by the authenticated partner.
 */
export async function DELETE(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Partner drivers unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authenticatePartner(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "Missing required query parameter: id" },
        { status: 400 }
      );
    }

    const { data: existing, error: findErr } = await serverSupabase
      .from("partner_drivers")
      .select("id, operator_id")
      .eq("id", id)
      .maybeSingle();

    if (findErr) return handleDbError(findErr, "Failed to look up driver");
    if (!existing) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }
    if (existing.operator_id !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: You can only delete your own saved drivers" },
        { status: 403 }
      );
    }

    const { error: delErr } = await serverSupabase
      .from("partner_drivers")
      .delete()
      .eq("id", id)
      .eq("operator_id", auth.user.id);

    if (delErr) return handleDbError(delErr, "Failed to delete driver");

    return NextResponse.json({ success: true, deleted_id: id });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete saved driver" },
      { status: 500 }
    );
  }
}
