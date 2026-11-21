/*
  DZ Marine - listings never expire.

  Decision (owner, 2026-11-21): a listing stays publicly visible while its
  status is 'approved'. It disappears only when deleted by its owner or an
  admin (or when rejected / sent back to draft). There is no expiry date
  anymore.

  What was wrong: listings lived 30 days from CREATION (expires_at DEFAULT
  now() + interval '30 days'), and a scheduled job flipped approved listings
  to status 'expired' once that passed. Listings created in mid-October 2026
  therefore vanished from the public site in mid-November, while still
  showing in the admin panel as unpublished.

  This migration:
  1. Neutralizes expire_listings() (returns 0, changes nothing), so the
     scheduled expire-listings job is harmless even if it keeps firing.
  2. Restores every currently 'expired' listing to 'approved'.
  3. Removes the pg_cron 'expire-listings' schedule when it exists.
  4. Redefines every listing RPC / trigger that refused or ignored listings
     past expires_at (refresh, promotion, phone, view/click counting, store
     quota, paid-store auto-refresh, public category counts, admin category
     totals), copied verbatim from their latest definitions except for the
     removed expiry check. Each redefinition keeps its original LANGUAGE,
     SECURITY DEFINER / INVOKER and SET search_path, so no hardening is
     reverted. CREATE OR REPLACE preserves existing grants.

  Deliberately NOT changed:
  - The expires_at column and its DEFAULT stay (NOT NULL; inserts rely on
    the default). The column is simply no longer read for listings.
  - The 'expired' value stays a legal status (CHECK constraint) as a dead
    value; nothing writes it anymore.
  - Paid promotions keep their own duration (listing_promotions.ends_at,
    featured_end) and subscription expiry (subscriptions.ends_at) is a
    separate paid-plan feature, untouched.
*/

-- 1. Neutralize the scheduled expiry job -------------------------------------
-- expire_listings() used to flip approved listings to 'expired' once
-- expires_at passed. Listings no longer expire: keep the function (the
-- expire-listings Edge Function still calls it) but make it a no-op that
-- always reports zero. Same signature and SECURITY DEFINER, so existing
-- grants (authenticated + service_role) are preserved.
CREATE OR REPLACE FUNCTION public.expire_listings() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN 0;
END;
$$;

-- 2. Restore listings that already expired ------------------------------------
-- Every listing with status 'expired' was a published listing whose 30-day
-- clock ran out. Restore them to 'approved' so they are publicly visible
-- again. This also fires the existing notify_listing_status trigger, so each
-- owner gets a 'your listing was approved' notification.
UPDATE public.listings
SET status = 'approved'
WHERE status = 'expired';

-- 3. Remove the pg_cron schedule (best effort) --------------------------------
-- The hourly 'expire-listings' job (15 * * * *) was created by
-- 20261020120000 when pg_cron was available. With the RPC neutralized the
-- job is harmless either way; unschedule it when it exists. The exception
-- handler covers: pg_cron not installed, or the job never having been
-- created (e.g. on a fresh database).
DO $$
BEGIN
  PERFORM cron.unschedule('expire-listings');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'expire-listings cron job not present or unschedule failed: %', SQLERRM;
END $$;

-- 4. refresh_listing(): an approved listing is refreshable at any age --------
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

  IF v_listing.status <> 'approved' THEN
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

-- 5. get_listing_phone(): the phone of an approved listing stays visible ------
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
      (l.status = 'approved')
      OR l.user_id = (SELECT auth.uid())
      OR (
        public.is_admin()
        AND public.has_admin_permission('manage_listings')
      )
    )
    AND public.can_interact((SELECT auth.uid()));
$function$;

-- 6. create_listing_promotion(): an approved listing is promotable at any age --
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

  IF v_listing.status <> 'approved' THEN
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

-- 7. protect_listing_update(): the refresh guard no longer checks expiry ------
-- (Otherwise the trigger would reject every refresh_listing() / auto-refresh
--  update on a listing older than 30 days, even though the RPC allows it.)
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
    IF OLD.status <> 'approved' THEN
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

-- 8. increment_phone_clicks(): count clicks on approved listings of any age ----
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
      AND l.status = 'approved';
  END IF;
END;
$function$;

