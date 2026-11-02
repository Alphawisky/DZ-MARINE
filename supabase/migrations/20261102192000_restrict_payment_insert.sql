-- Payment rows must be created only by trusted subscription/promotion RPCs
-- or administrative server-side workflows, never directly by ordinary users.
DROP POLICY IF EXISTS payments_own_insert ON public.payments;
DROP POLICY IF EXISTS payments_admin_insert ON public.payments;

CREATE POLICY payments_admin_insert ON public.payments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());
