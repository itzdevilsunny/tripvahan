-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- AUTOMATED DOCUMENT EXPIRY ALERTS & FLEET BIDDING SUSPENSION
-- File: supabase/migrations/20261224_document_expiry_bidding_suspension.sql
-- ====================================================================

BEGIN;

-- 1. Expiry alert deduplication & compliance status columns on operator_documents
ALTER TABLE public.operator_documents
    ADD COLUMN IF NOT EXISTS alert_30d_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS alert_7d_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS expired_alert_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS compliance_status TEXT NOT NULL DEFAULT 'valid';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'operator_documents_compliance_status_check'
          AND conrelid = 'public.operator_documents'::regclass
    ) THEN
        ALTER TABLE public.operator_documents
            ADD CONSTRAINT operator_documents_compliance_status_check
            CHECK (compliance_status IN ('valid', 'expiring_soon', 'expired'));
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_operator_documents_expiry_date
    ON public.operator_documents(expiry_date, status);

-- 2. Bidding suspension columns on vehicles
ALTER TABLE public.vehicles
    ADD COLUMN IF NOT EXISTS bidding_suspended BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
    ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_vehicles_bidding_suspended
    ON public.vehicles(operator_id, bidding_suspended);

COMMIT;
