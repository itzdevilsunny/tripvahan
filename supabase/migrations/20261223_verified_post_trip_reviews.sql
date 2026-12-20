-- ====================================================================
-- TRIPVAHAN DATABASE MIGRATION:
-- POST-TRIP VERIFIED REVIEWS & RATINGS (COMPLETED BOOKINGS ONLY)
-- File: supabase/migrations/20261223_verified_post_trip_reviews.sql
-- ====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.trip_reviews (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
    traveller_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    operator_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    vehicle_id TEXT REFERENCES public.vehicles(id) ON DELETE SET NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    punctuality_rating INTEGER CHECK (punctuality_rating BETWEEN 1 AND 5),
    vehicle_condition_rating INTEGER CHECK (vehicle_condition_rating BETWEEN 1 AND 5),
    comment TEXT CHECK (comment IS NULL OR char_length(trim(comment)) <= 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trip_reviews_operator_id
    ON public.trip_reviews(operator_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trip_reviews_vehicle_id
    ON public.trip_reviews(vehicle_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trip_reviews_traveller_id
    ON public.trip_reviews(traveller_id, created_at DESC);

-- Trigger enforcing that reviews can ONLY be inserted for Completed bookings
-- owned by the traveller (and completed trip sheet if one exists).
CREATE OR REPLACE FUNCTION public.enforce_completed_booking_review()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking RECORD;
    v_trip_status TEXT;
BEGIN
    SELECT b.id, b.traveler_id, b.journey_status
      INTO v_booking
      FROM public.bookings b
     WHERE b.id = NEW.booking_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking % not found for review', NEW.booking_id;
    END IF;

    IF v_booking.traveler_id <> NEW.traveller_id THEN
        RAISE EXCEPTION 'Forbidden: Only the booking traveller can submit a verified review'
            USING ERRCODE = '42501';
    END IF;

    IF v_booking.journey_status <> 'Completed' THEN
        RAISE EXCEPTION 'Reviews unlock only after booking status is Completed (current: %)', v_booking.journey_status
            USING ERRCODE = '22023';
    END IF;

    IF to_regclass('public.trip_sheets') IS NOT NULL THEN
        SELECT ts.trip_status
          INTO v_trip_status
          FROM public.trip_sheets ts
         WHERE ts.booking_id = NEW.booking_id;

        IF v_trip_status IS NOT NULL AND v_trip_status <> 'completed' THEN
            RAISE EXCEPTION 'Digital trip sheet must be completed before submitting a verified review'
                USING ERRCODE = '22023';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_completed_booking_review ON public.trip_reviews;
CREATE TRIGGER trg_enforce_completed_booking_review
    BEFORE INSERT ON public.trip_reviews
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_completed_booking_review();

ALTER TABLE public.trip_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read verified trip reviews" ON public.trip_reviews;
CREATE POLICY "Public can read verified trip reviews"
    ON public.trip_reviews
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Travellers can insert own completed trip reviews" ON public.trip_reviews;
CREATE POLICY "Travellers can insert own completed trip reviews"
    ON public.trip_reviews
    FOR INSERT
    TO authenticated
    WITH CHECK (traveller_id = auth.uid()::text);

DROP POLICY IF EXISTS "Service role manages trip reviews" ON public.trip_reviews;
CREATE POLICY "Service role manages trip reviews"
    ON public.trip_reviews
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

COMMIT;
