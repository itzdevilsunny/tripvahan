import { createClient } from "@supabase/supabase-js";

const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
const configuredAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";

export const isSupabaseConfigured = Boolean(configuredUrl && configuredAnonKey);

const supabaseUrl = configuredUrl || "https://unconfigured.supabase.invalid";
const supabaseAnonKey = configuredAnonKey || "unconfigured-supabase-anon-key";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
