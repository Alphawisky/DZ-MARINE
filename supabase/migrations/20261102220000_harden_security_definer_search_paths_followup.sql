-- Harden SECURITY DEFINER functions in public that still used search_path=public.
-- The public schema remains available for existing unqualified references,
-- while pg_catalog is first and pg_temp is last to prevent object shadowing.
DO $migration$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND EXISTS (
        SELECT 1
        FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
        WHERE cfg = 'search_path=public'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %I.%I(%s) SET search_path = pg_catalog, public, extensions, pg_temp',
      f.nspname, f.proname, f.args
    );
  END LOOP;
END
$migration$;

ALTER FUNCTION public.protect_conversation_update()
  SET search_path = pg_catalog, public, extensions, pg_temp;

NOTIFY pgrst, 'reload schema';
