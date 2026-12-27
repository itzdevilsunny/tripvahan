-- Batch 1 Migration:
-- 1. Odometer photo columns on trip_sheets + odometer-photos storage bucket
-- 2. Group expense settlement table (public.group_expenses) with participant RLS

-- 1a. Add odometer photo columns to public.trip_sheets
ALTER TABLE IF EXISTS public.trip_sheets
  ADD COLUMN IF NOT EXISTS odometer_start_photo_url text,
  ADD COLUMN IF NOT EXISTS odometer_end_photo_url text;

-- 1b. Create storage bucket for odometer proof photos (5 MB limit, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'odometer-photos',
  'odometer-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies for odometer-photos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'odometer_photos_authenticated_upload'
  ) THEN
    CREATE POLICY odometer_photos_authenticated_upload
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'odometer-photos');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'odometer_photos_public_read'
  ) THEN
    CREATE POLICY odometer_photos_public_read
      ON storage.objects
      FOR SELECT
      TO public
      USING (bucket_id = 'odometer-photos');
  END IF;
END $$;

-- 2. Group expenses table for Supabase-backed settlement math
CREATE TABLE IF NOT EXISTS public.group_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id text NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  trip_id text NULL REFERENCES public.trip_requests(id) ON DELETE SET NULL,
  created_by text NOT NULL,
  payer text NOT NULL CHECK (char_length(trim(payer)) > 0 AND char_length(payer) <= 80),
  description text NOT NULL CHECK (char_length(trim(description)) > 0 AND char_length(description) <= 160),
  amount_inr numeric(12, 2) NOT NULL CHECK (amount_inr > 0 AND amount_inr <= 10000000),
  participants text[] NOT NULL CHECK (array_length(participants, 1) >= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_expenses_booking_id
  ON public.group_expenses(booking_id, created_at DESC);

ALTER TABLE public.group_expenses ENABLE ROW LEVEL SECURITY;

-- Participants (booking traveller, assigned operator, or admin) can read expenses
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'group_expenses' AND policyname = 'group_expenses_participant_select'
  ) THEN
    CREATE POLICY group_expenses_participant_select
      ON public.group_expenses
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.bookings b
          LEFT JOIN public.quotations q ON q.id = b.quotation_id
          LEFT JOIN public.profiles p ON p.id = auth.uid()::text
          WHERE b.id = group_expenses.booking_id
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
    WHERE schemaname = 'public' AND tablename = 'group_expenses' AND policyname = 'group_expenses_participant_insert'
  ) THEN
    CREATE POLICY group_expenses_participant_insert
      ON public.group_expenses
      FOR INSERT
      TO authenticated
      WITH CHECK (
        created_by = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.bookings b
          LEFT JOIN public.quotations q ON q.id = b.quotation_id
          LEFT JOIN public.profiles p ON p.id = auth.uid()::text
          WHERE b.id = group_expenses.booking_id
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
    WHERE schemaname = 'public' AND tablename = 'group_expenses' AND policyname = 'group_expenses_participant_delete'
  ) THEN
    CREATE POLICY group_expenses_participant_delete
      ON public.group_expenses
      FOR DELETE
      TO authenticated
      USING (
        created_by = auth.uid()::text
        OR EXISTS (
          SELECT 1
          FROM public.bookings b
          LEFT JOIN public.profiles p ON p.id = auth.uid()::text
          WHERE b.id = group_expenses.booking_id
            AND (b.traveler_id = auth.uid()::text OR p.role = 'admin')
        )
      );
  END IF;
END $$;
