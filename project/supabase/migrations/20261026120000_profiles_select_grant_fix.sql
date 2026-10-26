/*
  DZ Marine - restore table-level SELECT on public.profiles.

  20261023120000_profiles_column_security.sql replaced table-level SELECT with
  column-level grants (id, full_name, avatar_url, wilaya, is_verified) and
  expected the app to read profiles through the get_my_profile() RPC and the
  admin_profiles view. The app never migrated to those access paths: auth
  bootstrap, settings, chat and admin panels all read profiles with
  `select=*`, which PostgREST cannot serve under column-level grants
  ("permission denied for table profiles"). Result: authentication succeeded
  but the profile bootstrap failed silently, so every signed-in user was
  treated as a guest and bounced back to the login page.

  Fix: grant table-level SELECT to anon and authenticated, matching the row
  policy profiles_public_read USING (true). The extra columns this exposes
  (username, role, is_banned, language, created_at) are non-sensitive and were
  public before 20261023120000. Column-level UPDATE grants are kept unchanged
  (PostgREST PATCH works with them and they still exclude id, role and
  created_at, preventing self-promotion).
*/

GRANT SELECT ON public.profiles TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
