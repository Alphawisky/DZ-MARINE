-- Restrict the ban-status helper to authenticated callers and bind it to the caller.
-- RLS policies use can_interact(auth.uid()); arbitrary UUID probes must not reveal
-- whether another account is banned.
CREATE OR REPLACE FUNCTION public.can_interact(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND uid = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS p
      WHERE p.id = uid
        AND p.is_banned = false
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.bans AS b
      WHERE b.user_id = uid
        AND b.active = true
    );
$function$;

REVOKE ALL ON FUNCTION public.can_interact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_interact(uuid) TO authenticated;

-- Keep public view counting functional, but count only currently published listings.
-- Explicitly grant only the two API roles that the public listing page uses.
CREATE OR REPLACE FUNCTION public.increment_view(p_listing_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  UPDATE public.listings
  SET views = views + 1
  WHERE id = p_listing_id
    AND status = 'approved'
    AND expires_at > pg_catalog.now();
$function$;

REVOKE ALL ON FUNCTION public.increment_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_view(uuid) TO anon, authenticated;
