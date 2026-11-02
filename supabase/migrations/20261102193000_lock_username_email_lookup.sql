-- Keep username-to-email resolution private to the trusted login Edge Function.
-- The function returns an email and must not be callable through the public Data API.
REVOKE ALL ON FUNCTION public.resolve_login_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO service_role;
