-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- SUPABASE-BACKED PARTNER RATE CARDS
-- File: supabase/migrations/20261225_partner_rate_cards.sql
-- Safe to run idempotently in Supabase SQL Editor (Staging & Production)
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.partner_rate_cards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operator_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    vehicle_id TEXT REFERENCES public.vehicles(id) ON DELETE CASCADE,
    vehicle_category TEXT NOT NULL CHECK (vehicle_category IN ('sedan', 'suv', 'tempo', 'coach')),
    rate_per_km NUMERIC(10, 2) NOT NULL CHECK (rate_per_km > 0 AND rate_per_km <= 500),
    min_km_per_day INTEGER NOT NULL DEFAULT 250 CHECK (min_km_per_day >= 0 AND min_km_per_day <= 1000),
    driver_allowance_per_day NUMERIC(10, 2) NOT NULL DEFAULT 400 CHECK (driver_allowance_per_day >= 0 AND driver_allowance_per_day <= 10000),
    toll_factor_per_km NUMERIC(10, 2) NOT NULL DEFAULT 1.50 CHECK (toll_factor_per_km >= 0 AND toll_factor_per_km <= 50),
    night_charge_per_night NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (night_charge_per_night >= 0 AND night_charge_per_night <= 5000),
    state_permit_notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast operator lookups
CREATE INDEX IF NOT EXISTS idx_partner_rate_cards_operator_id
    ON public.partner_rate_cards(operator_id);

CREATE INDEX IF NOT EXISTS idx_partner_rate_cards_category
    ON public.partner_rate_cards(vehicle_category, is_active);

-- Unique constraints: one default card per (operator, category) and one card per (operator, vehicle)
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_rate_cards_operator_category
    ON public.partner_rate_cards(operator_id, vehicle_category)
    WHERE vehicle_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_rate_cards_operator_vehicle
    ON public.partner_rate_cards(operator_id, vehicle_id)
    WHERE vehicle_id IS NOT NULL;

-- updated_at auto-maintenance trigger
CREATE OR REPLACE FUNCTION public.set_partner_rate_cards_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_partner_rate_cards_updated_at ON public.partner_rate_cards;
CREATE TRIGGER trg_partner_rate_cards_updated_at
    BEFORE UPDATE ON public.partner_rate_cards
    FOR EACH ROW
    EXECUTE FUNCTION public.set_partner_rate_cards_updated_at();

-- Enable Row-Level Security (RLS)
ALTER TABLE public.partner_rate_cards ENABLE ROW LEVEL SECURITY;

-- Partners can read their own rate cards; Admins can read all
DROP POLICY IF EXISTS "partner_rate_cards_select_own_or_admin" ON public.partner_rate_cards;
CREATE POLICY "partner_rate_cards_select_own_or_admin"
    ON public.partner_rate_cards
    FOR SELECT
    USING (
        operator_id = auth.uid()::text
        OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()::text AND p.role = 'admin'
        )
    );

-- Partners can insert their own rate cards only
DROP POLICY IF EXISTS "partner_rate_cards_insert_own" ON public.partner_rate_cards;
CREATE POLICY "partner_rate_cards_insert_own"
    ON public.partner_rate_cards
    FOR INSERT
    WITH CHECK (operator_id = auth.uid()::text);

-- Partners can update their own rate cards only
DROP POLICY IF EXISTS "partner_rate_cards_update_own" ON public.partner_rate_cards;
CREATE POLICY "partner_rate_cards_update_own"
    ON public.partner_rate_cards
    FOR UPDATE
    USING (operator_id = auth.uid()::text)
    WITH CHECK (operator_id = auth.uid()::text);

-- Partners can delete their own rate cards only
DROP POLICY IF EXISTS "partner_rate_cards_delete_own" ON public.partner_rate_cards;
CREATE POLICY "partner_rate_cards_delete_own"
    ON public.partner_rate_cards
    FOR DELETE
    USING (operator_id = auth.uid()::text);

COMMIT;
