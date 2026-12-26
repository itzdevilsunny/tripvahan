-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- SMART DISPUTE & ISSUE RESOLUTION DESK
-- File: supabase/migrations/20261229_trip_disputes.sql
-- Safe to run idempotently in Supabase SQL Editor (Production)
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.trip_disputes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id TEXT NOT NULL,
    booking_code TEXT,
    raised_by TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (
        category IN (
            'driver_late',
            'wrong_vehicle',
            'extra_charge',
            'safety_concern',
            'other'
        )
    ),
    description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10 AND char_length(description) <= 1500),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'closed')),
    admin_notes TEXT,
    resolved_by TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trip_disputes_booking_id
    ON public.trip_disputes(booking_id);

CREATE INDEX IF NOT EXISTS idx_trip_disputes_raised_by
    ON public.trip_disputes(raised_by);

CREATE INDEX IF NOT EXISTS idx_trip_disputes_status
    ON public.trip_disputes(status);

CREATE OR REPLACE FUNCTION public.set_trip_disputes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_trip_disputes_updated_at ON public.trip_disputes;
CREATE TRIGGER trg_trip_disputes_updated_at
    BEFORE UPDATE ON public.trip_disputes
    FOR EACH ROW
    EXECUTE FUNCTION public.set_trip_disputes_updated_at();

ALTER TABLE public.trip_disputes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trip_disputes_select_own_or_admin" ON public.trip_disputes;
CREATE POLICY "trip_disputes_select_own_or_admin"
    ON public.trip_disputes
    FOR SELECT
    USING (
        raised_by = auth.uid()::text
        OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    );

DROP POLICY IF EXISTS "trip_disputes_insert_own" ON public.trip_disputes;
CREATE POLICY "trip_disputes_insert_own"
    ON public.trip_disputes
    FOR INSERT
    WITH CHECK (raised_by = auth.uid()::text);

DROP POLICY IF EXISTS "trip_disputes_update_admin" ON public.trip_disputes;
CREATE POLICY "trip_disputes_update_admin"
    ON public.trip_disputes
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    );

COMMIT;
