-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- SUPABASE-BACKED QUOTE REVISION ("REQUEST TWEAK") SYNC
-- File: supabase/migrations/20261227_quote_revisions.sql
-- Safe to run idempotently in Supabase SQL Editor (Production)
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.quote_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id TEXT NOT NULL,
    trip_request_id TEXT NOT NULL,
    trip_code TEXT,
    circuit_title TEXT,
    traveler_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    operator_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    operator_name TEXT NOT NULL,
    vehicle_name TEXT,
    requested_changes TEXT[] NOT NULL DEFAULT '{}',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'addressed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_revisions_quotation_id
    ON public.quote_revisions(quotation_id);

CREATE INDEX IF NOT EXISTS idx_quote_revisions_operator_id
    ON public.quote_revisions(operator_id);

CREATE INDEX IF NOT EXISTS idx_quote_revisions_traveler_id
    ON public.quote_revisions(traveler_id);

CREATE OR REPLACE FUNCTION public.set_quote_revisions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_quote_revisions_updated_at ON public.quote_revisions;
CREATE TRIGGER trg_quote_revisions_updated_at
    BEFORE UPDATE ON public.quote_revisions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_quote_revisions_updated_at();

ALTER TABLE public.quote_revisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "quote_revisions_select_participants_or_admin" ON public.quote_revisions;
CREATE POLICY "quote_revisions_select_participants_or_admin"
    ON public.quote_revisions
    FOR SELECT
    USING (
        traveler_id = auth.uid()::text
        OR operator_id = auth.uid()::text
        OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    );

DROP POLICY IF EXISTS "quote_revisions_insert_traveler" ON public.quote_revisions;
CREATE POLICY "quote_revisions_insert_traveler"
    ON public.quote_revisions
    FOR INSERT
    WITH CHECK (traveler_id = auth.uid()::text);

DROP POLICY IF EXISTS "quote_revisions_update_operator_or_traveler" ON public.quote_revisions;
CREATE POLICY "quote_revisions_update_operator_or_traveler"
    ON public.quote_revisions
    FOR UPDATE
    USING (operator_id = auth.uid()::text OR traveler_id = auth.uid()::text)
    WITH CHECK (operator_id = auth.uid()::text OR traveler_id = auth.uid()::text);

DROP POLICY IF EXISTS "quote_revisions_delete_traveler" ON public.quote_revisions;
CREATE POLICY "quote_revisions_delete_traveler"
    ON public.quote_revisions
    FOR DELETE
    USING (traveler_id = auth.uid()::text);

COMMIT;
