import { NextResponse } from "next/server";
import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";

export async function GET(req: Request) {
  try {
    if (!isServerSupabaseConfigured) {
      return NextResponse.json(
        { error: "Storage service unavailable: Supabase server credentials are not configured" },
        { status: 503 }
      );
    }

    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: Missing authentication token" },
        { status: 401 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await serverSupabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid or expired session" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get("document_id");

    if (!documentId) {
      return NextResponse.json(
        { error: "Malformed request: document_id query parameter is required" },
        { status: 400 }
      );
    }

    // 1. Fetch document metadata from database
    const { data: docRecord, error: docError } = await serverSupabase
      .from("operator_documents")
      .select("*")
      .eq("id", documentId)
      .maybeSingle();

    if (docError) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to retrieve document metadata (${docError.message})` },
        { status: 503 }
      );
    }

    if (!docRecord) {
      return NextResponse.json({ error: "Document record not found" }, { status: 404 });
    }

    // 2. Fetch user profile to check role
    const { data: profile, error: profileError } = await serverSupabase
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      return NextResponse.json(
        { error: `Database unavailable: Failed to verify caller role (${profileError.message})` },
        { status: 503 }
      );
    }

    const isOwner = docRecord.operator_id === user.id;
    const isAdmin = profile?.role === "admin";

    // 3. Strict Authorization: Only the owning operator or a platform admin can download the document
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to view or download this private operator document" },
        { status: 403 }
      );
    }

    // 4. Generate short-lived (60s) signed URL from private Supabase Storage
    const { data: signedData, error: signedErr } = await serverSupabase.storage
      .from("operator-documents")
      .createSignedUrl(docRecord.file_path, 60);

    if (signedErr || !signedData?.signedUrl) {
      return NextResponse.json(
        {
          error: "Storage signing failed: Unable to generate short-lived signed download URL",
          details: signedErr?.message || "No signed URL returned by storage provider",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      document_id: documentId,
      signed_url: signedData.signedUrl,
      expires_in: 60,
      private_storage: true,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to generate signed download URL" },
      { status: 500 }
    );
  }
}
