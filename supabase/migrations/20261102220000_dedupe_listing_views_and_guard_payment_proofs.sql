/*
  DZ MARINE - deduplicate listing views and block banned payment-proof uploads.

  Public visitors receive a persistent browser UUID; authenticated visitors are
  deduplicated by account. Each visitor contributes at most one view per
  listing per UTC day. The browser key is an abuse-friction mechanism, not
  cryptographic identity or a guarantee against deliberate bot traffic.
*/

ALTER TABLE public.listing_views
  ADD COLUMN IF NOT EXISTS visitor_key uuid;

ALTER TABLE public.listing_views
  ADD COLUMN IF NOT EXISTS viewed_on date
  NOT NULL DEFAULT ((pg_catalog.now() AT TIME ZONE 'UTC')::date);

CREATE UNIQUE INDEX IF NOT EXISTS listing_views_user_daily_unique
  ON public.listing_views (listing_id, viewer_id, viewed_on)
  WHERE viewer_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS listing_views_visitor_daily_unique
  ON public.listing_views (listing_id, visitor_key, viewed_on)
  WHERE visitor_key IS NOT NULL;

-- Direct INSERT allowed clients to create unlimited raw view rows without
-- going through the counter's validation/deduplication logic.
DROP POLICY IF EXISTS "views_insert_anyone" ON public.listing_views;
REVOKE INSERT ON TABLE public.listing_views
  FROM PUBLIC, anon, authenticated, service_role;

-- Replace the one-argument RPC rather than leaving an older callable overload.
REVOKE ALL ON FUNCTION public.increment_view(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
DROP FUNCTION public.increment_view(uuid);

CREATE OR REPLACE FUNCTION public.increment_view(
  p_listing_id uuid,
  p_visitor_key uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
  inserted_view_id uuid;
  utc_day date := ((pg_catalog.now() AT TIME ZONE 'UTC')::date);
BEGIN
  IF caller_id IS NULL AND p_visitor_key IS NULL THEN
    RAISE EXCEPTION 'Visitor key required' USING ERRCODE = '22023';
  END IF;

  IF caller_id IS NOT NULL AND NOT public.can_interact(caller_id) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  IF caller_id IS NOT NULL THEN
    INSERT INTO public.listing_views (listing_id, viewer_id, viewed_on)
    SELECT l.id, caller_id, utc_day
    FROM public.listings AS l
    WHERE l.id = p_listing_id
      AND l.status = 'approved'
      AND l.expires_at > pg_catalog.now()
      AND l.user_id <> caller_id
      AND NOT public.is_admin()
    ON CONFLICT (listing_id, viewer_id, viewed_on)
      WHERE viewer_id IS NOT NULL
    DO NOTHING
    RETURNING id INTO inserted_view_id;
  ELSE
    INSERT INTO public.listing_views (listing_id, visitor_key, viewed_on)
    SELECT l.id, p_visitor_key, utc_day
    FROM public.listings AS l
    WHERE l.id = p_listing_id
      AND l.status = 'approved'
      AND l.expires_at > pg_catalog.now()
    ON CONFLICT (listing_id, visitor_key, viewed_on)
      WHERE visitor_key IS NOT NULL
    DO NOTHING
    RETURNING id INTO inserted_view_id;
  END IF;

  IF inserted_view_id IS NOT NULL THEN
    UPDATE public.listings AS l
    SET views = l.views + 1
    WHERE l.id = p_listing_id
      AND l.status = 'approved'
      AND l.expires_at > pg_catalog.now();
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.increment_view(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_view(uuid, uuid)
  TO anon, authenticated;

-- A suspended account must not be able to attach a receipt through the RPC.
CREATE OR REPLACE FUNCTION public.attach_payment_proof(
  p_payment_id uuid,
  p_proof_path text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_payment public.payments%ROWTYPE;
  v_path text := NULLIF(btrim(p_proof_path), '');
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.can_interact(v_user) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  IF v_path IS NULL
     OR char_length(v_path) > 500
     OR position('..' IN v_path) > 0
     OR v_path !~* '\.(jpe?g|png|webp|pdf)$' THEN
    RAISE EXCEPTION 'Invalid proof path' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_payment.user_id <> v_user THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment is not pending' USING ERRCODE = '22023';
  END IF;

  IF v_path NOT LIKE v_payment.user_id::text || '/%' THEN
    RAISE EXCEPTION 'Invalid proof path' USING ERRCODE = '22023';
  END IF;

  UPDATE public.payments
  SET proof_url = v_path,
      proof_uploaded_at = pg_catalog.now()
  WHERE id = p_payment_id;

  RETURN jsonb_build_object(
    'payment_id', p_payment_id,
    'proof_url', v_path,
    'proof_uploaded_at', pg_catalog.now()
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
 THEN
    RAISE EXCEPTION 'Invalid proof path' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_payment.user_id <> v_user THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment is not pending' USING ERRCODE = '22023';
  END IF;

  IF v_path NOT LIKE v_payment.user_id::text || '/%' THEN
    RAISE EXCEPTION 'Invalid proof path' USING ERRCODE = '22023';
  END IF;

  UPDATE public.payments
  SET proof_url = v_path,
      proof_uploaded_at = pg_catalog.now()
  WHERE id = p_payment_id;

  RETURN jsonb_build_object(
    'payment_id', p_payment_id,
    'proof_url', v_path,
    'proof_uploaded_at', pg_catalog.now()
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
