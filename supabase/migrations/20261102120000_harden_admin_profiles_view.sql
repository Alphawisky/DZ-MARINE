/*
  DZ MARINE - harden the admin_profiles view.

  The view contains privileged profile fields and is intended for signed-in
  administrators only. Make it execute with the caller's privileges so the
  underlying table grants and RLS policies are enforced. Keep the view
  read-only for API roles.
*/

ALTER VIEW public.admin_profiles
  SET (security_invoker = true);

REVOKE ALL ON TABLE public.admin_profiles
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.admin_profiles
  TO authenticated;

NOTIFY pgrst, 'reload schema';
