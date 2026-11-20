/*
# DZ Marine — change the reserved admin email
#
# 1. Why
# - The previously reserved admin address, admin@dzmarine.dz, belongs to a
#   domain the project does not own (the production site is deployed on
#   Vercel only). The owner's real address is Alphawisky1990@gmail.com.
# - The reserved address is hardcoded in two auth triggers:
#   public.handle_new_user() (grants 'admin' at signup once the email is
#   confirmed) and public.promote_confirmed_admin() (promotes the account
#   when it confirms its email later). Both are redefined here with the new
#   address; the definitions are otherwise copied verbatim from
#   20261102005124_close_username_enumeration.sql and
#   20261020120000_security_integrity_fixes.sql. No old migration is touched.
#
# 2. Existing accounts
# - If an account with the new address already exists and its email is
#   confirmed, it is promoted to admin below (idempotent).
# - Any existing admin whose auth email is still the old address is demoted
#   to 'user': the old address is not owned, so keeping it privileged would
#   defeat this change. The owner must sign up / confirm with the new
#   address first — see the pull request description.
#
# 3. Admin team row
# - The owner is also given a full-permissions admin_members row, mirroring
#   the seed in 20261020180000_admin_team_permissions.sql.
#
# 4. Deploy
# - Apply with `supabase db push` (or run in the Supabase dashboard SQL
#   editor). All statements are idempotent and safe to re-run.
*/

-- 1. handle_new_user(): latest definition, copied verbatim from
-- 20261102005124_close_username_enumeration.sql except the reserved email.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  requested_username text;
  base_username text;
  candidate text;
  uid_suffix text;
  user_full_name text;
  suffix integer := 0;
BEGIN
  requested_username := pg_catalog.lower(
    pg_catalog.btrim(COALESCE(NEW.raw_user_meta_data ->> 'username', ''))
  );
  user_full_name := COALESCE(
    NEW.raw_user_meta_data ->> 'full_name',
    pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1)
  );

  IF requested_username ~ '^[a-z0-9_]{3,30}$' THEN
    candidate := requested_username;
  ELSE
    base_username := pg_catalog.lower(user_full_name);
    base_username := pg_catalog.regexp_replace(base_username, '[^a-z0-9_]+', '_', 'g');
    base_username := pg_catalog.btrim(base_username, '_');

    IF base_username = '' OR pg_catalog.length(base_username) < 3 THEN
      base_username := 'user_' || pg_catalog.left(pg_catalog.replace(NEW.id::text, '-', ''), 8);
    END IF;

    candidate := pg_catalog.left(base_username, 20);
  END IF;

  -- Keep the requested name when possible. The unique expression index remains
  -- the concurrency-safe authority; no preflight availability query is needed.
  INSERT INTO public.profiles (id, full_name, username, role)
  VALUES (
    NEW.id,
    user_full_name,
    candidate,
    CASE
      WHEN pg_catalog.lower(NEW.email) = 'alphawisky1990@gmail.com'
       AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
      ELSE 'user'
    END
  )
  ON CONFLICT (lower(username)) WHERE username IS NOT NULL DO NOTHING;

  -- A name may have been claimed between form submission and this trigger.
  -- Generate a deterministic, unique alternative without revealing the owner.
  IF NOT FOUND THEN
    base_username := candidate;
    uid_suffix := pg_catalog.left(pg_catalog.replace(NEW.id::text, '-', ''), 8);

    LOOP
      suffix := suffix + 1;
      IF suffix = 1 THEN
        candidate := pg_catalog.left(base_username, 21) || '_' || uid_suffix;
      ELSE
        candidate := pg_catalog.left(
          base_username,
          GREATEST(3, 20 - pg_catalog.length(suffix::text))
        ) || '_' || uid_suffix || '_' || suffix::text;
      END IF;

      INSERT INTO public.profiles (id, full_name, username, role)
      VALUES (
        NEW.id,
        user_full_name,
        candidate,
        CASE
          WHEN pg_catalog.lower(NEW.email) = 'alphawisky1990@gmail.com'
           AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
          ELSE 'user'
        END
      )
      ON CONFLICT (lower(username)) WHERE username IS NOT NULL DO NOTHING;

      EXIT WHEN FOUND;
    END LOOP;
  END IF;

  PERFORM public.ensure_free_subscription(NEW.id);
  RETURN NEW;
END;
$function$;

-- 2. promote_confirmed_admin(): copied verbatim from
-- 20261020120000_security_integrity_fixes.sql except the reserved email.
CREATE OR REPLACE FUNCTION public.promote_confirmed_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'alphawisky1990@gmail.com' AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles
    SET role = 'admin'
    WHERE id = NEW.id AND role <> 'admin';
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Promote an existing confirmed account with the new address, if any.
UPDATE public.profiles p
SET role = 'admin'
FROM auth.users u
WHERE u.id = p.id
  AND lower(u.email) = 'alphawisky1990@gmail.com'
  AND u.email_confirmed_at IS NOT NULL
  AND p.role <> 'admin';

-- 4. Demote any admin still tied to the old, unowned address.
UPDATE public.profiles p
SET role = 'user'
FROM auth.users u
WHERE u.id = p.id
  AND lower(u.email) = 'admin@dzmarine.dz'
  AND p.role = 'admin';

-- 5. Ensure the owner has a full-permissions admin_members row
-- (mirrors 20261020180000_admin_team_permissions.sql).
INSERT INTO public.admin_members (user_id, is_owner, permissions, is_active)
SELECT p.id,
       true,
       ARRAY[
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
       ]::text[],
       true
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE lower(u.email) = 'alphawisky1990@gmail.com'
ON CONFLICT (user_id) DO UPDATE
SET is_owner = true,
    permissions = EXCLUDED.permissions,
    is_active = true,
    updated_at = now();
