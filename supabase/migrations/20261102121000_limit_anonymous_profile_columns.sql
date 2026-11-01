/*
  DZ MARINE - restrict anonymous profile reads to public-card fields.

  Anonymous visitors only need profile identity fields displayed on public
  listing cards. The listing detail query has been narrowed accordingly.
  Authenticated table-level reads are intentionally retained in this step
  because auth bootstrap, settings, and admin screens still use profiles(*).
  A follow-up refactor will move those callers to a self-profile RPC and
  dedicated admin data paths before restricting authenticated reads.
*/

REVOKE SELECT ON TABLE public.profiles FROM PUBLIC, anon;

GRANT SELECT (id, full_name, avatar_url, wilaya, is_verified)
  ON TABLE public.profiles TO anon;

NOTIFY pgrst, 'reload schema';
