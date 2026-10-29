/*
# Admin profile management + verified badge plumbing

1. Modified tables
- `profiles`: UPDATE policy `profiles_admin_update` — lets an admin change any profile
  (needed to verify accounts and manage roles from the admin panel). The existing
  owner policy is unchanged, so users still cannot edit others or escalate themselves.
- `user_contacts`: UPDATE policy `contacts_admin_update` — lets an admin fix contact info.

2. Security
- Admin-only checks via the existing is_admin() SQL helper.
- The trigger protecting role / is_verified columns from non-admin edits remains in
  place, so these policies cannot be abused by regular members.
*/

DROP POLICY IF EXISTS "profiles_admin_update" ON profiles;
CREATE POLICY "profiles_admin_update"
ON profiles FOR UPDATE
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

DROP POLICY IF EXISTS "contacts_admin_update" ON user_contacts;
CREATE POLICY "contacts_admin_update"
ON user_contacts FOR UPDATE
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());
