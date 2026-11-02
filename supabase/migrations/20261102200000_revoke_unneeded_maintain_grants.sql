-- API roles need ordinary CRUD grants subject to RLS, not database
-- maintenance privileges. Keep service_role and postgres unchanged.
REVOKE MAINTAIN ON TABLE
  public.payments,
  public.messages,
  public.conversations,
  public.notifications,
  public.reports,
  public.stores,
  public.user_contacts
FROM anon, authenticated;
