/*
# Listing workflow, refresh limits, paid featured listings, store subscriptions

1. Listing lifecycle
- Adds the `draft` status. New listings are saved as drafts, previewed by their
  owner, then submitted for moderation with publish_listing().
- Owners can never insert or update a listing as approved/featured directly.
- A moderated listing is stamped with a fresh refreshed_at when approved.

2. Refresh rules
- refresh_listing() enforces a server-side cooldown:
  - 6 hours for normal approved listings.
  - 1 hour for currently featured/paid listings.
- The RPC also prevents refreshing an expired or non-approved listing.

3. Paid listing promotion
- New `listing_promotions` table + admin-configurable `listing_promotion` setting.
- create_listing_promotion() creates a pending promotion and its payment atomically.
- When an admin marks that payment as paid, the listing becomes featured for the
  configured duration; a refund/failure cancels the promotion safely.
- Admins are notified when a promotion request is created; the owner is notified
  when it is activated.

4. Store-only subscriptions
- subscriptions.store_id is added and backfilled for store owners.
- subscribe_to_plan() requires a store for any paid plan and records the store.
- Existing Free rows remain valid bookkeeping for accounts without a store.

5. Housekeeping
- expire_listing_promotions() lazily expires old promotions/featured flags and is
  safe to call from public pages.
*/

-- ============ 1. listing draft status ============
ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_status_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_status_check
  CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'expired'));

-- ============ 2. subscriptions belong to stores ============
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS subscriptions_store_idx ON public.subscriptions (store_id);

UPDATE public.subscriptions s
SET store_id = (
  SELECT st.id
  FROM public.stores st
  WHERE st.owner_id = s.user_id
  ORDER BY st.created_at ASC
  LIMIT 1
)
WHERE s.store_id IS NULL
  AND EXISTS (SELECT 1 FROM public.stores st WHERE st.owner_id = s.user_id);

DROP INDEX IF EXISTS public.subscriptions_one_active_store_uidx;
CREATE UNIQUE INDEX subscriptions_one_active_store_uidx
  ON public.subscriptions (store_id)
  WHERE status = 'active' AND store_id IS NOT NULL;

