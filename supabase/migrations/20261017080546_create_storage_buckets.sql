/*
# DZ Marine — storage buckets

1. New buckets (public read):
- "listings": listing photos (users upload under <user_id>/…)
- "stores": store logos and covers (owners upload under <user_id>/…)
- "avatars": profile pictures (users upload under own <user_id>/…)

2. Security
- Public read on all three buckets
- Uploads restricted to authenticated users, path must start with their own user id
- Owners and admins can update/delete only their own files
*/

INSERT INTO storage.buckets (id, name, public) VALUES
  ('listings', 'listings', true),
  ('stores', 'stores', true),
  ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "listings_bucket_public_read" ON storage.objects;
CREATE POLICY "listings_bucket_public_read" ON storage.objects FOR SELECT
TO anon, authenticated USING (bucket_id = 'listings');

DROP POLICY IF EXISTS "listings_bucket_user_upload" ON storage.objects;
CREATE POLICY "listings_bucket_user_upload" ON storage.objects FOR INSERT
TO authenticated WITH CHECK (bucket_id = 'listings' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "listings_bucket_user_manage" ON storage.objects;
CREATE POLICY "listings_bucket_user_manage" ON storage.objects FOR UPDATE
TO authenticated USING (bucket_id = 'listings' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "listings_bucket_user_delete" ON storage.objects;
CREATE POLICY "listings_bucket_user_delete" ON storage.objects FOR DELETE
TO authenticated USING (bucket_id = 'listings' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "stores_bucket_public_read" ON storage.objects;
CREATE POLICY "stores_bucket_public_read" ON storage.objects FOR SELECT
TO anon, authenticated USING (bucket_id = 'stores');

DROP POLICY IF EXISTS "stores_bucket_user_upload" ON storage.objects;
CREATE POLICY "stores_bucket_user_upload" ON storage.objects FOR INSERT
TO authenticated WITH CHECK (bucket_id = 'stores' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "stores_bucket_user_manage" ON storage.objects;
CREATE POLICY "stores_bucket_user_manage" ON storage.objects FOR UPDATE
TO authenticated USING (bucket_id = 'stores' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "stores_bucket_user_delete" ON storage.objects;
CREATE POLICY "stores_bucket_user_delete" ON storage.objects FOR DELETE
TO authenticated USING (bucket_id = 'stores' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars_bucket_public_read" ON storage.objects;
CREATE POLICY "avatars_bucket_public_read" ON storage.objects FOR SELECT
TO anon, authenticated USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_bucket_user_upload" ON storage.objects;
CREATE POLICY "avatars_bucket_user_upload" ON storage.objects FOR INSERT
TO authenticated WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars_bucket_user_manage" ON storage.objects;
CREATE POLICY "avatars_bucket_user_manage" ON storage.objects FOR UPDATE
TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars_bucket_user_delete" ON storage.objects;
CREATE POLICY "avatars_bucket_user_delete" ON storage.objects FOR DELETE
TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
