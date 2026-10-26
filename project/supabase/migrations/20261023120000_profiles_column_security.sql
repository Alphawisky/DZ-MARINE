/*
  DZ Marine - profile column security.

  RLS is row-level, so `profiles_public_read USING (true)` cannot hide
  privileged columns. This migration keeps the public row policy but grants
  only public columns to anon/authenticated, adds a self-profile RPC for the
  signed-in user, and exposes full profiles to admins through an admin-only
  view.
*/

DROP POLICY IF EXISTS "profiles_public_read" ON public.profiles;
CREATE POLICY "profiles_public_read" ON public.profiles FOR SELECT
TO anon, authenticated USING (true);

REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, full_name, avatar_url, wilaya, is_verified)
  ON public.profiles TO anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, username, avatar_url, wilaya, language, is_verified, is_banned)
  ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT to_jsonb(p) || jsonb_build_object(
    'admin_members',
    (
      SELECT to_jsonb(am)
      FROM public.admin_members am
      WHERE am.user_id = p.id
        AND am.is_active = true
      LIMIT 1
    )
  )
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

DROP VIEW IF EXISTS public.admin_profiles;
CREATE VIEW public.admin_profiles
WITH (security_invoker = false)
AS
SELECT
  p.*,
  (
    SELECT to_jsonb(am)
    FROM public.admin_members am
    WHERE am.user_id = p.id
      AND am.is_active = true
    LIMIT 1
  ) AS admin_members
FROM public.profiles p
WHERE public.is_admin();

REVOKE ALL ON public.admin_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.admin_profiles TO authenticated;

NOTIFY pgrst, 'reload schema';
