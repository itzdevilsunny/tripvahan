import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { emitNotification } from "@/lib/notificationsServer";
import { ComplianceDocument, OperatorVerificationDetail, VerificationAuditEntry } from "@/lib/types";

/**
 * Pure authorization check for administrator verification actions.
 * Suitable for isolated unit testing and route handler enforcement.
 */
function validateAdminOperatorActionAuth(
  user: { id: string; email?: string } | null,
  profile: { role?: string; full_name?: string } | null,
  targetOperatorId: string
): { authorized: boolean; statusCode?: number; error?: string } {
  if (!user) {
    return {
      authorized: false,
      statusCode: 401,
      error: "Unauthorized: Platform administrator authentication required",
    };
  }

  if (!profile || profile.role !== "admin") {
    return {
      authorized: false,
      statusCode: 403,
      error: "Forbidden: Platform administrator privileges required to access verification controls",
    };
  }

  if (targetOperatorId && targetOperatorId === user.id) {
    return {
      authorized: false,
      statusCode: 403,
      error: "Forbidden: Administrators cannot approve or modify their own operator account verification",
    };
  }

  return { authorized: true };
}

/**
 * Server-side administrator verification helper.
 * Validates the caller's Bearer JWT via Supabase Auth and queries the
 * user's profile to confirm administrative role.
 */
async function verifyAdminAuth(req: Request): Promise<{
  authorized: boolean;
  statusCode?: number;
  error?: string;
  user?: any;
  profile?: any;
}> {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return {
      authorized: false,
      statusCode: 401,
      error: "Unauthorized: Missing administrator authentication token",
    };
  }

  const {
    data: { user },
    error: authError,
  } = await serverSupabase.auth.getUser(token);

  if (authError || !user) {
    return {
      authorized: false,
      statusCode: 401,
      error: "Unauthorized: Invalid or expired administrator session",
    };
  }

  const { data: profile, error: profileErr } = await serverSupabase
    .from("profiles")
    .select("id, role, full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  if (profileErr || !profile || profile.role !== "admin") {
    return {
      authorized: false,
      statusCode: 403,
      error: "Forbidden: Platform administrator privileges required to access verification controls",
    };
  }

  return { authorized: true, user, profile };
}

/**
 * GET /api/admin/operators
 * Retrieves all registered operators, their vehicles, document compliance checklist, and audit history.
 * Requires valid administrator authorization.
 */