-- 9. increment_view(uuid): count views on approved listings of any age --------
CREATE OR REPLACE FUNCTION public.increment_view(p_listing_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  UPDATE public.listings
  SET views = views + 1
  WHERE id = p_listing_id
    AND status = 'approved';
$function$;

REVOKE ALL ON FUNCTION public.increment_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_view(uuid) TO anon, authenticated;

-- 10. increment_view(uuid, uuid): same, for the deduplicated view counter ------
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
    ON CONFLICT (listing_id, visitor_key, viewed_on)
      WHERE visitor_key IS NOT NULL
    DO NOTHING
    RETURNING id INTO inserted_view_id;
  END IF;

  IF inserted_view_id IS NOT NULL THEN
    UPDATE public.listings AS l
    SET views = l.views + 1
    WHERE l.id = p_listing_id
      AND l.status = 'approved';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.increment_view(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_view(uuid, uuid)
  TO anon, authenticated;

-- 11. check_listing_limit(): a live listing occupies a store shelf slot --------
-- (Draft / pending / approved count towards the store quota, at any age;
--  rejected or deleted listings free their slot, as before.)
CREATE OR REPLACE FUNCTION public.check_listing_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_max_listings int;
  v_current_count int;
  v_store_owner uuid;
BEGIN
  -- Personal listing: free to publish. Monetization happens through featured
  -- promotions only, never to create the listing.
  IF NEW.store_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Admins bypass limits.
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- A store listing must belong to the acting user's own store.
  SELECT owner_id INTO v_store_owner FROM public.stores WHERE id = NEW.store_id;
  IF v_store_owner IS NOT NULL AND v_store_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'A store listing must belong to the store owner';
  END IF;

  -- The active subscription bound to this store (or its owner) raises the
  -- free ceiling of 5, according to the plan's admin-editable max_listings.
  SELECT p.max_listings INTO v_max_listings
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.status = 'active'
    AND s.ends_at > now()
    AND (s.store_id = NEW.store_id OR s.user_id = NEW.user_id)
  ORDER BY (s.store_id = NEW.store_id) DESC NULLS LAST, p.max_listings DESC
  LIMIT 1;

  IF v_max_listings IS NULL THEN
    v_max_listings := 5; -- free store quota
  END IF;

  -- Occupied shelf: live listings on this store (drafts, awaiting review and
  -- approved ones). Rejected/deleted listings free their slot.
  SELECT count(*) INTO v_current_count
  FROM public.listings
  WHERE store_id = NEW.store_id
    AND status IN ('draft', 'pending', 'approved');

  IF v_current_count >= v_max_listings THEN
    RAISE EXCEPTION 'STORE_LISTING_LIMIT_REACHED:%', v_max_listings;
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';

-- 12. auto_refresh_paid_store_listings(): paid stores keep auto-refresh --------
-- (The hourly refresh-paid-stores pg_cron job is unchanged; it now refreshes
--  approved listings of paid stores regardless of age.)
CREATE OR REPLACE FUNCTION public.auto_refresh_paid_store_listings()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.listings l
  SET refreshed_at = l.refreshed_at + interval '6 hours'
  FROM public.stores s
  JOIN public.subscriptions sub
    ON sub.store_id = s.id
   AND sub.status = 'active'
   AND sub.ends_at > now()
  JOIN public.plans p
    ON p.id = sub.plan_id
   AND p.price > 0
  WHERE l.store_id = s.id
    AND l.status = 'approved'
    AND l.refreshed_at <= now() - interval '6 hours';
END;
$$;

-- Hourly at :45.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    BEGIN
      PERFORM cron.schedule(
        'refresh-paid-stores',
        '45 * * * *',
        'SELECT public.auto_refresh_paid_store_listings();'
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_cron schedule not created: %', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- 13. category_listing_counts(): public home-page category totals ----------------
-- (Copied from 20261021200000, but with the hardening applied later by
--  20261102010228: SECURITY INVOKER and SET search_path = ''. A plain copy
--  of the original would have reverted both.)
create or replace function public.category_listing_counts()
returns table(category_id uuid, total bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.category_id, count(*)::bigint
  from public.listings l
  where l.status = 'approved'
  group by l.category_id;
$$;

revoke all on function public.category_listing_counts() from public;
grant execute on function public.category_listing_counts() to anon;
grant execute on function public.category_listing_counts() to authenticated;

-- 14. admin_dashboard_summary(): category totals count approved listings --------
CREATE OR REPLACE FUNCTION public.admin_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  result jsonb;
  can_users boolean := public.is_admin() AND public.has_admin_permission('manage_users');
  can_listings boolean := public.is_admin() AND public.has_admin_permission('manage_listings');
  can_stores boolean := public.is_admin() AND public.has_admin_permission('manage_stores');
  can_reports boolean := public.is_admin() AND public.has_admin_permission('manage_reports');
  can_comments boolean := public.is_admin() AND public.has_admin_permission('manage_comments');
  can_stats boolean := public.is_admin() AND public.has_admin_permission('view_stats');
  can_payments boolean := public.is_admin() AND public.has_admin_permission('manage_payments');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator only' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'users', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles) ELSE 0 END,
    'listings_total', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings) ELSE 0 END,
    'listings', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status <> 'pending') ELSE 0 END,
    'pending', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'pending') ELSE 0 END,
    'draft', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'draft') ELSE 0 END,
    'approved', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'approved') ELSE 0 END,
    'rejected', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'rejected') ELSE 0 END,
    'expired', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'expired') ELSE 0 END,
    'featured', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE is_featured = true) ELSE 0 END,
    'stores', CASE WHEN can_stores THEN (SELECT count(*) FROM public.stores) ELSE 0 END,
    'reports', CASE WHEN can_reports THEN (SELECT count(*) FROM public.reports WHERE status = 'open') ELSE 0 END,
    'reviews', CASE WHEN can_stores THEN (SELECT count(*) FROM public.store_reviews) ELSE 0 END,
    'views', CASE WHEN can_stats THEN (SELECT coalesce(sum(views), 0) FROM public.listings) ELSE 0 END,
    'phone_clicks', CASE WHEN can_stats THEN (SELECT coalesce(sum(phone_clicks), 0) FROM public.listings) ELSE 0 END,
    'comments', CASE WHEN can_comments THEN (SELECT count(*) FROM public.listing_comments) ELSE 0 END,
    'hidden_comments', CASE WHEN can_comments THEN (SELECT count(*) FROM public.listing_comments WHERE is_hidden = true) ELSE 0 END,
    'seller_reviews', CASE WHEN can_stores THEN (SELECT count(*) FROM public.seller_reviews) ELSE 0 END,
    'conversations', (SELECT count(*) FROM public.conversations WHERE buyer_id = auth.uid() OR seller_id = auth.uid()),
    'messages', (
      SELECT count(*) FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE c.buyer_id = auth.uid() OR c.seller_id = auth.uid()
    ),
    'unread_messages', (
      SELECT count(*) FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
        AND m.is_read = false AND m.sender_id <> auth.uid()
    ),
    'verified_users', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles WHERE is_verified = true) ELSE 0 END,
    'verified_stores', CASE WHEN can_stores THEN (SELECT count(*) FROM public.stores WHERE is_verified = true) ELSE 0 END,
    'admins', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles WHERE role = 'admin') ELSE 0 END,
    'banned_users', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles WHERE is_banned = true) ELSE 0 END,
    'pending_payments', CASE WHEN can_payments THEN (SELECT count(*) FROM public.payments WHERE status = 'pending') ELSE 0 END,
    'paid_revenue', CASE WHEN can_payments THEN (SELECT coalesce(sum(amount), 0) FROM public.payments WHERE status = 'paid') ELSE 0 END,
    'active_promotions', CASE WHEN can_payments THEN (SELECT count(*) FROM public.listing_promotions WHERE status = 'active') ELSE 0 END,
    'pending_promotions', CASE WHEN can_payments THEN (SELECT count(*) FROM public.listing_promotions WHERE status = 'pending') ELSE 0 END,
    'categories', CASE WHEN can_listings THEN coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'slug', c.slug, 'name_ar', c.name_ar, 'name_fr', c.name_fr,
          'name_en', c.name_en, 'total', coalesce(counts.total, 0)
        ) ORDER BY c.sort_order, c.slug
      )
      FROM public.categories c
      LEFT JOIN (
        SELECT category_id, count(*) AS total
        FROM public.listings
        WHERE status = 'approved'
        GROUP BY category_id
      ) counts ON counts.category_id = c.id
      WHERE c.is_active = true
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO result;

  RETURN result;
END;
$function$;

-- 15. Refresh the PostgREST schema cache so the new definitions take effect.
NOTIFY pgrst, 'reload schema';
