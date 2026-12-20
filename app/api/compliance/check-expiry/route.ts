import crypto from "crypto";
import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { emitAdminNotifications, emitNotification } from "@/lib/notificationsServer";
import { computeSuspensionTargets, evaluateDocumentExpiry } from "@/lib/documentExpiry";

function isValidCronSecret(headerValue: string | null): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || !headerValue) return false;
  const provided = headerValue.startsWith("Bearer ") ? headerValue.slice(7).trim() : headerValue.trim();
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function authorizeComplianceRunner(req: Request) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const cronHeader = req.headers.get("x-cron-secret");

  if (isValidCronSecret(cronHeader) || isValidCronSecret(authHeader)) {
    return { ok: true as const, scope: "all" as const, operatorId: null };
  }

  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return { ok: false as const, status: 401, error: "Unauthorized: Missing authentication token or CRON_SECRET" };
  }

  const {
    data: { user },
    error,
  } = await serverSupabase.auth.getUser(token);

  if (error || !user) {
    return { ok: false as const, status: 401, error: "Unauthorized: Invalid or expired session" };
  }

  const { data: profile } = await serverSupabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role === "admin") {
    return { ok: true as const, scope: "all" as const, operatorId: null };
  }
  if (profile?.role === "operator" || profile?.role === "both") {
    return { ok: true as const, scope: "operator" as const, operatorId: user.id };
  }

  return {
    ok: false as const,
    status: 403,
    error: "Forbidden: Only admins, operators, or authorized cron jobs can run compliance expiry checks.",
  };
}

/**
 * POST /api/compliance/check-expiry
 * Scans operator_documents for 30d/7d/expired windows, deduplicates alerts via *_sent_at
 * timestamps, suspends/restores vehicle bidding eligibility, and notifies operators & admins.
 */
export async function POST(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Compliance check unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const auth = await authorizeComplianceRunner(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    let docQuery = serverSupabase.from("operator_documents").select("*");
    if (auth.scope === "operator" && auth.operatorId) {
      docQuery = docQuery.eq("operator_id", auth.operatorId);
    }
    const { data: docs, error: docErr } = await docQuery;

    if (docErr) {
      const isMissing = docErr.code === "PGRST205" || docErr.code === "42P01" || docErr.code === "42703";
      return NextResponse.json(
        {
          error: isMissing
            ? "Compliance expiry schema not migrated yet. Apply supabase/migrations/20261224_document_expiry_bidding_suspension.sql."
            : `Database error reading operator_documents: ${docErr.message}`,
          code: docErr.code || null,
        },
        { status: 503 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const evaluations = (docs || []).map((doc) => evaluateDocumentExpiry(doc, now));

    let alertsSent = 0;
    let expiring30d = 0;
    let expiring7d = 0;
    let expiredCount = 0;

    for (const ev of evaluations) {
      if (ev.alert_window === "30d") expiring30d += 1;
      if (ev.alert_window === "7d") expiring7d += 1;
      if (ev.alert_window === "expired") expiredCount += 1;

      const updateFields: Record<string, any> = { compliance_status: ev.compliance_status };
      if (ev.should_alert && ev.alert_field) {
        updateFields[ev.alert_field] = nowIso;
      }

      await serverSupabase.from("operator_documents").update(updateFields).eq("id", ev.id);

      if (ev.should_alert) {
        alertsSent += 1;
        const label =
          ev.alert_window === "expired"
            ? `${ev.title} has expired`
            : `${ev.title} expires in ${ev.days_remaining} day(s)`;

        await emitNotification({
          recipient_user_id: ev.operator_id,
          recipient_role: "operator",
          title: ev.alert_window === "expired" ? "Compliance Document Expired" : "Document Expiring Soon",
          message:
            ev.alert_window === "expired"
              ? `${label}. Affected fleet vehicles are suspended from bidding until renewed.`
              : `${label}. Upload a renewed certificate to avoid fleet bidding suspension.`,
          event_type: ev.alert_window === "expired" ? "document_expired" : "document_expiring",
          entity_type: "operator_document",
          entity_id: ev.id,
        });

        await emitAdminNotifications({
          title: ev.alert_window === "expired" ? "Operator Document Expired" : "Operator Document Expiring",
          message: `${label} (operator: ${ev.operator_id}).`,
          event_type: ev.alert_window === "expired" ? "document_expired" : "document_expiring",
          entity_type: "operator_document",
          entity_id: ev.id,
        });
      }
    }

    // Evaluate and apply vehicle bidding suspension / restoration
    const { suspendedVehicleReasons, suspendedOperatorReasons } = computeSuspensionTargets(evaluations);

    let vehQuery = serverSupabase.from("vehicles").select("id, operator_id, bidding_suspended");
    if (auth.scope === "operator" && auth.operatorId) {
      vehQuery = vehQuery.eq("operator_id", auth.operatorId);
    }
    const { data: vehicles, error: vehErr } = await vehQuery;
    if (vehErr) {
      return NextResponse.json(
        { error: `Failed to evaluate vehicles: ${vehErr.message}`, code: vehErr.code || null },
        { status: 503 }
      );
    }

    let vehiclesSuspended = 0;
    let vehiclesRestored = 0;

    for (const v of vehicles || []) {
      const reasons = [
        ...(suspendedVehicleReasons.get(v.id) || []),
        ...(suspendedOperatorReasons.get(v.operator_id) || []),
      ];
      const shouldSuspend = reasons.length > 0;

      if (shouldSuspend && !v.bidding_suspended) {
        await serverSupabase
          .from("vehicles")
          .update({
            bidding_suspended: true,
            suspension_reason: Array.from(new Set(reasons)).join("; "),
            suspended_at: nowIso,
          })
          .eq("id", v.id);
        vehiclesSuspended += 1;
      } else if (!shouldSuspend && v.bidding_suspended) {
        await serverSupabase
          .from("vehicles")
          .update({
            bidding_suspended: false,
            suspension_reason: null,
            suspended_at: null,
          })
          .eq("id", v.id);
        vehiclesRestored += 1;
      }
    }

    return NextResponse.json({
      success: true,
      scanned_documents: evaluations.length,
      expiring_30d: expiring30d,
      expiring_7d: expiring7d,
      expired: expiredCount,
      alerts_sent: alertsSent,
      vehicles_suspended: vehiclesSuspended,
      vehicles_restored: vehiclesRestored,
      checked_at: nowIso,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to execute compliance expiry check" },
      { status: 500 }
    );
  }
}
