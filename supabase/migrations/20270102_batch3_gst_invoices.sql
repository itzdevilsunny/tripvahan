-- Batch 3 Migration:
-- Atomic sequential GST invoices table & Postgres sequence (bookings.id is TEXT)

CREATE SEQUENCE IF NOT EXISTS public.gst_invoice_seq START 1 INCREMENT 1;

CREATE TABLE IF NOT EXISTS public.gst_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id text NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL UNIQUE,
  financial_year text NOT NULL,
  sac_code text NOT NULL DEFAULT '996412',
  issued_to text NOT NULL,
  issued_by text NOT NULL,
  circuit_title text NOT NULL,
  vehicle_label text NOT NULL,
  taxable_amount_inr numeric(12, 2) NOT NULL CHECK (taxable_amount_inr >= 0),
  gst_rate_pct numeric(5, 2) NOT NULL DEFAULT 5.00,
  cgst_amount_inr numeric(12, 2) NOT NULL CHECK (cgst_amount_inr >= 0),
  sgst_amount_inr numeric(12, 2) NOT NULL CHECK (sgst_amount_inr >= 0),
  total_amount_inr numeric(12, 2) NOT NULL CHECK (total_amount_inr >= 0),
  issued_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gst_invoices_booking_id
  ON public.gst_invoices(booking_id);

ALTER TABLE public.gst_invoices ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gst_invoices' AND policyname = 'gst_invoices_participant_select'
  ) THEN
    CREATE POLICY gst_invoices_participant_select
      ON public.gst_invoices
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.bookings b
          LEFT JOIN public.quotations q ON q.id = b.quotation_id
          LEFT JOIN public.profiles p ON p.id = auth.uid()::text
          WHERE b.id = gst_invoices.booking_id
            AND (
              b.traveler_id = auth.uid()::text
              OR q.operator_id = auth.uid()::text
              OR p.role = 'admin'
            )
        )
      );
  END IF;
END $$;

-- Atomic, idempotent invoice issuance function
CREATE OR REPLACE FUNCTION public.issue_gst_invoice(
  p_booking_id text,
  p_financial_year text,
  p_issued_to text,
  p_issued_by text,
  p_circuit_title text,
  p_vehicle_label text,
  p_total_amount_inr numeric,
  p_gst_rate_pct numeric DEFAULT 5.00
)
RETURNS public.gst_invoices
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing public.gst_invoices;
  v_seq bigint;
  v_inv_no text;
  v_taxable numeric(12, 2);
  v_cgst numeric(12, 2);
  v_sgst numeric(12, 2);
  v_inserted public.gst_invoices;
BEGIN
  SELECT * INTO v_existing
  FROM public.gst_invoices
  WHERE booking_id = p_booking_id;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  v_seq := nextval('public.gst_invoice_seq');
  v_inv_no := 'TV/' || p_financial_year || '/' || lpad(v_seq::text, 4, '0');

  -- Extract taxable value from inclusive gross total (5% GST = 2.5% CGST + 2.5% SGST)
  v_taxable := round(p_total_amount_inr / (1 + (p_gst_rate_pct / 100.0)), 2);
  v_cgst := round((p_total_amount_inr - v_taxable) / 2.0, 2);
  v_sgst := round((p_total_amount_inr - v_taxable) - v_cgst, 2);

  INSERT INTO public.gst_invoices (
    booking_id,
    invoice_number,
    financial_year,
    sac_code,
    issued_to,
    issued_by,
    circuit_title,
    vehicle_label,
    taxable_amount_inr,
    gst_rate_pct,
    cgst_amount_inr,
    sgst_amount_inr,
    total_amount_inr
  )
  VALUES (
    p_booking_id,
    v_inv_no,
    p_financial_year,
    '996412',
    p_issued_to,
    p_issued_by,
    p_circuit_title,
    p_vehicle_label,
    v_taxable,
    p_gst_rate_pct,
    v_cgst,
    v_sgst,
    p_total_amount_inr
  )
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
EXCEPTION
  WHEN unique_violation THEN
    SELECT * INTO v_existing
    FROM public.gst_invoices
    WHERE booking_id = p_booking_id;
    RETURN v_existing;
END;
$$;
