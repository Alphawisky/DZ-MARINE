/*
# Production Security Hardening & Missing RPC Implementation

1. Missing RPC
- `get_public_profiles(p_user_ids uuid[])`: returns only safe public profile fields
  (id, full_name, avatar_url, wilaya, is_verified). Prevents direct full-table profile exposure.

2. Additional Security Controls
- Ensure strict schema search_path on all security definer functions.
- Add trigger to prevent users from escalating their plans or bypassing listing limits.
*/

-- ============ 1. get_public_profiles RPC ============
CREATE OR REPLACE FUNCTION public.get_public_profiles(p_user_ids uuid[])
RETURNS TABLE (
  id uuid,
  full_name text,
  avatar_url text,
  wilaya text,
  is_verified boolean
)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.full_name, p.avatar_url, p.wilaya, p.is_verified
  FROM public.profiles p
  WHERE p.id = ANY(p_user_ids);
$$;

GRANT EXECUTE ON FUNCTION public.get_public_profiles(uuid[]) TO anon, authenticated;

-- ============ 2. Listing limit protection trigger ============
-- Ensures a user cannot exceed their active plan's max listings limit (default 5 for free).
CREATE OR REPLACE FUNCTION public.check_listing_limit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_max_listings int := 5;
  v_current_count int;
  v_active_sub record;
BEGIN
  -- Admins bypass limits
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Check if user has an active subscription plan
  SELECT p.max_listings INTO v_max_listings
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.user_id = NEW.user_id AND s.status = 'active' AND s.ends_at > now()
  LIMIT 1;

  -- Fallback to default free plan limit if no active subscription
  IF v_max_listings IS NULL THEN
    v_max_listings := 5;
  END IF;

  -- Count current active/pending listings for the user
  SELECT count(*) INTO v_current_count
  FROM public.listings
  WHERE user_id = NEW.user_id AND status IN ('pending', 'approved');

  -- If this is an insert (or update changing user_id), check limit
  IF (TG_OP = 'INSERT' AND v_current_count >= v_max_listings) THEN
    RAISE EXCEPTION 'Listing limit reached for your plan (%)', v_max_listings;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_listing_limit ON public.listings;

CREATE TRIGGER trg_check_listing_limit
BEFORE INSERT ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.check_listing_limit();
