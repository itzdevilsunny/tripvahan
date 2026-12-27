-- Batch 2 Migration:
-- Live driver GPS breadcrumbs linked to public.bookings (TEXT primary key)

CREATE TABLE IF NOT EXISTS public.booking_location_breadcrumbs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id text NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  recorded_by text NOT NULL,
  lat double precision NOT NULL CHECK (lat >= -90 AND lat <= 90),
  lng double precision NOT NULL CHECK (lng >= -180 AND lng <= 180),
  heading double precision NULL CHECK (heading IS NULL OR (heading >= 0 AND heading <= 360)),
  speed_kmh double precision NULL CHECK (speed_kmh IS NULL OR speed_kmh >= 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_breadcrumbs_booking_time
  ON public.booking_location_breadcrumbs(booking_id, recorded_at DESC);

ALTER TABLE public.booking_location_breadcrumbs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'booking_location_breadcrumbs'
      AND policyname = 'breadcrumbs_participant_select'
  ) THEN
    CREATE POLICY breadcrumbs_participant_select
      ON public.booking_location_breadcrumbs
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.bookings b
          LEFT JOIN public.quotations q ON q.id = b.quotation_id
          LEFT JOIN public.profiles p ON p.id = auth.uid()::text
          WHERE b.id = booking_location_breadcrumbs.booking_id
            AND (
              b.traveler_id = auth.uid()::text
              OR q.operator_id = auth.uid()::text
              OR p.role = 'admin'
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'booking_location_breadcrumbs'
      AND policyname = 'breadcrumbs_operator_insert'
  ) THEN
    CREATE POLICY breadcrumbs_operator_insert
      ON public.booking_location_breadcrumbs
      FOR INSERT
      TO authenticated
      WITH CHECK (
        recorded_by = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.bookings b
          LEFT JOIN public.quotations q ON q.id = b.quotation_id
          LEFT JOIN public.profiles p ON p.id = auth.uid()::text
          WHERE b.id = booking_location_breadcrumbs.booking_id
            AND (
              q.operator_id = auth.uid()::text
              OR p.role = 'admin'
            )
        )
      );
  END IF;
END $$;
