-- Remove the public username-existence oracle. Signup now relies on the unique
-- username index and resolves a collision inside the trusted auth user trigger.
REVOKE ALL ON FUNCTION public.username_available(text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  requested_username text;
  base_username text;
  candidate text;
  uid_suffix text;
  user_full_name text;
  suffix integer := 0;
BEGIN
  requested_username := pg_catalog.lower(
    pg_catalog.btrim(pg_catalog.coalesce(NEW.raw_user_meta_data ->> 'username', ''))
  );
  user_full_name := pg_catalog.coalesce(
    NEW.raw_user_meta_data ->> 'full_name',
    pg_catalog.split_part(pg_catalog.coalesce(NEW.email, ''), '@', 1)
  );

  IF requested_username ~ '^[a-z0-9_]{3,30}$' THEN
    candidate := requested_username;
  ELSE
    base_username := pg_catalog.lower(user_full_name);
    base_username := pg_catalog.regexp_replace(base_username, '[^a-z0-9_]+', '_', 'g');
    base_username := pg_catalog.btrim(base_username, '_');

    IF base_username = '' OR pg_catalog.length(base_username) < 3 THEN
      base_username := 'user_' || pg_catalog.left(pg_catalog.replace(NEW.id::text, '-', ''), 8);
    END IF;

    candidate := pg_catalog.left(base_username, 20);
  END IF;

  -- Keep the requested name when possible. The unique expression index remains
  -- the concurrency-safe authority; no preflight availability query is needed.
  INSERT INTO public.profiles (id, full_name, username, role)
  VALUES (
    NEW.id,
    user_full_name,
    candidate,
    CASE
      WHEN pg_catalog.lower(NEW.email) = 'admin@dzmarine.dz'
       AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
      ELSE 'user'
    END
  )
  ON CONFLICT (lower(username)) WHERE username IS NOT NULL DO NOTHING;

  -- A name may have been claimed between form submission and this trigger.
  -- Generate a deterministic, unique alternative without revealing the owner.
  IF NOT FOUND THEN
    base_username := candidate;
    uid_suffix := pg_catalog.left(pg_catalog.replace(NEW.id::text, '-', ''), 8);

    LOOP
      suffix := suffix + 1;
      IF suffix = 1 THEN
        candidate := pg_catalog.left(base_username, 21) || '_' || uid_suffix;
      ELSE
        candidate := pg_catalog.left(
          base_username,
          pg_catalog.greatest(3, 20 - pg_catalog.length(suffix::text))
        ) || '_' || uid_suffix || '_' || suffix::text;
      END IF;

      INSERT INTO public.profiles (id, full_name, username, role)
      VALUES (
        NEW.id,
        user_full_name,
        candidate,
        CASE
          WHEN pg_catalog.lower(NEW.email) = 'admin@dzmarine.dz'
           AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
          ELSE 'user'
        END
      )
      ON CONFLICT (lower(username)) WHERE username IS NOT NULL DO NOTHING;

      EXIT WHEN FOUND;
    END LOOP;
  END IF;

  PERFORM public.ensure_free_subscription(NEW.id);
  RETURN NEW;
END;
$function$;
