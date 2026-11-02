-- Split the owner-only ALL policy into write commands. The dedicated
-- self-read policy remains the only SELECT policy for authenticated users.
DROP POLICY IF EXISTS admin_members_owner_manage ON public.admin_members;

CREATE POLICY admin_members_owner_insert
ON public.admin_members FOR INSERT TO authenticated
WITH CHECK (is_owner_admin());

CREATE POLICY admin_members_owner_update
ON public.admin_members FOR UPDATE TO authenticated
USING (is_owner_admin())
WITH CHECK (is_owner_admin());

CREATE POLICY admin_members_owner_delete
ON public.admin_members FOR DELETE TO authenticated
USING (is_owner_admin());
