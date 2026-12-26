-- Migration: Add optional cross-device Profile DP & Saved Address fields to public.profiles
-- Safe to run multiple times (IF NOT EXISTS). Existing owner-only RLS policies on public.profiles apply.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_data_url text,
  ADD COLUMN IF NOT EXISTS saved_address text,
  ADD COLUMN IF NOT EXISTS saved_lat double precision,
  ADD COLUMN IF NOT EXISTS saved_lng double precision;

COMMENT ON COLUMN public.profiles.avatar_data_url IS 'Optional base64 data URL (<=400 KB) for user profile photo';
COMMENT ON COLUMN public.profiles.saved_address IS 'Optional human-readable Plus Code + street address from reverse geocoding';
COMMENT ON COLUMN public.profiles.saved_lat IS 'Optional latitude for exact Google Maps pin';
COMMENT ON COLUMN public.profiles.saved_lng IS 'Optional longitude for exact Google Maps pin';
