/*
  DZ Marine - admin account creation guard.

  PostgreSQL cannot call the Supabase Admin API. This RPC writes the same
  auth.users fields that GoTrue creates for a confirmed password account; it
  must be revisited if the auth schema changes. The preferred long-term path
  is a service-role Edge Function using supabase.auth.admin.createUser().
*/

REVOKE ALL ON FUNCTION public.admin_create_member(text, text, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_member(text, text, text, text[]) TO authenticated;

COMMENT ON FUNCTION public.admin_create_member(text, text, text, text[]) IS
  'Owner-only RPC. Writes auth.users directly for compatibility; prefer a service-role Edge Function using supabase.auth.admin.createUser().';

NOTIFY pgrst, 'reload schema';
