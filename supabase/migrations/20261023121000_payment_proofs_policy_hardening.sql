/*
  DZ Marine - payment receipt storage hardening.

  The bucket was already private and had owner/admin policies. Receipts are
  evidence, so once uploaded only administrators may replace or delete an
  object. The payment owner can still upload a replacement object and attach
  its path through attach_payment_proof().
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "payment_proofs_owner_read" ON storage.objects;
CREATE POLICY "payment_proofs_owner_read" ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
  )
);

DROP POLICY IF EXISTS "payment_proofs_owner_upload" ON storage.objects;
CREATE POLICY "payment_proofs_owner_upload" ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
  )
);

DROP POLICY IF EXISTS "payment_proofs_owner_update" ON storage.objects;
DROP POLICY IF EXISTS "payment_proofs_admin_update" ON storage.objects;
CREATE POLICY "payment_proofs_admin_update" ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.is_admin()
)
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND public.is_admin()
);

DROP POLICY IF EXISTS "payment_proofs_owner_delete" ON storage.objects;
DROP POLICY IF EXISTS "payment_proofs_admin_delete" ON storage.objects;
CREATE POLICY "payment_proofs_admin_delete" ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.is_admin()
);

NOTIFY pgrst, 'reload schema';
