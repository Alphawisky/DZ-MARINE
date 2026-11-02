-- A ban must remove administrative authority as well as marketplace access.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
BEGIN
  IF caller_id IS NULL THEN
    RETURN false;
  END IF;

  IF NOT public.can_interact(caller_id) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.admin_members AS am ON am.user_id = p.id
    WHERE p.id = caller_id
      AND p.role = 'admin'
      AND p.is_banned = false
      AND am.is_active = true
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE((
    SELECT am.is_owner OR p_permission = ANY(am.permissions)
    FROM public.admin_members AS am
    JOIN public.profiles AS p ON p.id = am.user_id
    WHERE am.user_id = (SELECT auth.uid())
      AND am.is_active = true
      AND p.is_banned = false
      AND public.can_interact(am.user_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.bans AS b
        WHERE b.user_id = am.user_id
          AND b.active = true
      )
  ), false);
$function$;

CREATE OR REPLACE FUNCTION public.is_owner_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_members AS am
    JOIN public.profiles AS p ON p.id = am.user_id
    WHERE am.user_id = (SELECT auth.uid())
      AND am.is_owner = true
      AND am.is_active = true
      AND p.is_banned = false
      AND NOT EXISTS (
        SELECT 1
        FROM public.bans AS b
        WHERE b.user_id = am.user_id
          AND b.active = true
      )
  );
$function$;

-- Block banned accounts from all listing and monetization actions, even when
-- they call the SECURITY DEFINER RPCs directly or bypass the browser UI.
-- Existing unpaid payment-proof submission is intentionally not changed.

