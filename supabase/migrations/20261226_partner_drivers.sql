-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- SUPABASE-BACKED PARTNER SAVED DRIVER ROSTER
-- File: supabase/migrations/20261226_partner_drivers.sql
-- Safe to run idempotently in Supabase SQL Editor (Staging & Production)
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.partner_drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    phone TEXT NOT NULL CHECK (char_length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 10),
    dl_number TEXT NOT NULL CHECK (char_length(trim(dl_number)) >= 5),
    dl_expiry DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast operator lookups
CREATE INDEX IF NOT EXISTS idx_partner_drivers_operator_id
    ON public.partner_drivers(operator_id);

-- Avoid duplicate DL entries under the same operator
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_drivers_operator_dl
    ON public.partner_drivers(operator_id, upper(dl_number));

-- updated_at auto-maintenance trigger
CREATE OR REPLACE FUNCTION public.set_partner_drivers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_partner_drivers_updated_at ON public.partner_drivers;
CREATE TRIGGER trg_partner_drivers_updated_at
    BEFORE UPDATE ON public.partner_drivers
    FOR EACH ROW
    EXECUTE FUNCTION public.set_partner_drivers_updated_at();

-- Enable Row-Level Security (RLS)
ALTER TABLE public.partner_drivers ENABLE ROW LEVEL SECURITY;

-- Partners can read their own drivers; Admins can read all
DROP POLICY IF EXISTS "partner_drivers_select_own_or_admin" ON public.partner_drivers;
CREATE POLICY "partner_drivers_select_own_or_admin"
    ON public.partner_drivers
    FOR SELECT
    USING (
        operator_id = auth.uid()::text
        OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    );

-- Partners can insert their own drivers only
DROP POLICY IF EXISTS "partner_drivers_insert_own" ON public.partner_drivers;
CREATE POLICY "partner_drivers_insert_own"
    ON public.partner_drivers
    FOR INSERT
    WITH CHECK (operator_id = auth.uid()::text);

-- Partners can update their own drivers only
DROP POLICY IF EXISTS "partner_drivers_update_own" ON public.partner_drivers;
CREATE POLICY "partner_drivers_update_own"
    ON public.partner_drivers
    FOR UPDATE
    USING (operator_id = auth.uid()::text)
    WITH CHECK (operator_id = auth.uid()::text);

-- Partners can delete their own drivers only
DROP POLICY IF EXISTS "partner_drivers_delete_own" ON public.partner_drivers;
CREATE POLICY "partner_drivers_delete_own"
    ON public.partner_drivers
    FOR DELETE
    USING (operator_id = auth.uid()::text);

COMMIT;
