/*
  DZ Marine - scheduled listing expiry.

  The expire-listings Edge Function runs with the service role, so it needs
  explicit execute permission on the security-definer RPC. Browser sessions
  keep their existing authenticated grant.
*/

GRANT EXECUTE ON FUNCTION public.expire_listings() TO service_role;

NOTIFY pgrst, 'reload schema';
