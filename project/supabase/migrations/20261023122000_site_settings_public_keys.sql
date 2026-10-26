/*
  DZ Marine - restrict public site settings.

  Only the keys consumed by public pages are readable without an admin
  session. Administrators keep full read access for the settings panel.
*/

DROP POLICY IF EXISTS "settings_public_read" ON public.site_settings;
CREATE POLICY "settings_public_read" ON public.site_settings FOR SELECT
TO anon, authenticated
USING (key IN ('monetization', 'listing_promotion'));

DROP POLICY IF EXISTS "settings_admin_read" ON public.site_settings;
CREATE POLICY "settings_admin_read" ON public.site_settings FOR SELECT
TO authenticated
USING (public.is_admin());

NOTIFY pgrst, 'reload schema';
