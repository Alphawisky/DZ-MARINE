-- Consolidate overlapping permissive policies while preserving the
-- authorization union of the original policies.

DROP POLICY IF EXISTS messages_recipient_update ON public.messages;
DROP POLICY IF EXISTS messages_sender_update ON public.messages;
CREATE POLICY messages_participant_update
ON public.messages FOR UPDATE TO authenticated
USING (
  (
    sender_id <> (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND ((c.buyer_id = (SELECT auth.uid())) OR (c.seller_id = (SELECT auth.uid())))
    )
  )
  OR sender_id = (SELECT auth.uid())
)
WITH CHECK (
  (
    sender_id <> (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND ((c.buyer_id = (SELECT auth.uid())) OR (c.seller_id = (SELECT auth.uid())))
    )
  )
  OR sender_id = (SELECT auth.uid())
);

DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_own_update ON public.profiles;
CREATE POLICY profiles_owner_or_admin_update
ON public.profiles FOR UPDATE TO authenticated
USING (
  id = (SELECT auth.uid())
  OR (is_admin() AND id IS DISTINCT FROM admin_owner_id())
)
WITH CHECK (
  id = (SELECT auth.uid())
  OR (is_admin() AND id IS DISTINCT FROM admin_owner_id())
);

DROP POLICY IF EXISTS settings_admin_read ON public.site_settings;
DROP POLICY IF EXISTS settings_public_read ON public.site_settings;
CREATE POLICY settings_public_or_admin_read
ON public.site_settings FOR SELECT TO anon, authenticated
USING (
  key = ANY (ARRAY['monetization'::text, 'listing_promotion'::text])
  OR is_admin()
);

DROP POLICY IF EXISTS contacts_admin_update ON public.user_contacts;
DROP POLICY IF EXISTS contacts_own_update ON public.user_contacts;
CREATE POLICY contacts_owner_or_admin_update
ON public.user_contacts FOR UPDATE TO authenticated
USING (is_admin() OR user_id = (SELECT auth.uid()))
WITH CHECK (is_admin() OR user_id = (SELECT auth.uid()));

NOTIFY pgrst, 'reload schema';
