/*
# DZ Marine — payment proof uploads

1. Payments
- Adds `proof_url` (private storage object path) and `proof_uploaded_at`.

2. Storage
- Creates a private `payment-proofs` bucket (5 MB, images/PDF only).
- Owners can read/upload/replace/delete files under their own user id.
- Admins can read/manage every receipt for payment review.

3. RPC
- attach_payment_proof() lets the owner of a pending payment attach/replace
  a receipt path. It validates ownership, payment status and the path prefix,
  so users cannot edit other payment columns directly.
*/

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS proof_url text,
  ADD COLUMN IF NOT EXISTS proof_uploaded_at timestamptz;

COMMENT ON COLUMN public.payments.proof_url IS
  'Object path inside the private payment-proofs storage bucket';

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
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "payment_proofs_owner_update" ON storage.objects;
CREATE POLICY "payment_proofs_owner_update" ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
  )
)
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
  )
);

DROP POLICY IF EXISTS "payment_proofs_owner_delete" ON storage.objects;
CREATE POLICY "payment_proofs_owner_delete" ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
  )
);

CREATE OR REPLACE FUNCTION public.attach_payment_proof(
  p_payment_id uuid,
  p_proof_path text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_payment public.payments%ROWTYPE;
  v_path text := NULLIF(btrim(p_proof_path), '');
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_path IS NULL
     OR char_length(v_path) > 500
     OR position('..' IN v_path) > 0
     OR v_path !~* '\.(jpe?g|png|webp|pdf)$' THEN
    RAISE EXCEPTION 'Invalid proof path';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  IF v_payment.user_id <> v_user THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment is not pending';
  END IF;

  IF v_path NOT LIKE v_payment.user_id::text || '/%' THEN
    RAISE EXCEPTION 'Invalid proof path';
  END IF;

  UPDATE public.payments
  SET proof_url = v_path,
      proof_uploaded_at = now()
  WHERE id = p_payment_id;

  RETURN jsonb_build_object(
    'payment_id', p_payment_id,
    'proof_url', v_path,
    'proof_uploaded_at', now()
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.attach_payment_proof(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_payment_proof(uuid, text) TO authenticated;
