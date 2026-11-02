-- Prevent suspended or banned administrator accounts from reading all profiles.
-- Keep the existing permission scope (owner, manage_users, manage_subscriptions).
CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  SELECT
    pg_catalog.to_jsonb(p)
    || pg_catalog.jsonb_build_object('admin_members', pg_catalog.to_jsonb(am))
  FROM public.profiles AS p
  LEFT JOIN public.admin_members AS am
    ON am.user_id = p.id
  WHERE public.is_admin()
    AND EXISTS (
      SELECT 1
      FROM public.admin_members AS caller
      JOIN public.profiles AS caller_profile
        ON caller_profile.id = caller.user_id
      WHERE caller.user_id = (SELECT auth.uid())
        AND caller.is_active = true
        AND caller_profile.role = 'admin'
        AND (
          caller.is_owner = true
          OR caller.permissions && ARRAY['manage_users', 'manage_subscriptions']::text[]
        )
    )
  ORDER BY p.created_at DESC
  LIMIT 500;
$function$;
