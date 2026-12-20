import { NextResponse } from "next/server";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || null;

    if (!isSupabaseConfigured) {
      return NextResponse.json(
        {
          status: "unconfigured",
          supabaseUrl,
          hasTables: false,
          error: {
            message: "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
            code: "ENV_MISSING",
          },
          message: "Supabase environment variables are not configured.",
        },
        { status: 503 }
      );
    }

    const { error: tripError } = await supabase
      .from("trip_requests")
      .select("id")
      .limit(1);

    const hasTables = !tripError;

    if (tripError) {
      const isMissingTable = tripError.code === "PGRST205";
      return NextResponse.json(
        {
          status: isMissingTable ? "online" : "offline",
          supabaseUrl,
          hasTables: false,
          error: { message: tripError.message, code: tripError.code || null },
          message: isMissingTable
            ? "Supabase connected. Run schema.sql in Supabase SQL editor to create live cloud tables."
            : "Failed to reach Supabase PostgreSQL database.",
        },
        { status: isMissingTable ? 200 : 503 }
      );
    }

    return NextResponse.json({
      status: "online",
      supabaseUrl,
      hasTables,
      error: null,
      message: "Connected to Supabase PostgreSQL database tables!",
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "error", message: error.message },
      { status: 500 }
    );
  }
}
