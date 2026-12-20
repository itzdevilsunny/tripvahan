-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- DRIVER ASSIGNMENT & DIGITAL TRIP SHEET (OTP START / END VERIFICATION)
-- File: supabase/migrations/20261221_driver_assignment_trip_sheet.sql
-- ====================================================================
-- Summary:
-- 1. Creates public.trip_sheets (1-to-1 with public.bookings).
-- 2. Stores hashed OTPs (scrypt) and AES-256-GCM encrypted OTPs so
--    only the authenticated server API can reveal pending OTPs to the
--    booking's traveller (never exposed to operators).
-- 3. Enforces strict RLS and column-level privileges blocking direct
--    reads of OTP hash/ciphertext columns from anon/authenticated roles.
-- 4. Idempotently registers public.trip_sheets in supabase_realtime.
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.trip_sheets (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
    driver_name TEXT,
    driver_phone TEXT,
    driver_license_no TEXT,
    assigned_at TIMESTAMPTZ,
    assigned_by TEXT REFERENCES public.profiles(id),
    trip_status TEXT NOT NULL DEFAULT 'unassigned'
        CHECK (trip_status IN ('unassigned', 'assigned', 'in_progress', 'completed', 'cancelled')),
    start_otp_hash TEXT,
    end_otp_hash TEXT,
    start_otp_encrypted TEXT,
    end_otp_encrypted TEXT,
    start_otp_verified_at TIMESTAMPTZ,
    end_otp_verified_at TIMESTAMPTZ,
    otp_attempts_start INTEGER NOT NULL DEFAULT 0,
    otp_attempts_end INTEGER NOT NULL DEFAULT 0,
    odometer_start_km NUMERIC(10, 1),
    odometer_end_km NUMERIC(10, 1),
    trip_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trip_sheets_booking_id
    ON public.trip_sheets(booking_id);

CREATE INDEX IF NOT EXISTS idx_trip_sheets_status
    ON public.trip_sheets(trip_status);

ALTER TABLE public.trip_sheets ENABLE ROW LEVEL SECURITY;

-- Restrict sensitive OTP columns from direct client access
REVOKE SELECT (start_otp_hash, end_otp_hash, start_otp_encrypted, end_otp_encrypted)
    ON public.trip_sheets FROM anon, authenticated;

DROP POLICY IF EXISTS "Participants can view own trip sheets" ON public.trip_sheets;
CREATE POLICY "Participants can view own trip sheets"
    ON public.trip_sheets
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.bookings b
            LEFT JOIN public.quotations q ON q.id = b.quotation_id
            WHERE b.id = trip_sheets.booking_id
              AND (
                  b.traveler_id = auth.uid()::text
                  OR q.operator_id = auth.uid()::text
                  OR EXISTS (
                      SELECT 1 FROM public.profiles p
                      WHERE p.id = auth.uid()::text AND p.role = 'admin'
                  )
              )
        )
    );

DROP POLICY IF EXISTS "Service role manages trip sheets" ON public.trip_sheets;
CREATE POLICY "Service role manages trip sheets"
    ON public.trip_sheets
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Safely publish table for Supabase Realtime updates
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = 'trip_sheets'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_sheets;
        END IF;
    END IF;
END
$$;

COMMIT;
