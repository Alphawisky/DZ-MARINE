-- Tighten the remaining authenticated SECURITY DEFINER helper and workflow RPCs.
CREATE OR REPLACE FUNCTION public.current_admin_permissions()
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN am.is_owner THEN ARRAY[
      'view_stats',
      'manage_listings',
      'manage_stores',
      'manage_users',
      'manage_payments',
      'manage_plans',
      'manage_subscriptions',
      'manage_comments',
      'manage_reports',
      'manage_directory',
      'manage_settings'
    ]::text[]
    ELSE am.permissions
  END
  FROM public.admin_members AS am
  WHERE am.user_id = (SELECT auth.uid())
    AND am.is_active = true
    AND public.is_admin();
$function$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  SELECT COALESCE((
    SELECT am.is_owner OR p_permission = ANY(am.permissions)
    FROM public.admin_members AS am
    JOIN public.profiles AS p ON p.id = am.user_id
    WHERE am.user_id = (SELECT auth.uid())
      AND am.is_active = true
      AND p.role = 'admin'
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
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_members AS am
    JOIN public.profiles AS p ON p.id = am.user_id
    WHERE am.user_id = (SELECT auth.uid())
      AND am.is_owner = true
      AND am.is_active = true
      AND p.role = 'admin'
      AND p.is_banned = false
      AND public.can_interact(am.user_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.bans AS b
        WHERE b.user_id = am.user_id
          AND b.active = true
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.attach_payment_proof(p_payment_id uuid, p_proof_path text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'storage', 'extensions', 'pg_temp'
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

  IF v_path IS NULL OR char_length(v_path) > 500
     OR position('..' IN v_path) > 0
     OR v_path !~* '[.](jpe?g|png|webp|pdf)$' THEN
    RAISE EXCEPTION 'Invalid proof path';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  IF v_payment.user_id IS DISTINCT FROM v_user THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment is not pending';
  END IF;

  IF v_path NOT LIKE v_user::text || '/' || p_payment_id::text || '/%' THEN
    RAISE EXCEPTION 'Invalid proof path';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects AS o
    WHERE o.bucket_id = 'payment-proofs'
      AND o.name = v_path
  ) THEN
    RAISE EXCEPTION 'Payment proof object does not exist';
  END IF;

  UPDATE public.payments
  SET proof_url = v_path,
      proof_uploaded_at = now()
  WHERE id = p_payment_id;

  RETURN jsonb_build_object(
    'payment_id', p_payment_id,
    'proof_url', v_path,
    'proof_uploaded_at', now()
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.subscribe_to_plan(p_plan_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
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

  IF v_plan.price IS NULL OR v_plan.price < 0 THEN
    RAISE EXCEPTION 'Invalid plan price' USING ERRCODE = '22023';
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
    SELECT 1
    FROM public.subscriptions
    WHERE user_id = v_user
      AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Pending subscription already exists';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.subscriptions AS s
    JOIN public.plans AS p ON p.id = s.plan_id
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
    FROM public.subscriptions AS s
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

  INSERT INTO public.payments (
    user_id, subscription_id, amount, currency, method, status
  )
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

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.plans'::regclass
      AND conname = 'plans_price_nonnegative_check'
  ) THEN
    ALTER TABLE public.plans
      ADD CONSTRAINT plans_price_nonnegative_check CHECK (price >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payments'::regclass
      AND conname = 'payments_amount_nonnegative_check'
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_amount_nonnegative_check CHECK (amount >= 0);
  END IF;
END;
$migration$;
