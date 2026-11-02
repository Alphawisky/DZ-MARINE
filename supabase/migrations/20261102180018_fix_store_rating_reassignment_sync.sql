-- Keep denormalized store rating totals correct when a review changes stores.
CREATE OR REPLACE FUNCTION public.sync_store_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_store_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.store_id IS DISTINCT FROM NEW.store_id THEN
    UPDATE public.stores s
    SET rating_avg = COALESCE((
          SELECT ROUND(AVG(r.rating)::numeric, 2)
          FROM public.store_reviews r
          WHERE r.store_id = OLD.store_id
        ), 0),
        rating_count = (
          SELECT COUNT(*)
          FROM public.store_reviews r
          WHERE r.store_id = OLD.store_id
        )
    WHERE s.id = OLD.store_id;

    UPDATE public.stores s
    SET rating_avg = COALESCE((
          SELECT ROUND(AVG(r.rating)::numeric, 2)
          FROM public.store_reviews r
          WHERE r.store_id = NEW.store_id
        ), 0),
        rating_count = (
          SELECT COUNT(*)
          FROM public.store_reviews r
          WHERE r.store_id = NEW.store_id
        )
    WHERE s.id = NEW.store_id;
  ELSE
    v_store_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.store_id ELSE NEW.store_id END;

    UPDATE public.stores s
    SET rating_avg = COALESCE((
          SELECT ROUND(AVG(r.rating)::numeric, 2)
          FROM public.store_reviews r
          WHERE r.store_id = v_store_id
        ), 0),
        rating_count = (
          SELECT COUNT(*)
          FROM public.store_reviews r
          WHERE r.store_id = v_store_id
        )
    WHERE s.id = v_store_id;
  END IF;

  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS trg_store_rating ON public.store_reviews;
CREATE TRIGGER trg_store_rating
AFTER INSERT OR DELETE OR UPDATE OF rating, store_id
ON public.store_reviews
FOR EACH ROW
EXECUTE FUNCTION public.sync_store_rating();
