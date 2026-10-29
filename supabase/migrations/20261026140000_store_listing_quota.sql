/*
  DZ Marine - integrated store listing quota.

  Business model:
  - Personal listings (no store) are free and unlimited; monetization for
    them is featuring/promotion only ("pay for visibility", never to publish).
  - Store listings: every store gets a free ceiling of 5 live listings. Beyond
    that the owner must hold an active store subscription whose plan
    (max_listings, admin-editable) raises the ceiling. The previous
    implementation counted every listing of the user against one user-level
    number, which mixed personal and store listings together.

  The rewrite makes the quota store-scoped:
  - Only listings linked to a store are counted, and only while they occupy a
    shelf slot (draft, pending or approved, not expired). Rejected, expired or
    deleted listings free their slot.
  - The ceiling comes from the active subscription bound to that store (or any
    active plan of the same owner), defaulting to the free 5.
  - The raised error carries a stable prefix so the app can show a localized
    "store limit reached, subscribe" message.
*/

CREATE OR REPLACE FUNCTION public.check_listing_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_max_listings int;
  v_current_count int;
  v_store_owner uuid;
BEGIN
  -- Personal listing: free to publish. Monetization happens through featured
  -- promotions only, never to create the listing.
  IF NEW.store_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Admins bypass limits.
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- A store listing must belong to the acting user's own store.
  SELECT owner_id INTO v_store_owner FROM public.stores WHERE id = NEW.store_id;
  IF v_store_owner IS NOT NULL AND v_store_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'A store listing must belong to the store owner';
  END IF;

  -- The active subscription bound to this store (or its owner) raises the
  -- free ceiling of 5, according to the plan's admin-editable max_listings.
  SELECT p.max_listings INTO v_max_listings
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.status = 'active'
    AND s.ends_at > now()
    AND (s.store_id = NEW.store_id OR s.user_id = NEW.user_id)
  ORDER BY (s.store_id = NEW.store_id) DESC NULLS LAST, p.max_listings DESC
  LIMIT 1;

  IF v_max_listings IS NULL THEN
    v_max_listings := 5; -- free store quota
  END IF;

  -- Occupied shelf: live listings on this store (drafts, awaiting review and
  -- approved ones). Rejected/expired/deleted listings free their slot.
  SELECT count(*) INTO v_current_count
  FROM public.listings
  WHERE store_id = NEW.store_id
    AND status IN ('draft', 'pending', 'approved')
    AND (expires_at IS NULL OR expires_at > now());

  IF v_current_count >= v_max_listings THEN
    RAISE EXCEPTION 'STORE_LISTING_LIMIT_REACHED:%', v_max_listings;
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
