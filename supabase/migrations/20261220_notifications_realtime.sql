-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- REAL-TIME IN-APP NOTIFICATIONS (SUPABASE REALTIME)
-- File: supabase/migrations/20261220_notifications_realtime.sql
-- ====================================================================
-- Summary:
-- 1. Creates public.notifications table scoped to recipient_user_id.
-- 2. Adds indexes for fast inbox queries and unread badge counts.
-- 3. Enforces Row-Level Security (users can read & mark read only their
--    own notifications; server/service_role inserts notifications).
-- 4. Idempotently adds public.notifications to supabase_realtime.
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.notifications (
    id TEXT PRIMARY KEY,
    recipient_user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipient_role TEXT CHECK (recipient_role IN ('traveller', 'operator', 'admin')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    event_type TEXT NOT NULL,
    entity_type TEXT CHECK (entity_type IN ('trip_request', 'quotation', 'booking', 'operator_document', 'profile')),
    entity_id TEXT,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Inbox timeline query index
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
    ON public.notifications(recipient_user_id, created_at DESC);

-- Partial index for fast unread count badges
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
    ON public.notifications(recipient_user_id)
    WHERE read_at IS NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications"
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (recipient_user_id = auth.uid()::text);

DROP POLICY IF EXISTS "Users can mark own notifications read" ON public.notifications;
CREATE POLICY "Users can mark own notifications read"
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (recipient_user_id = auth.uid()::text)
    WITH CHECK (recipient_user_id = auth.uid()::text);

DROP POLICY IF EXISTS "Service role manages notifications" ON public.notifications;
CREATE POLICY "Service role manages notifications"
    ON public.notifications
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Safely publish table for Supabase Realtime postgres_changes events
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = 'notifications'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
        END IF;
    END IF;
END
$$;

COMMIT;
