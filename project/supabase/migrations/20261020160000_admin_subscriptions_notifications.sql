-- ============================================================
-- DZ Marine — automatic Free plan, safe subscription changes,
-- admin-only notifications, and authenticated contact details.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Notifications are admin-only.
--    Remove notifications that were created for regular users and
--    stop the triggers that used to create them.
-- ------------------------------------------------------------
DELETE FROM public.notifications n
USING public.profiles p
WHERE n.user_id = p.id
  AND p.role <> 'admin';

DROP TRIGGER IF EXISTS trg_notify_listing_status ON public.listings;
DROP TRIGGER IF EXISTS trg_notify_store_review ON public.store_reviews;

DROP POLICY IF EXISTS notifications_own_select ON public.notifications;
DROP POLICY IF EXISTS notifications_own_insert ON public.notifications;
DROP POLICY IF EXISTS notifications_own_update ON public.notifications;
DROP POLICY IF EXISTS notifications_own_delete ON public.notifications;
DROP POLICY IF EXISTS notifications_admin_select ON public.notifications;
DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
DROP POLICY IF EXISTS notifications_admin_update ON public.notifications;
DROP POLICY IF EXISTS notifications_admin_delete ON public.notifications;

CREATE POLICY notifications_admin_select ON public.notifications
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY notifications_admin_update ON public.notifications
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY notifications_admin_delete ON public.notifications
  FOR DELETE TO authenticated USING (public.is_admin());

-- ------------------------------------------------------------
-- 2. Every account has an active Free subscription unless it
--    already has an active paid subscription.
-- ------------------------------------------------------------
INSERT INTO public.plans
  (name, name_ar, price, currency, duration_days, max_listings, featured_slots, features, is_active, sort_order)
SELECT
  'Free', 'مجاني', 0, 'DZD', 30, 5, 0,
  '["5 active listings","30 days per listing","Standard support"]'::jsonb,
  true, 1
WHERE NOT EXISTS (
  SELECT 1 FROM public.plans WHERE price = 0 AND is_active = true
);

-- Expire rows that are still marked active even though their end date passed.
UPDATE public.subscriptions
SET status = 'expired'
WHERE status = 'active'
  AND ends_at <= now();

-- Keep only one active subscription per user. Prefer paid plans, then the
-- highest price, then the newest row.
WITH ranked AS (
  SELECT
    s.id,
    row_number() OVER (
      PARTITION BY s.user_id
      ORDER BY (p.price > 0) DESC, p.price DESC, s.created_at DESC
    ) AS rn
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.status = 'active'
)
UPDATE public.subscriptions s
SET status = 'cancelled'
FROM ranked r
WHERE s.id = r.id
  AND r.rn > 1;

-- Create the Free plan for a user when they have no active plan.
CREATE OR REPLACE FUNCTION public.ensure_free_subscription(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_plan public.plans%ROWTYPE;
  v_sub_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.subscriptions
  SET status = 'expired'
  WHERE user_id = p_user_id
    AND status = 'active'
    AND ends_at <= now();

  IF EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id = p_user_id
      AND status = 'active'
      AND ends_at > now()
  ) THEN
    RETURN NULL;
  END IF;

  SELECT *
  INTO v_plan
  FROM public.plans
  WHERE price = 0
    AND is_active = true
  ORDER BY sort_order
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.subscriptions (user_id, plan_id, status, starts_at, ends_at)
  VALUES (
    p_user_id,
    v_plan.id,
    'active',
    now(),
    now() + make_interval(days => GREATEST(v_plan.duration_days, 1))
  )
  RETURNING id INTO v_sub_id;

  RETURN v_sub_id;
END;
$function$;

-- A single-active-subscription guarantee for every insert/update path.
CREATE OR REPLACE FUNCTION public.enforce_single_active_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'active' THEN
    UPDATE public.subscriptions
    SET status = 'cancelled'
    WHERE user_id = NEW.user_id
      AND id <> NEW.id
      AND status = 'active';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_single_active_subscription ON public.subscriptions;
CREATE TRIGGER trg_single_active_subscription
BEFORE INSERT OR UPDATE OF status ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.enforce_single_active_subscription();

-- Backfill every existing profile. Existing paid users are left untouched.
DO $backfill$
DECLARE
  v_user record;
BEGIN
  FOR v_user IN SELECT id FROM public.profiles LOOP
    PERFORM public.ensure_free_subscription(v_user.id);
  END LOOP;
END;
$backfill$;

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_one_active_uidx
  ON public.subscriptions (user_id)
  WHERE status = 'active';

-- New signups: create the profile and its Free subscription together.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    CASE
      WHEN lower(NEW.email) = 'admin@dzmarine.dz'
       AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
      ELSE 'user'
    END
  );

  PERFORM public.ensure_free_subscription(NEW.id);

  RETURN NEW;
END;
$function$;

-- ------------------------------------------------------------
-- 3. Safe user subscription flow (no direct client writes).
-- ------------------------------------------------------------
DROP POLICY IF EXISTS subs_own_insert ON public.subscriptions;
DROP POLICY IF EXISTS subs_own_update ON public.subscriptions;
DROP POLICY IF EXISTS subs_admin_insert ON public.subscriptions;
DROP POLICY IF EXISTS subs_admin_update ON public.subscriptions;
DROP POLICY IF EXISTS subs_admin_delete ON public.subscriptions;

CREATE POLICY subs_admin_insert ON public.subscriptions
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY subs_admin_update ON public.subscriptions
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY subs_admin_delete ON public.subscriptions
  FOR DELETE TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.subscribe_to_plan(p_plan_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_plan public.plans%ROWTYPE;
  v_settings jsonb;
  v_sub_id uuid;
  v_active_paid boolean;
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

  INSERT INTO public.subscriptions (user_id, plan_id, status, starts_at, ends_at)
  VALUES (
    v_user,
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

  RETURN jsonb_build_object('status', 'pending', 'subscription_id', v_sub_id);
END;
$function$;

-- Payment confirmation/rejection also restores the Free plan on refunds.
CREATE OR REPLACE FUNCTION public.sync_subscription_on_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_days int;
  v_user_id uuid;
BEGIN
  IF NEW.subscription_id IS NULL
     OR NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  SELECT s.user_id, p.duration_days
  INTO v_user_id, v_days
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.id = NEW.subscription_id;

  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'paid' THEN
    UPDATE public.subscriptions
    SET status = 'active',
        starts_at = now(),
        ends_at = now() + make_interval(days => COALESCE(v_days, 30))
    WHERE id = NEW.subscription_id
      AND status = 'pending';
    -- trg_single_active_subscription cancels the active Free plan here.
  ELSIF NEW.status IN ('failed', 'refunded') THEN
    UPDATE public.subscriptions
    SET status = 'cancelled'
    WHERE id = NEW.subscription_id
      AND status IN ('pending', 'active');

    PERFORM public.ensure_free_subscription(v_user_id);
  END IF;

  RETURN NEW;
END;
$function$;

-- ------------------------------------------------------------
-- 4. Contact details require an authenticated account.
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.get_listing_phone(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_listing_phone(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.increment_phone_clicks(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_phone_clicks(uuid) TO authenticated;

-- ------------------------------------------------------------
-- 5. Function permissions.
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.subscribe_to_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.subscribe_to_plan(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.ensure_free_subscription(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_single_active_subscription() FROM PUBLIC, anon, authenticated;
