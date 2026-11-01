/*
  DZ MARINE - return only the authenticated caller's own profile.

  SECURITY DEFINER is required here because profile column/table privileges
  are being narrowed in a later migration. The function has no user-supplied
  identity parameter, binds the lookup to auth.uid(), and exposes only that
  single row plus the caller's own admin membership record.
*/
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS jsonb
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
  WHERE p.id = (SELECT auth.uid())
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
