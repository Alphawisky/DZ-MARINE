/*
  DZ Marine - paid store listings auto-refresh.

  Store listings on stores with an ACTIVE PAID subscription refresh
  themselves every 6 hours, anchored to each listing's own refresh time (not
  the cron's wall clock), so the 6-hour rhythm follows the listing's publish
  moment exactly and never drifts with the schedule.

  Mechanics:
  - Only approved, non-expired listings of paid stores are touched.
  - refreshed_at advances by exactly +6h per pass; the listing-protection
    trigger re-validates every row anyway (status, expiry, cooldown,
    timestamp sanity) — a mismatch aborts that row, never the job.
  - Free stores keep the manual refresh button with its 6-hour cooldown.
*/

CREATE OR REPLACE FUNCTION public.auto_refresh_paid_store_listings()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.listings l
  SET refreshed_at = l.refreshed_at + interval '6 hours'
  FROM public.stores s
  JOIN public.subscriptions sub
    ON sub.store_id = s.id
   AND sub.status = 'active'
   AND sub.ends_at > now()
  JOIN public.plans p
    ON p.id = sub.plan_id
   AND p.price > 0
  WHERE l.store_id = s.id
    AND l.status = 'approved'
    AND l.expires_at > now()
    AND l.refreshed_at <= now() - interval '6 hours';
END;
$$;

-- Hourly at :45 (expire-listings runs at :15).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    BEGIN
      PERFORM cron.schedule(
        'refresh-paid-stores',
        '45 * * * *',
        'SELECT public.auto_refresh_paid_store_listings();'
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_cron schedule not created: %', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
