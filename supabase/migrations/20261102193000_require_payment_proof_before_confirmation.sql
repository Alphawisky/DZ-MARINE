-- Require an existing, payment-specific private receipt before a pending
-- payment can transition to paid. Existing historical paid rows are untouched.

CREATE OR REPLACE FUNCTION public.attach_payment_proof(
  p_payment_id uuid,
  p_proof_path text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, storage, extensions, pg_temp
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_payment public.payments%ROWTYPE;
  v_path text := NULLIF(btrim(p_proof_path), '');
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_path IS NULL
     OR char_length(v_path) > 500
     OR position('..' IN v_path) > 0
     OR v_path !~* '[.](jpe?g|png|webp|pdf)$' THEN
    RAISE EXCEPTION 'Invalid proof path';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  IF v_payment.user_id IS DISTINCT FROM v_user THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment is not pending';
  END IF;

  IF v_path NOT LIKE v_user::text || '/' || p_payment_id::text || '/%' THEN
    RAISE EXCEPTION 'Invalid proof path';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'payment-proofs'
      AND o.name = v_path
  ) THEN
    RAISE EXCEPTION 'Payment proof object does not exist';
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

CREATE OR REPLACE FUNCTION public.require_payment_proof_before_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, storage, extensions, pg_temp
AS $function$
BEGIN
  -- Trusted backend/service-role operations have no end-user JWT identity.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'paid' AND OLD.status IS DISTINCT FROM 'paid' THEN
    IF NEW.proof_url IS NULL
       OR NEW.proof_url !~ ('^' || NEW.user_id::text || '/' || NEW.id::text || '/[^/]+[.](jpe?g|png|webp|pdf)$') THEN
      RAISE EXCEPTION 'A valid payment proof is required before confirmation' USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'payment-proofs'
        AND o.name = NEW.proof_url
    ) THEN
      RAISE EXCEPTION 'Payment proof file is missing from private storage' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_require_payment_proof_before_paid ON public.payments;
CREATE TRIGGER trg_require_payment_proof_before_paid
BEFORE UPDATE OF status ON public.payments
FOR EACH ROW
EXECUTE FUNCTION public.require_payment_proof_before_paid();
