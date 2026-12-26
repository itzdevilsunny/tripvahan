import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const MAX_AVATAR_LEN = 600_000; // ~400 KB binary encoded as base64 data URL

function getAuthClient(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function getBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

export async function GET(request: NextRequest) {
  const token = getBearerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const client = getAuthClient(token);
  if (!client) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { data: userData, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userData?.user) {
    return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
  }

  const { data, error } = await client
    .from("profiles")
    .select("id, full_name, email, phone, avatar_data_url, saved_address, saved_lat, saved_lng")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (error) {
    // Gracefully report when optional columns migration hasn't been applied yet
    return NextResponse.json(
      { error: "Profile sync unavailable until 20261230_profile_extras.sql is applied.", code: error.code },
      { status: 501 }
    );
  }

  return NextResponse.json({ profile: data });
}

export async function PATCH(request: NextRequest) {
  const token = getBearerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const client = getAuthClient(token);
  if (!client) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { data: userData, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userData?.user) {
    return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (typeof body.phone === "string") {
    updates.phone = body.phone.trim().slice(0, 32) || null;
  }
  if (typeof body.saved_address === "string") {
    updates.saved_address = body.saved_address.trim().slice(0, 300) || null;
  }
  if (body.saved_lat === null || (typeof body.saved_lat === "number" && Number.isFinite(body.saved_lat))) {
    updates.saved_lat = body.saved_lat;
  }
  if (body.saved_lng === null || (typeof body.saved_lng === "number" && Number.isFinite(body.saved_lng))) {
    updates.saved_lng = body.saved_lng;
  }
  if (body.avatar_data_url === null || body.avatar_data_url === "") {
    updates.avatar_data_url = null;
  } else if (typeof body.avatar_data_url === "string") {
    if (!body.avatar_data_url.startsWith("data:image/") || body.avatar_data_url.length > MAX_AVATAR_LEN) {
      return NextResponse.json(
        { error: "Profile image must be a valid image under 400 KB." },
        { status: 400 }
      );
    }
    updates.avatar_data_url = body.avatar_data_url;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid profile fields provided." }, { status: 400 });
  }

  const { data, error } = await client
    .from("profiles")
    .update(updates)
    .eq("id", userData.user.id)
    .select("id, phone, avatar_data_url, saved_address, saved_lat, saved_lng")
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to update profile." },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: data });
}
