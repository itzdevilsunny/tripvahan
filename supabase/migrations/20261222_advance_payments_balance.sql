-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- ADVANCE PAYMENT & BALANCE TRACKING (RAZORPAY / UPI LEDGER)
-- File: supabase/migrations/20261222_advance_payments_balance.sql
-- ====================================================================
-- Summary:
-- 1. Adds payment summary columns on public.bookings (20% advance
--    deposit tracking, balance due, and payment_status).
-- 2. Creates public.booking_payments ledger table with strict constraints.
-- 3. Enforces RLS so only booking participants (traveller, assigned
--    operator, or admin) can read records; mutations run exclusively
--    via authenticated server API / service_role.
-- 4. Idempotently registers public.booking_payments in supabase_realtime.
-- ====================================================================

BEGIN;

-- 1. Payment summary columns on public.bookings
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS advance_required_inr NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS advance_paid_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS balance_due_inr NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending_advance';

-- Safely add CHECK constraint if absent
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'bookings_payment_status_check'
          AND conrelid = 'public.bookings'::regclass
    ) THEN
        ALTER TABLE public.bookings
            ADD CONSTRAINT bookings_payment_status_check
            CHECK (payment_status IN ('pending_advance', 'partially_paid', 'fully_paid', 'refund_pending', 'refunded'));
    END IF;
END
$$;

-- Backfill computed 20% advance & balance due for existing bookings
UPDATE public.bookings
SET
    advance_required_inr = COALESCE(advance_required_inr, ROUND((total_amount * 0.20)::numeric, 0)),
    balance_due_inr = COALESCE(balance_due_inr, GREATEST(total_amount - COALESCE(advance_paid_inr, 0), 0))
WHERE advance_required_inr IS NULL OR balance_due_inr IS NULL;

-- 2. Payment ledger table
CREATE TABLE IF NOT EXISTS public.booking_payments (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    payer_user_id TEXT NOT NULL REFERENCES public.profiles(id),
    method TEXT NOT NULL CHECK (method IN ('upi', 'razorpay', 'cash_at_pickup')),
    stage TEXT NOT NULL CHECK (stage IN ('advance', 'balance', 'refund')),
    amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr > 0),
    gateway_order_id TEXT,
    gateway_payment_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed', 'refunded')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_payments_booking_id
    ON public.booking_payments(booking_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_payments_unique_gateway_payment
    ON public.booking_payments(gateway_payment_id)
    WHERE gateway_payment_id IS NOT NULL;

ALTER TABLE public.booking_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view booking payments" ON public.booking_payments;
CREATE POLICY "Participants can view booking payments"
    ON public.booking_payments
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.bookings b
            LEFT JOIN public.quotations q ON q.id = b.quotation_id
            WHERE b.id = booking_payments.booking_id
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

DROP POLICY IF EXISTS "Service role manages booking payments" ON public.booking_payments;
CREATE POLICY "Service role manages booking payments"
    ON public.booking_payments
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
              AND tablename = 'booking_payments'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.booking_payments;
        END IF;
    END IF;
END
$$;

COMMIT;
