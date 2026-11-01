-- Restrict scheduled maintenance RPCs to trusted server execution.
-- pg_cron runs these jobs as postgres; the Edge Function calls expire_listings
-- with the service_role key. Browser clients must not invoke either function.

REVOKE ALL ON FUNCTION public.expire_listings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_listings() TO service_role;

REVOKE ALL ON FUNCTION public.auto_refresh_paid_store_listings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_refresh_paid_store_listings() TO service_role;

-- Admin dashboard RPCs are for signed-in clients only.
-- Both functions perform their own administrator/permission checks.
REVOKE ALL ON FUNCTION public.admin_listing_totals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_listing_totals() TO authenticated;

REVOKE ALL ON FUNCTION public.current_admin_permissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_admin_permissions() TO authenticated;