-- ============ 3. paid featured listings ============
CREATE TABLE IF NOT EXISTS public.listing_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  payment_id uuid UNIQUE REFERENCES public.payments(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'cancelled', 'expired')),
  amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'DZD',
  duration_days int NOT NULL DEFAULT 7 CHECK (duration_days > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.listing_promotions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS listing_promotions_listing_idx
  ON public.listing_promotions (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS listing_promotions_user_idx
  ON public.listing_promotions (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS listing_promotions_one_pending_uidx
  ON public.listing_promotions (listing_id) WHERE status = 'pending';

DROP POLICY IF EXISTS promotions_own_read ON public.listing_promotions;
CREATE POLICY promotions_own_read ON public.listing_promotions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS promotions_admin_insert ON public.listing_promotions;
CREATE POLICY promotions_admin_insert ON public.listing_promotions FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS promotions_admin_update ON public.listing_promotions;
CREATE POLICY promotions_admin_update ON public.listing_promotions FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS promotions_admin_delete ON public.listing_promotions;
CREATE POLICY promotions_admin_delete ON public.listing_promotions FOR DELETE
  TO authenticated USING (public.is_admin());

-- Admin-controlled promotion price / duration.
INSERT INTO public.site_settings (key, value)
VALUES (
  'listing_promotion',
  jsonb_build_object(
    'enabled', true,
    'price', 500,
    'currency', 'DZD',
    'duration_days', 7
  )
)
ON CONFLICT (key) DO NOTHING;

-- ============ 4. protect the listing workflow ============
CREATE OR REPLACE FUNCTION public.protect_listing_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
  -- Normal users may only create drafts. Approval and featuring are reserved
  -- for admins and the SECURITY DEFINER promotion trigger.
  IF NOT public.is_admin() THEN
    NEW.status := 'draft';
    NEW.rejection_reason := NULL;
    NEW.is_featured := false;
    NEW.featured_start := NULL;
    NEW.featured_end := NULL;
    NEW.refreshed_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_protect_listing_insert ON public.listings;
CREATE TRIGGER trg_protect_listing_insert
BEFORE INSERT ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.protect_listing_insert();

CREATE OR REPLACE FUNCTION public.protect_listing_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_cooldown interval;
BEGIN
  -- RPCs set this transaction-local flag after performing their own checks.
  IF public.is_admin()
     OR current_setting('dzmarine.listing_workflow', true) = 'on'
     OR current_setting('dzmarine.promotion_activation', true) = 'on' THEN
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
    IF OLD.status <> 'approved' OR OLD.expires_at <= now() THEN
      RAISE EXCEPTION 'Only active listings can be refreshed';
    END IF;

    v_cooldown := CASE
      WHEN OLD.is_featured AND (OLD.featured_end IS NULL OR OLD.featured_end > now())
        THEN interval '1 hour'
      ELSE interval '6 hours'
    END;

    IF OLD.refreshed_at > now() - v_cooldown THEN
      RAISE EXCEPTION 'Refresh cooldown active';
    END IF;

    IF NEW.refreshed_at > now() + interval '1 minute' THEN
      RAISE EXCEPTION 'Invalid refresh timestamp';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_protect_listing_update ON public.listings;
CREATE TRIGGER trg_protect_listing_update
BEFORE UPDATE ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.protect_listing_update();

-- ============ 5. publish + refresh RPCs ============
CREATE OR REPLACE FUNCTION public.publish_listing(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_listing public.listings%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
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

REVOKE ALL ON FUNCTION public.publish_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_listing(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.refresh_listing(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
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

REVOKE ALL ON FUNCTION public.refresh_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_listing(uuid) TO authenticated;

-- ============ 6. promotion RPC + payment activation ============
CREATE OR REPLACE FUNCTION public.create_listing_promotion(
  p_listing_id uuid,
  p_method text DEFAULT 'ccp',
  p_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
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

REVOKE ALL ON FUNCTION public.create_listing_promotion(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_listing_promotion(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.activate_listing_promotion_on_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_promo public.listing_promotions%ROWTYPE;
  v_end timestamptz;
  v_title text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  SELECT *
  INTO v_promo
  FROM public.listing_promotions
  WHERE payment_id = NEW.id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'paid' AND v_promo.status = 'pending' THEN
    v_end := now() + make_interval(days => GREATEST(v_promo.duration_days, 1));

    UPDATE public.listing_promotions
    SET status = 'active',
        starts_at = now(),
        ends_at = v_end
    WHERE id = v_promo.id;

    PERFORM set_config('dzmarine.promotion_activation', 'on', true);

    UPDATE public.listings
    SET is_featured = true,
        featured_start = now(),
        featured_end = v_end,
        refreshed_at = now(),
        updated_at = now()
    WHERE id = v_promo.listing_id;

    PERFORM set_config('dzmarine.promotion_activation', 'off', true);

    SELECT title INTO v_title FROM public.listings WHERE id = v_promo.listing_id;

    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (
      v_promo.user_id,
      'تم تفعيل ترويج إعلانك',
      COALESCE(v_title, ''),
      '/listings/' || v_promo.listing_id::text
    );
  ELSIF NEW.status IN ('failed', 'refunded')
        AND v_promo.status IN ('pending', 'active') THEN
    UPDATE public.listing_promotions
    SET status = 'cancelled'
    WHERE id = v_promo.id;

    IF v_promo.status = 'active' THEN
      PERFORM set_config('dzmarine.promotion_activation', 'on', true);

      UPDATE public.listings
      SET is_featured = false,
          featured_start = NULL,
          featured_end = NULL,
          updated_at = now()
      WHERE id = v_promo.listing_id
        AND featured_end IS NOT NULL
        AND v_promo.ends_at IS NOT NULL
        AND featured_end = v_promo.ends_at
        AND NOT EXISTS (
          SELECT 1
          FROM public.listing_promotions p
          WHERE p.listing_id = v_promo.listing_id
            AND p.id <> v_promo.id
            AND p.status = 'active'
            AND (p.ends_at IS NULL OR p.ends_at > now())
        );

      PERFORM set_config('dzmarine.promotion_activation', 'off', true);
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_activate_listing_promotion ON public.payments;
CREATE TRIGGER trg_activate_listing_promotion
AFTER UPDATE OF status ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.activate_listing_promotion_on_payment();

CREATE OR REPLACE FUNCTION public.expire_listing_promotions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
  UPDATE public.listing_promotions
  SET status = 'expired'
  WHERE status = 'active'
    AND ends_at IS NOT NULL
    AND ends_at <= now();

  PERFORM set_config('dzmarine.promotion_activation', 'on', true);

  UPDATE public.listings l
  SET is_featured = false,
      featured_start = NULL,
      featured_end = NULL,
      updated_at = now()
  WHERE l.is_featured = true
    AND l.featured_end IS NOT NULL
    AND l.featured_end <= now()
    AND NOT EXISTS (
      SELECT 1
      FROM public.listing_promotions p
      WHERE p.listing_id = l.id
        AND p.status = 'active'
        AND (p.ends_at IS NULL OR p.ends_at > now())
    );

  -- Paid/featured listings are automatically re-stamped at most once per hour.
  -- Public pages call this function, so no cron job is required.
  UPDATE public.listings
  SET refreshed_at = now(),
      updated_at = now()
  WHERE is_featured = true
    AND status = 'approved'
    AND (featured_end IS NULL OR featured_end > now())
    AND refreshed_at < now() - interval '1 hour';

  PERFORM set_config('dzmarine.promotion_activation', 'off', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.expire_listing_promotions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.expire_listing_promotions() TO anon, authenticated;

-- ============ 7. store-only subscriptions ============
CREATE OR REPLACE FUNCTION public.subscribe_to_plan(p_plan_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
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

REVOKE ALL ON FUNCTION public.subscribe_to_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.subscribe_to_plan(uuid) TO authenticated;

-- ============ 8. notifications ============
CREATE OR REPLACE FUNCTION public.notify_listing_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
  -- The owner already knows when they submit a draft; only notify on decisions
  -- and expiry.
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('approved', 'rejected', 'expired') THEN
    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (
      NEW.user_id,
      CASE NEW.status
        WHEN 'approved' THEN 'تم قبول إعلانك'
        WHEN 'rejected' THEN 'تم رفض إعلانك'
        WHEN 'expired'  THEN 'انتهت صلاحية إعلانك'
        ELSE 'تحديث حالة الإعلان'
      END,
      NEW.title,
      '/listings/' || NEW.id::text
    );
  END IF;
  RETURN NULL;
END;
$function$;

-- Publishing a draft must notify admins too (the original trigger only fires
-- on INSERT, and new listings are now inserted as drafts).
DROP TRIGGER IF EXISTS trg_admin_notify_listing_publish ON public.listings;
CREATE TRIGGER trg_admin_notify_listing_publish
AFTER UPDATE OF status ON public.listings
FOR EACH ROW
WHEN (NEW.status = 'pending' AND OLD.status IN ('draft', 'rejected'))
EXECUTE FUNCTION public.notify_admins_new_listing();

CREATE OR REPLACE FUNCTION public.notify_admins_listing_promotion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  admin_record record;
  v_title text;
BEGIN
  SELECT title INTO v_title FROM public.listings WHERE id = NEW.listing_id;

  FOR admin_record IN
    SELECT id FROM public.profiles WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (
      admin_record.id,
      'طلب ترويج إعلان',
      COALESCE(v_title, 'إعلان') || ' — ' || NEW.amount::text || ' ' || NEW.currency,
      '/admin'
    );
  END LOOP;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_admin_notify_listing_promotion ON public.listing_promotions;
CREATE TRIGGER trg_admin_notify_listing_promotion
AFTER INSERT ON public.listing_promotions
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_listing_promotion();

-- ============ 9. refresh PostgREST cache ============
NOTIFY pgrst, 'reload schema';