CREATE OR REPLACE FUNCTION public.create_listing_promotion(p_listing_id uuid, p_method text DEFAULT 'ccp'::text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_listing public.listings%ROWTYPE;
  v_config jsonb;
  v_monetization jsonb;
  v_price numeric;
  v_currency text;
  v_days int;
  v_payment_id uuid;
  v_promo_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_interact(v_user) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  IF p_method NOT IN ('ccp', 'baridimob', 'cash', 'bank_transfer') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  SELECT value INTO v_config
  FROM public.site_settings
  WHERE key = 'listing_promotion';

  IF v_config IS NULL
     OR COALESCE((v_config ->> 'enabled')::boolean, false) = false THEN
    RAISE EXCEPTION 'Listing promotions are disabled';
  END IF;

  v_price := GREATEST(COALESCE((v_config ->> 'price')::numeric, 0), 0);
  v_days := GREATEST(COALESCE((v_config ->> 'duration_days')::int, 7), 1);
  v_currency := COALESCE(NULLIF(v_config ->> 'currency', ''), 'DZD');

  IF v_price <= 0 THEN
    RAISE EXCEPTION 'Listing promotion price is not configured';
  END IF;

  SELECT value INTO v_monetization
  FROM public.site_settings
  WHERE key = 'monetization';

  IF v_monetization IS NOT NULL
     AND (
       COALESCE((v_monetization ->> 'payments')::boolean, true) = false
       OR COALESCE((v_monetization ->> 'featured_listings')::boolean, true) = false
     ) THEN
    RAISE EXCEPTION 'Listing promotion payments are disabled';
  END IF;

  SELECT *
  INTO v_listing
  FROM public.listings
  WHERE id = p_listing_id
    AND user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.status <> 'approved' OR v_listing.expires_at <= now() THEN
    RAISE EXCEPTION 'Only active listings can be promoted';
  END IF;

  IF v_listing.is_featured
     AND (v_listing.featured_end IS NULL OR v_listing.featured_end > now()) THEN
    RAISE EXCEPTION 'Listing is already featured';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.listing_promotions
    WHERE listing_id = p_listing_id
      AND (
        status = 'pending'
        OR (status = 'active' AND (ends_at IS NULL OR ends_at > now()))
      )
  ) THEN
    RAISE EXCEPTION 'A promotion already exists for this listing';
  END IF;

  INSERT INTO public.payments (
    user_id, subscription_id, amount, currency, method, status, reference
  )
  VALUES (
    v_user, NULL, v_price, v_currency, p_method, 'pending', NULLIF(trim(p_reference), '')
  )
  RETURNING id INTO v_payment_id;

  INSERT INTO public.listing_promotions (
    listing_id, user_id, payment_id, status, amount, currency, duration_days
  )
  VALUES (
    p_listing_id, v_user, v_payment_id, 'pending', v_price, v_currency, v_days
  )
  RETURNING id INTO v_promo_id;

  RETURN jsonb_build_object(
    'status', 'pending',
    'promotion_id', v_promo_id,
    'payment_id', v_payment_id,
    'amount', v_price,
    'currency', v_currency,
    'duration_days', v_days
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_listing_phone(p_listing_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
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
      OR public.is_admin()
    )
    AND public.can_interact((SELECT auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION public.increment_phone_clicks(p_listing_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
  counted_listing_id uuid;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.can_interact(caller_id) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.listing_phone_click_dedupe (
    listing_id,
    viewer_id,
    clicked_on
  )
  SELECT
    l.id,
    caller_id,
    ((pg_catalog.now() AT TIME ZONE 'UTC')::date)
  FROM public.listings AS l
  WHERE l.id = p_listing_id
    AND l.status = 'approved'
    AND l.expires_at > pg_catalog.now()
    AND l.user_id <> caller_id
    AND public.can_interact(caller_id)
    AND NOT public.is_admin()
  ON CONFLICT (listing_id, viewer_id)
  DO UPDATE
    SET clicked_on = EXCLUDED.clicked_on
    WHERE public.listing_phone_click_dedupe.clicked_on
      IS DISTINCT FROM EXCLUDED.clicked_on
  RETURNING listing_id INTO counted_listing_id;

  IF counted_listing_id IS NOT NULL THEN
    UPDATE public.listings AS l
    SET phone_clicks = l.phone_clicks + 1
    WHERE l.id = counted_listing_id
      AND l.status = 'approved'
      AND l.expires_at > pg_catalog.now();
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.protect_listing_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL
     AND NOT public.can_interact((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  -- Normal users may only create drafts. Approval and featuring are reserved
  -- for admins and the SECURITY DEFINER promotion trigger.
  IF NOT public.is_admin() THEN
    NEW.status := 'draft';
    NEW.rejection_reason := NULL;
    NEW.is_featured := false;
    NEW.featured_start := NULL;
    NEW.featured_end := NULL;
    NEW.refreshed_at := pg_catalog.now();
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.protect_listing_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cooldown interval;
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL
     AND NOT public.can_interact((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  -- RPCs set this transaction-local flag after performing their own checks.
  IF public.is_admin()
     OR pg_catalog.current_setting('dzmarine.listing_workflow', true) = 'on'
     OR pg_catalog.current_setting('dzmarine.promotion_activation', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.is_featured IS DISTINCT FROM OLD.is_featured
     OR NEW.featured_start IS DISTINCT FROM OLD.featured_start
     OR NEW.featured_end IS DISTINCT FROM OLD.featured_end THEN
    RAISE EXCEPTION 'Only administrators can feature listings';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status IN ('draft', 'rejected') AND NEW.status = 'pending')
      OR (NEW.status = 'draft' AND OLD.status IN ('pending', 'approved', 'rejected', 'expired'))
    ) THEN
      RAISE EXCEPTION 'Invalid listing status transition';
    END IF;
  END IF;

  IF NEW.refreshed_at IS DISTINCT FROM OLD.refreshed_at THEN
    IF OLD.status <> 'approved' OR OLD.expires_at <= pg_catalog.now() THEN
      RAISE EXCEPTION 'Only active listings can be refreshed';
    END IF;

    v_cooldown := CASE
      WHEN OLD.is_featured AND (OLD.featured_end IS NULL OR OLD.featured_end > pg_catalog.now())
        THEN interval '1 hour'
      ELSE interval '6 hours'
    END;

    IF OLD.refreshed_at > pg_catalog.now() - v_cooldown THEN
      RAISE EXCEPTION 'Refresh cooldown active';
    END IF;

    IF NEW.refreshed_at > pg_catalog.now() + interval '1 minute' THEN
      RAISE EXCEPTION 'Invalid refresh timestamp';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.publish_listing(p_listing_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_listing public.listings%ROWTYPE;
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
    AND user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.status NOT IN ('draft', 'rejected') THEN
    RAISE EXCEPTION 'Listing is not a draft';
  END IF;

  IF v_listing.title IS NULL
     OR char_length(trim(v_listing.title)) < 5
     OR v_listing.category_id IS NULL
     OR v_listing.wilaya IS NULL
     OR v_listing.wilaya = '' THEN
    RAISE EXCEPTION 'Listing is incomplete';
  END IF;

  PERFORM set_config('dzmarine.listing_workflow', 'on', true);

  UPDATE public.listings
  SET status = 'pending',
      rejection_reason = NULL,
      refreshed_at = now(),
      updated_at = now()
  WHERE id = p_listing_id;

  PERFORM set_config('dzmarine.listing_workflow', 'off', true);

  RETURN jsonb_build_object('status', 'pending');
END;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_listing(p_listing_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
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
    AND (user_id = v_user OR public.is_admin())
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

CREATE OR REPLACE FUNCTION public.subscribe_to_plan(p_plan_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_plan public.plans%ROWTYPE;
  v_settings jsonb;
  v_sub_id uuid;
  v_active_paid boolean;
  v_store_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_interact(v_user) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_plan
  FROM public.plans
  WHERE id = p_plan_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plan is not available';
  END IF;

  SELECT id
  INTO v_store_id
  FROM public.stores
  WHERE owner_id = v_user
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_plan.price > 0 AND v_store_id IS NULL THEN
    RAISE EXCEPTION 'Store subscription required';
  END IF;

  SELECT value
  INTO v_settings
  FROM public.site_settings
  WHERE key = 'monetization';

  IF v_settings IS NOT NULL
     AND COALESCE((v_settings ->> 'subscriptions')::boolean, true) = false THEN
    RAISE EXCEPTION 'Subscriptions are disabled';
  END IF;

  UPDATE public.subscriptions
  SET status = 'expired'
  WHERE user_id = v_user
    AND status = 'active'
    AND ends_at <= now();

  IF EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id = v_user
      AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Pending subscription already exists';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.subscriptions s
    JOIN public.plans p ON p.id = s.plan_id
    WHERE s.user_id = v_user
      AND s.status = 'active'
      AND s.ends_at > now()
      AND p.price > 0
  )
  INTO v_active_paid;

  IF v_plan.price = 0 THEN
    IF v_active_paid THEN
      RAISE EXCEPTION 'Active paid subscription exists';
    END IF;

    PERFORM public.ensure_free_subscription(v_user);
    RETURN jsonb_build_object('status', 'free');
  END IF;

  IF v_settings IS NOT NULL
     AND COALESCE((v_settings ->> 'payments')::boolean, true) = false THEN
    RAISE EXCEPTION 'Payments are disabled';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.user_id = v_user
      AND s.plan_id = v_plan.id
      AND s.status = 'active'
      AND s.ends_at > now()
  ) THEN
    RAISE EXCEPTION 'Plan is already active';
  END IF;

  INSERT INTO public.subscriptions (
    user_id, store_id, plan_id, status, starts_at, ends_at
  )
  VALUES (
    v_user,
    v_store_id,
    v_plan.id,
    'pending',
    now(),
    now() + make_interval(days => GREATEST(v_plan.duration_days, 1))
  )
  RETURNING id INTO v_sub_id;

  INSERT INTO public.payments (user_id, subscription_id, amount, currency, method, status)
  VALUES (
    v_user,
    v_sub_id,
    v_plan.price,
    COALESCE(v_plan.currency, 'DZD'),
    'ccp',
    'pending'
  );

  RETURN jsonb_build_object(
    'status', 'pending',
    'subscription_id', v_sub_id,
    'store_id', v_store_id
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
