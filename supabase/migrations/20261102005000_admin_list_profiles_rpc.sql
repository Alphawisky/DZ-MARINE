/*
  DZ MARINE - admin-scoped profile listing.

  Only active administrators with user-management or subscription-management
  permission may list profiles through this RPC. The caller identity is always
  derived from auth.uid(); no caller-supplied user ID or permission is trusted.
*/
CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    pg_catalog.to_jsonb(p)
    || pg_catalog.jsonb_build_object('admin_members', pg_catalog.to_jsonb(am))
  FROM public.profiles AS p
  LEFT JOIN public.admin_members AS am
    ON am.user_id = p.id
  WHERE EXISTS (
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

REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_profiles() TO authenticated;

NOTIFY pgrst, 'reload schema';
