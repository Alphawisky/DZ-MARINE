CREATE OR REPLACE FUNCTION public.enforce_active_account_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  -- Trusted backend/service-role operations have no end-user JWT.
  IF v_user IS NOT NULL AND NOT public.can_interact(v_user) THEN
    RAISE EXCEPTION 'Account is suspended'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_active_account_mutation() FROM PUBLIC, anon, authenticated;

-- Central defense-in-depth: every user-generated write is blocked for banned,
-- suspended, or otherwise non-interactive accounts. Admins and trusted backend
-- operations continue through their existing authorization paths.
DO $triggers$
DECLARE
  table_name text;
  trigger_tables text[] := ARRAY[
    'conversations',
    'favorites',
    'listing_comments',
    'listing_images',
    'listings',
    'messages',
    'reports',
    'seller_reviews',
    'store_followers',
    'store_reviews',
    'stores',
    'user_contacts'
  ];
BEGIN
  FOREACH table_name IN ARRAY trigger_tables LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_enforce_active_account ON public.%I',
      table_name
    );
    EXECUTE format(
      'CREATE TRIGGER trg_enforce_active_account
       BEFORE INSERT OR UPDATE OR DELETE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.enforce_active_account_mutation()',
      table_name
    );
  END LOOP;
END;
$triggers$;

-- Do not allow an already-banned user to continue changing their own profile.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_owner_id uuid := public.admin_owner_id();
  v_user_id uuid := auth.uid();
BEGIN
  -- Server-side auth flows / migrations have no end-user JWT.
  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT public.can_interact(v_user_id) THEN
    RAISE EXCEPTION 'Account is suspended' USING ERRCODE = '42501';
  END IF;

  -- Nobody except the owner may edit the owner's profile row.
  IF v_owner_id IS NOT NULL AND OLD.id = v_owner_id AND v_user_id <> v_owner_id THEN
    RAISE EXCEPTION 'The platform owner profile cannot be modified';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    -- Role changes are only accepted from trusted SECURITY DEFINER functions.
    IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
      RAISE EXCEPTION 'Account roles can only be changed by the platform owner';
    END IF;
    IF v_owner_id IS NOT NULL AND OLD.id = v_owner_id AND NEW.role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'The platform owner role cannot be changed';
    END IF;
    IF NEW.role NOT IN ('user', 'admin') THEN
      RAISE EXCEPTION 'Invalid account role';
    END IF;
  END IF;

  IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
     OR NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only administrators can change verification or ban status';
    END IF;
    IF NEW.is_banned IS DISTINCT FROM OLD.is_banned
       AND public.is_admin_member(OLD.id)
       AND NOT public.is_owner_admin() THEN
      RAISE EXCEPTION 'Only the platform owner can manage bans for administrators';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- Storage writes must also respect the account's active status.
DROP POLICY IF EXISTS avatars_bucket_user_upload ON storage.objects;
CREATE POLICY avatars_bucket_user_upload ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
);

DROP POLICY IF EXISTS avatars_bucket_user_manage ON storage.objects;
CREATE POLICY avatars_bucket_user_manage ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
)
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
);

DROP POLICY IF EXISTS listings_bucket_user_upload ON storage.objects;
CREATE POLICY listings_bucket_user_upload ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'listings'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
);

DROP POLICY IF EXISTS listings_bucket_user_manage ON storage.objects;
CREATE POLICY listings_bucket_user_manage ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'listings'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
)
WITH CHECK (
  bucket_id = 'listings'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
);

DROP POLICY IF EXISTS stores_bucket_user_upload ON storage.objects;
CREATE POLICY stores_bucket_user_upload ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'stores'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
);

DROP POLICY IF EXISTS stores_bucket_user_manage ON storage.objects;
CREATE POLICY stores_bucket_user_manage ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'stores'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
)
WITH CHECK (
  bucket_id = 'stores'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND public.can_interact((SELECT auth.uid()))
);

DROP POLICY IF EXISTS payment_proofs_owner_upload ON storage.objects;
CREATE POLICY payment_proofs_owner_upload ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND (
    (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      AND public.can_interact((SELECT auth.uid()))
    )
    OR public.is_admin()
  )
);
