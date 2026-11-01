/*
  DZ MARINE - prevent direct API execution of trigger-only functions.

  PostgreSQL trigger functions are invoked by their attached triggers, not as
  ordinary RPC endpoints. Remove direct EXECUTE grants from API roles while
  leaving trigger definitions and their automatic execution unchanged.
*/
DO $migration$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prorettype = 'pg_catalog.trigger'::pg_catalog.regtype
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',
      fn.signature
    );
  END LOOP;
END;
$migration$;
