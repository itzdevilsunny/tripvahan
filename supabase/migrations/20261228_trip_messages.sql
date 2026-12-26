-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- IN-APP MARKETPLACE CHAT (TRAVELLER <-> FLEET PARTNER)
-- File: supabase/migrations/20261228_trip_messages.sql
-- Safe to run idempotently in Supabase SQL Editor (Production)
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.trip_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_request_id TEXT NOT NULL,
    quotation_id TEXT,
    traveler_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    operator_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('traveller', 'operator', 'admin')),
    body TEXT NOT NULL CHECK (char_length(trim(body)) >= 1 AND char_length(body) <= 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trip_messages_trip_operator
    ON public.trip_messages(trip_request_id, operator_id, created_at);

CREATE INDEX IF NOT EXISTS idx_trip_messages_traveler
    ON public.trip_messages(traveler_id);

CREATE INDEX IF NOT EXISTS idx_trip_messages_operator
    ON public.trip_messages(operator_id);

ALTER TABLE public.trip_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trip_messages_select_participants_or_admin" ON public.trip_messages;
CREATE POLICY "trip_messages_select_participants_or_admin"
    ON public.trip_messages
    FOR SELECT
    USING (
        traveler_id = auth.uid()::text
        OR operator_id = auth.uid()::text
        OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    );

DROP POLICY IF EXISTS "trip_messages_insert_participants" ON public.trip_messages;
CREATE POLICY "trip_messages_insert_participants"
    ON public.trip_messages
    FOR INSERT
    WITH CHECK (
        sender_id = auth.uid()::text
        AND (traveler_id = auth.uid()::text OR operator_id = auth.uid()::text)
    );

COMMIT;
