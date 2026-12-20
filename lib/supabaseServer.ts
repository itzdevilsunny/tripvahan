import { createClient } from "@supabase/supabase-js";

const configuredUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  process.env.STAGING_SUPABASE_URL?.trim() ||
  "";
const configuredKey =
  process.env.SUPABASE_SECRET_KEY?.trim() ||
  process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.STAGING_SUPABASE_ANON_KEY?.trim() ||
  "";

export const isServerSupabaseConfigured = Boolean(configuredUrl && configuredKey);

const supabaseUrl = configuredUrl || "https://unconfigured.supabase.invalid";
const serviceKey = configuredKey || "unconfigured-supabase-service-key";

/**
 * Privileged server-side Supabase client for Next.js API routes.
 * Uses service role secret key when available to execute atomic database
 * procedures (confirm_booking_transaction, cancel_booking_transaction, etc.)
 * with verified caller context.
 */
export const serverSupabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
