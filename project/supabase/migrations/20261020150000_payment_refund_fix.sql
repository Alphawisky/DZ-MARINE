/*
  Refund handling fix.

  The previous activation trigger only cancelled subscriptions that were still
  `pending`. If an admin refunded an already-paid (active) subscription, it
  stayed active. Cancel both pending and active subscriptions on refund/failure.
*/

CREATE OR REPLACE FUNCTION public.sync_subscription_on_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_days int;
BEGIN
  IF NEW.subscription_id IS NULL OR NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'paid' THEN
    SELECT p.duration_days INTO v_days
    FROM public.subscriptions s
    JOIN public.plans p ON p.id = s.plan_id
    WHERE s.id = NEW.subscription_id;

    UPDATE public.subscriptions
    SET status = 'active',
        starts_at = now(),
        ends_at = now() + make_interval(days => COALESCE(v_days, 30))
    WHERE id = NEW.subscription_id AND status = 'pending';
  ELSIF NEW.status IN ('failed','refunded') THEN
    UPDATE public.subscriptions
    SET status = 'cancelled'
    WHERE id = NEW.subscription_id AND status IN ('pending','active');
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
