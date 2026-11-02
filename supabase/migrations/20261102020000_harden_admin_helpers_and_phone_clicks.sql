-- Tighten admin helper disclosure and prevent repeated phone-click metric inflation.
-- Each signed-in non-owner visitor contributes at most one phone-click per listing per UTC day.

CREATE TABLE public.listing_phone_click_dedupe (
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  clicked_on date NOT NULL,
  CONSTRAINT listing_phone_click_dedupe_pkey PRIMARY KEY (listing_id, viewer_id)
);

ALTER TABLE public.listing_phone_click_dedupe ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.listing_phone_click_dedupe
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_admin_member(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
BEGIN
  IF caller_id IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- Ordinary signed-in users may only check themselves.
  -- Active administrators may check membership for administrative guard triggers.
  IF p_user_id <> caller_id AND NOT public.is_admin() THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.admin_members AS am
    WHERE am.user_id = p_user_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_owner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT am.user_id
  FROM public.admin_members AS am
  WHERE am.is_owner = true
    AND (SELECT auth.uid()) IS NOT NULL
    AND public.is_admin()
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_listing_phone(p_listing_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    (SELECT uc.phone
     FROM public.user_contacts AS uc
     WHERE uc.id = l.contact_id),
    (SELECT uc.phone
     FROM public.user_contacts AS uc
     WHERE uc.user_id = l.user_id
     ORDER BY uc.is_primary DESC, uc.created_at ASC
     LIMIT 1)
  )
  FROM public.listings AS l
  WHERE l.id = p_listing_id
    AND (
      (l.status = 'approved' AND l.expires_at > pg_catalog.now())
      OR l.user_id = (SELECT auth.uid())
      OR public.is_admin()
    );
$function$;

CREATE OR REPLACE FUNCTION public.increment_phone_clicks(p_listing_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
  counted_listing_id uuid;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.listing_phone_click_dedupe (
    listing_id,
    viewer_id,
    clicked_on
  )
  SELECT
    l.id,
    caller_id,
    ((pg_catalog.now() AT TIME ZONE 'UTC')::date)
  FROM public.listings AS l
  WHERE l.id = p_listing_id
    AND l.status = 'approved'
    AND l.expires_at > pg_catalog.now()
    AND l.user_id <> caller_id
    AND NOT public.is_admin()
  ON CONFLICT (listing_id, viewer_id)
  DO UPDATE
    SET clicked_on = EXCLUDED.clicked_on
    WHERE public.listing_phone_click_dedupe.clicked_on
      IS DISTINCT FROM EXCLUDED.clicked_on
  RETURNING listing_id INTO counted_listing_id;

  IF counted_listing_id IS NOT NULL THEN
    UPDATE public.listings AS l
    SET phone_clicks = l.phone_clicks + 1
    WHERE l.id = counted_listing_id
      AND l.status = 'approved'
      AND l.expires_at > pg_catalog.now();
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.is_admin_member(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin_member(uuid)
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_owner_id()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_owner_id()
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_listing_phone(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_listing_phone(uuid)
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.increment_phone_clicks(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_phone_clicks(uuid)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