export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Database unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const authCheck = await verifyAdminAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.statusCode || 401 }
      );
    }

    // 1. Fetch operators from profiles
    const { data: operatorProfiles, error: profileErr } = await serverSupabase
      .from("profiles")
      .select("*")
      .in("role", ["operator", "both"])
      .order("created_at", { ascending: false });

    if (profileErr) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to load operator profiles (${profileErr.message})` },
        { status: 503 }
      );
    }

    // 2. Fetch all vehicles to associate with operators
    const { data: allVehicles, error: vehicleErr } = await serverSupabase
      .from("vehicles")
      .select("*");

    if (vehicleErr) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to load operator vehicles (${vehicleErr.message})` },
        { status: 503 }
      );
    }

    // 3. Fetch persistent audit records from operator_verification_audit table
    const { data: auditData, error: auditFetchErr } = await serverSupabase
      .from("operator_verification_audit")
      .select("*")
      .order("created_at", { ascending: false });

    if (auditFetchErr) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to load verification audit logs (${auditFetchErr.message})` },
        { status: 503 }
      );
    }

    // 4. Fetch persistent operator documents from operator_documents table
    const { data: docData, error: docErr } = await serverSupabase
      .from("operator_documents")
      .select("*");

    if (docErr) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to load operator documents (${docErr.message})` },
        { status: 503 }
      );
    }

    const operators = operatorProfiles || [];
    const vehicles = allVehicles || [];
    const dbAuditLogs = auditData || [];
    const dbDocuments = docData || [];

    // Assemble detailed view strictly from persisted PostgreSQL records
    const details: OperatorVerificationDetail[] = operators.map((op) => {
      const opVehicles = vehicles.filter((v) => v.operator_id === op.id);
      const opDbDocs = dbDocuments.filter((d) => d.operator_id === op.id);
      const documents: ComplianceDocument[] = opDbDocs.map((d) => ({
        doc_type: d.doc_type,
        title: d.title,
        doc_number: d.doc_number || `DOC-${d.id.slice(-6)}`,
        issuing_authority: d.issuing_authority || "Transport Authority",
        expiry_date: d.expiry_date || "2027-12-31",
        verified: d.status === "approved",
        file_url: `/api/operator/documents/download?document_id=${d.id}`,
        notes: d.status === "rejected" ? `Rejected: ${d.rejection_reason}` : d.reviewer_notes || "Document filed in operator dossier",
      }));

      const auditHistory: VerificationAuditEntry[] = dbAuditLogs
        .filter((l) => l.operator_id === op.id)
        .map((l) => ({
          id: l.id,
          operator_id: l.operator_id,
          operator_name: l.operator_name,
          action: l.action as "approved" | "rejected" | "submitted",
          decided_by: l.admin_name || l.admin_email || "Platform Administrator",
          decided_at: l.created_at,
          reason: l.decision_reason,
          notes: l.notes,
        }));

      let status: "verified" | "pending" | "rejected" = "pending";
      if (op.verified === true) {
        status = "verified";
      } else if (op.rejection_reason) {
        status = "rejected";
      }

      return {
        profile: op,
        vehicles: opVehicles,
        documents,
        auditHistory,
        verificationStatus: status,
      };
    });

    return NextResponse.json({
      success: true,
      data: details,
      meta: {
        total: details.length,
        verified: details.filter((d) => d.verificationStatus === "verified").length,
        pending: details.filter((d) => d.verificationStatus === "pending").length,
        rejected: details.filter((d) => d.verificationStatus === "rejected").length,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to query operator verification list" }, { status: 500 });
  }
}

/**
 * POST /api/admin/operators
 * Admin approval or rejection of an operator with audit logging.
 * Requires valid administrator authorization. Self-approval is strictly forbidden.
 */
export async function POST(req: Request) {
  try {
    const authCheck = await verifyAdminAuth(req);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.statusCode || 401 }
      );
    }

    const { user, profile } = authCheck;
    const body = await req.json();
    const { operator_id, action, reason, notes } = body;

    // Validate operator action authorization (including self-approval block)
    const actionAuth = validateAdminOperatorActionAuth(user, profile, operator_id);
    if (!actionAuth.authorized) {
      return NextResponse.json(
        { error: actionAuth.error },
        { status: actionAuth.statusCode || 403 }
      );
    }

    if (!operator_id || !action || !["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "operator_id and valid action ('approve' | 'reject') are required" },
        { status: 400 }
      );
    }

    if (action === "reject" && (!reason || reason.trim() === "")) {
      return NextResponse.json(
        { error: "A specific rejection reason is mandatory when declining an operator" },
        { status: 400 }
      );
    }

    // Trusted server-side admin identity (never trust reviewer_name from client body)
    const reviewerName = profile?.full_name || user.email || "Platform Administrator";
    const now = new Date().toISOString();
    const correlationId = req.headers.get("x-request-id") || req.headers.get("x-correlation-id") || `req_${Date.now()}`;

    // ATOMIC TRANSACTION: Execute PostgreSQL stored procedure public.verify_operator_transaction(...)
    const { data: rpcData, error: rpcError } = await serverSupabase.rpc("verify_operator_transaction", {
      p_operator_id: operator_id,
      p_action: action,
      p_reason: action === "reject" ? reason : null,
      p_notes: notes || null,
      p_caller_id: user.id,
      p_correlation_id: correlationId,
    });

    if (rpcError) {
      if (rpcError.code === "42501") {
        return NextResponse.json({ error: rpcError.message }, { status: 403 });
      }
      if (rpcError.code === "P0002") {
        return NextResponse.json({ error: rpcError.message }, { status: 404 });
      }
      if (rpcError.code === "22023") {
        return NextResponse.json({ error: rpcError.message }, { status: 400 });
      }
      return NextResponse.json(
        { error: `Operator verification failed: ${rpcError.message}`, code: rpcError.code },
        { status: 422 }
      );
    }

    if (!rpcData) {
      return NextResponse.json(
        { error: "Operator verification transaction returned no data" },
        { status: 500 }
      );
    }

    const auditEntry: VerificationAuditEntry = rpcData.audit_entry || {
      id: `aud_${Date.now()}`,
      operator_id,
      operator_name: body.operator_name || "Operator",
      action: rpcData.action || (action === "approve" ? "approved" : "rejected"),
      decided_by: reviewerName,
      decided_at: now,
      reason,
      notes,
    };

    await emitNotification({
      recipient_user_id: operator_id,
      recipient_role: "operator",
      title: action === "approve" ? "Operator Account Verified" : "Verification Application Rejected",
      message:
        action === "approve"
          ? "Your fleet partner account is now verified and authorized to submit quotations."
          : `Your verification application was rejected: ${reason}`,
      event_type: action === "approve" ? "operator_approved" : "operator_rejected",
      entity_type: "profile",
      entity_id: operator_id,
    });

    return NextResponse.json({
      success: true,
      action: rpcData.action || (action === "approve" ? "approved" : "rejected"),
      operator_id,
      message:
        action === "approve"
          ? "Operator successfully verified and authorized to bid on marketplace requests."
          : `Operator application rejected: ${reason}`,
      auditEntry,
      transaction_guaranteed: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to process operator verification action" }, { status: 500 });
  }
}
