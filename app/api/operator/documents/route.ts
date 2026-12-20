import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { emitAdminNotifications, emitNotification } from "@/lib/notificationsServer";
import { OperatorDocument } from "@/lib/types";

// Allowed document types, MIME types, and maximum size
const ALLOWED_DOC_TYPES = [
  "commercial_rc",
  "tourist_permit",
  "fitness_cert",
  "commercial_insurance",
  "puc_cert",
  "driver_license",
  "other",
] as const;

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

async function authenticateCaller(req: Request) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return { authorized: false, statusCode: 401, error: "Unauthorized: Missing authentication token" };
  }

  const {
    data: { user },
    error: authError,
  } = await serverSupabase.auth.getUser(token);

  if (authError || !user) {
    return { authorized: false, statusCode: 401, error: "Unauthorized: Invalid or expired session" };
  }

  const { data: profile } = await serverSupabase
    .from("profiles")
    .select("id, role, full_name, email, operator_name")
    .eq("id", user.id)
    .maybeSingle();

  return { authorized: true, user, profile };
}

/**
 * GET /api/operator/documents
 * List documents for the authenticated operator, or for a specific operator if caller is admin.
 */
export async function GET(req: Request) {
  try {
    const auth = await authenticateCaller(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { searchParams } = new URL(req.url);
    const requestedOperatorId = searchParams.get("operator_id");

    const isAdmin = auth.profile?.role === "admin";
    const targetOperatorId = isAdmin && requestedOperatorId ? requestedOperatorId : auth.user.id;

    // Travellers are forbidden from querying operator documents
    if (!isAdmin && auth.profile?.role === "traveller") {
      return NextResponse.json(
        { error: "Forbidden: Travellers are not authorized to view operator compliance documents" },
        { status: 403 }
      );
    }

    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Database unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    // Query database table strictly (no ephemeral in-memory fallback)
    const { data: dbDocs, error: dbErr } = await serverSupabase
      .from("operator_documents")
      .select("*")
      .eq("operator_id", targetOperatorId)
      .order("created_at", { ascending: false });

    if (dbErr) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to retrieve operator documents (${dbErr.message})` },
        { status: 503 }
      );
    }

    return NextResponse.json({ success: true, data: dbDocs || [], source: "database" });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to list documents" }, { status: 500 });
  }
}

/**
 * POST /api/operator/documents
 * Secure document submission endpoint for operators.
 */
export async function POST(req: Request) {
  try {
    const auth = await authenticateCaller(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { user, profile } = auth;
    const body = await req.json();

    const {
      doc_type,
      title,
      doc_number,
      issuing_authority,
      file_path,
      file_name,
      file_size,
      mime_type,
      issue_date,
      expiry_date,
      vehicle_id,
    } = body;

    // 1. Authorization: Only operators (or admin submitting on their behalf) can upload documents
    const isOperator = profile?.role === "operator" || profile?.role === "both" || profile?.role === "admin";
    if (!isOperator) {
      return NextResponse.json(
        { error: "Forbidden: Only transport operators are authorized to submit vehicle and compliance documents" },
        { status: 403 }
      );
    }

    // 2. Validate mandatory fields
    if (!doc_type || !title || !file_path || !file_name || !file_size || !mime_type) {
      return NextResponse.json(
        { error: "Missing required document fields (doc_type, title, file_path, file_name, file_size, mime_type)" },
        { status: 400 }
      );
    }

    // 3. Validate doc_type allowlist
    if (!ALLOWED_DOC_TYPES.includes(doc_type)) {
      return NextResponse.json(
        { error: `Invalid doc_type '${doc_type}'. Allowed types: ${ALLOWED_DOC_TYPES.join(", ")}` },
        { status: 400 }
      );
    }

    // 4. Validate MIME type allowlist
    if (!ALLOWED_MIME_TYPES.includes(mime_type)) {
      return NextResponse.json(
        { error: `Unsupported file type '${mime_type}'. Permitted: PDF, JPEG, PNG, WEBP` },
        { status: 400 }
      );
    }

    // 5. Validate File Size (Max 5 MB)
    if (file_size <= 0 || file_size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: `File size (${file_size} bytes) exceeds maximum allowable limit of 5 MB (5,242,880 bytes)` },
        { status: 400 }
      );
    }

    // 6. Security: Path Traversal & Cross-Operator Isolation Guard
    if (file_path.includes("..") || file_path.startsWith("/") || file_path.startsWith("\\")) {
      return NextResponse.json(
        { error: "Invalid file_path: Path traversal characters are strictly prohibited" },
        { status: 400 }
      );
    }

    // Operator can only store objects within their designated directory: <operator_id>/...
    const expectedPrefix = `${user.id}/`;
    if (!file_path.startsWith(expectedPrefix) && profile?.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Storage path must reside within your authorized operator directory" },
        { status: 403 }
      );
    }

    // 7. Expiry Date Validation
    if (expiry_date) {
      const expiry = new Date(expiry_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (expiry < today) {
        return NextResponse.json(
          { error: `Document has already expired on ${expiry_date}. Active commercial documents must be unexpired.` },
          { status: 400 }
        );
      }
    }

    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Database unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    // 8. Prevent duplicate active pending/approved documents of the same category in DB
    const { data: existingDocs, error: conflictErr } = await serverSupabase
      .from("operator_documents")
      .select("id, status")
      .eq("operator_id", user.id)
      .eq("doc_type", doc_type)
      .in("status", ["approved", "pending"])
      .limit(1);

    if (conflictErr) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to verify existing documents (${conflictErr.message})` },
        { status: 503 }
      );
    }

    if (existingDocs && existingDocs.length > 0) {
      return NextResponse.json(
        {
          error: `An active or pending ${title} already exists (${existingDocs[0].id}). Resubmission is permitted once reviewed or rejected.`,
        },
        { status: 409 }
      );
    }

    const docId = `doc_${user.id.slice(0, 8)}_${doc_type}_${Date.now()}`;
    const newDoc: OperatorDocument = {
      id: docId,
      operator_id: user.id,
      vehicle_id: vehicle_id || null,
      doc_type,
      title,
      doc_number: doc_number || null,
      issuing_authority: issuing_authority || null,
      file_path,
      file_name,
      file_size,
      mime_type,
      status: "pending",
      issue_date: issue_date || null,
      expiry_date: expiry_date || null,
      reviewed_by: null,
      reviewer_name: null,
      reviewed_at: null,
      rejection_reason: null,
      reviewer_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: inserted, error: dbErr } = await serverSupabase
      .from("operator_documents")
      .insert([newDoc])
      .select()
      .single();

    if (dbErr) {
      if (dbErr.code === "23505" || dbErr.message?.includes("unique_active_operator_doc")) {
        return NextResponse.json(
          { error: `An active document for category '${doc_type}' already exists in database.` },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: `Database unavailable: Failed to save document record (${dbErr.message})` },
        { status: 503 }
      );
    }

    await emitAdminNotifications({
      title: "New Operator Document Submitted",
      message: `${profile?.operator_name || profile?.full_name || "An operator"} uploaded ${title} for compliance review.`,
      event_type: "document_submitted",
      entity_type: "operator_document",
      entity_id: inserted.id,
    });

    return NextResponse.json({ success: true, data: inserted, database_synced: true }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to process document upload" }, { status: 500 });
  }
}

