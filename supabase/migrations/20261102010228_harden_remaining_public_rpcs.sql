-- Harden the remaining public SECURITY DEFINER RPCs.
-- Public data readers run as the invoking role and obey the existing RLS/column grants.

ALTER FUNCTION public.category_listing_counts() SECURITY INVOKER;
ALTER FUNCTION public.category_listing_counts() SET search_path = '';

ALTER FUNCTION public.get_public_profiles(uuid[]) SECURITY INVOKER;
ALTER FUNCTION public.get_public_profiles(uuid[]) SET search_path = '';

-- RLS policies for anon and authenticated both call is_admin().
-- As an invoker function it returns false immediately for anonymous callers,
-- and authenticated users can only inspect their own admin-membership row.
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

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.admin_members AS am ON am.user_id = p.id
    WHERE p.id = caller_id
      AND p.role = 'admin'
      AND am.is_active = true
  );
END;
$function$;

-- These functions are only used for authenticated admin authorization.
-- Keep their SECURITY DEFINER behavior for safe RLS checks (notably the
-- admin_members self-read/owner-manage policies), but remove anonymous access.
ALTER FUNCTION public.has_admin_permission(text) SET search_path = '';
ALTER FUNCTION public.is_owner_admin() SET search_path = '';

REVOKE ALL ON FUNCTION public.category_listing_counts()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.category_listing_counts()
  TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_public_profiles(uuid[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_profiles(uuid[])
  TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin()
  TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_admin_permission(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(text)
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_owner_admin()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_owner_admin()
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
