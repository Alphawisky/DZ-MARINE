/*
  DZ Marine - store-scoped listing linking.

  The store feature lets a store owner publish listings under their store name:
  the listing appears on the store page and in public listings with the store
  name attached. Two gaps closed here:

  1. Ownership guard: nothing stopped a user from setting `store_id` to
     somebody else's store (RLS cannot express cross-table ownership). The new
     trigger validates, for every authenticated write, that the referenced
     store belongs to the acting user (admins exempt). Server-side jobs and
     migrations run without a JWT (auth.uid() IS NULL) and are allowed through
     so maintenance and backfills keep working.

  2. Backfill: existing listings created before store linking existed are
     attached to their owner's store when the owner has exactly one store, so
     store pages and public listings immediately reflect the store name.
*/

CREATE OR REPLACE FUNCTION public.validate_listing_store()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF NEW.store_id IS NULL OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT owner_id INTO v_owner FROM public.stores WHERE id = NEW.store_id;
  IF v_owner IS NULL THEN
    RETURN NEW; -- The FK constraint reports unknown stores.
  END IF;

  IF v_owner <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'A listing can only be linked to a store you own';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_listing_store ON public.listings;
CREATE TRIGGER trg_validate_listing_store
  BEFORE INSERT OR UPDATE OF store_id ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.validate_listing_store();

-- Attach pre-existing listings to their owner's only store, if any.
UPDATE public.listings l
SET store_id = s.id
FROM public.stores s
WHERE s.owner_id = l.user_id
  AND l.store_id IS NULL
  AND (SELECT count(*) FROM public.stores s2 WHERE s2.owner_id = l.user_id) = 1;

NOTIFY pgrst, 'reload schema';
