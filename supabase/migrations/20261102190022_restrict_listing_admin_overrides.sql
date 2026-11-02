-- Restrict administrator overrides to accounts with the manage_listings permission.
CREATE OR REPLACE FUNCTION public.get_listing_phone(p_listing_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  SELECT COALESCE(
    (SELECT uc.phone
     FROM public.user_contacts AS uc
     WHERE uc.id = l.contact_id),
    (SELECT uc.phone
     FROM public.user_contacts AS uc
     WHERE uc.user_id = l.user_id
     ORDER BY uc.is_primary DESC, uc.created_at ASC
     LIMIT 1)
  )
  FROM public.listings AS l
  WHERE l.id = p_listing_id
    AND (
      (l.status = 'approved' AND l.expires_at > pg_catalog.now())
      OR l.user_id = (SELECT auth.uid())
      OR (
        public.is_admin()
        AND public.has_admin_permission('manage_listings')
      )
    )
    AND public.can_interact((SELECT auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION public.refresh_listing(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_listing public.listings%ROWTYPE;
  v_cooldown interval;
  v_next timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_interact(v_user) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_listing
  FROM public.listings
  WHERE id = p_listing_id
    AND (
      user_id = v_user
      OR (
        public.is_admin()
        AND public.has_admin_permission('manage_listings')
      )
    )
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.status <> 'approved' OR v_listing.expires_at <= now() THEN
    RAISE EXCEPTION 'Listing is not active';
  END IF;

  v_cooldown := CASE
    WHEN v_listing.is_featured
         AND (v_listing.featured_end IS NULL OR v_listing.featured_end > now())
      THEN interval '1 hour'
    ELSE interval '6 hours'
  END;

  v_next := v_listing.refreshed_at + v_cooldown;
  IF v_next > now() THEN
    RAISE EXCEPTION 'Refresh cooldown active until %', v_next;
  END IF;

  PERFORM set_config('dzmarine.listing_workflow', 'on', true);

  UPDATE public.listings
  SET refreshed_at = now(),
      updated_at = now()
  WHERE id = p_listing_id;

  PERFORM set_config('dzmarine.listing_workflow', 'off', true);

  RETURN jsonb_build_object(
    'status', 'refreshed',
    'refreshed_at', now(),
    'next_refresh_at', now() + v_cooldown
  );
END;
$function$;