/**
 * PATCH /api/operator/documents
 * Administrator review of operator documents (Approve or Reject with reason).
 */
export async function PATCH(req: Request) {
  try {
    const auth = await authenticateCaller(req);
    if (!auth.authorized || !auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.statusCode || 401 });
    }

    const { user, profile } = auth;
    if (profile?.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Platform administrator privileges required to review documents" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, status, reason, notes } = body;

    if (!id || !status || !["approved", "rejected"].includes(status)) {
      return NextResponse.json(
        { error: "document ID and valid status ('approved' | 'rejected') are required" },
        { status: 400 }
      );
    }

    if (status === "rejected" && (!reason || reason.trim() === "")) {
      return NextResponse.json(
        { error: "A specific rejection reason is mandatory when declining an operator document" },
        { status: 400 }
      );
    }

    // ATOMIC TRANSACTION: Execute PostgreSQL stored procedure public.review_operator_document_transaction(...)
    const { data: rpcData, error: rpcError } = await serverSupabase.rpc("review_operator_document_transaction", {
      p_document_id: id,
      p_status: status,
      p_reason: status === "rejected" ? reason : null,
      p_notes: notes || null,
      p_caller_id: user.id,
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
        { error: `Document review transaction failed: ${rpcError.message}`, code: rpcError.code },
        { status: 422 }
      );
    }

    if (!rpcData) {
      return NextResponse.json(
        { error: "Document review transaction returned no data" },
        { status: 500 }
      );
    }

    // Best-effort notification to the owning operator
    try {
      const { data: docOwner } = await serverSupabase
        .from("operator_documents")
        .select("operator_id, title")
        .eq("id", id)
        .maybeSingle();

      if (docOwner?.operator_id) {
        await emitNotification({
          recipient_user_id: docOwner.operator_id,
          recipient_role: "operator",
          title: status === "approved" ? "Document Approved" : "Document Rejected",
          message:
            status === "approved"
              ? `Your ${docOwner.title || "compliance document"} has been approved.`
              : `Your ${docOwner.title || "compliance document"} was rejected: ${reason}`,
          event_type: status === "approved" ? "document_approved" : "document_rejected",
          entity_type: "operator_document",
          entity_id: id,
        });
      }
    } catch {
      // non-blocking
    }

    return NextResponse.json({
      success: true,
      data: rpcData,
      message: `Document ${status === "approved" ? "approved" : "rejected"} successfully`,
      transaction_guaranteed: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to review document" }, { status: 500 });
  }
}
