/*
  Privacy hardening: stop exposing moderation notes to every visitor.

  `profiles` is publicly readable (profiles_public_read), and it previously
  contained `ban_reason`. That meant anyone could read the moderation note of
  any restricted account. The admin-only `bans` table already stores the same
  information, so this migration:

  1. copies legacy reasons into `bans` (without overwriting existing ones),
  2. drops `profiles.ban_reason`,
  3. asks PostgREST to reload its schema cache.

  The frontend now reads reasons from `bans` (admin RLS) instead of `profiles`.
*/

DO $$
DECLARE
  has_reason boolean;
  has_bans boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'ban_reason'
  ) INTO has_reason;

  SELECT to_regclass('public.bans') IS NOT NULL INTO has_bans;

  IF has_reason THEN
    IF NOT has_bans THEN
      RAISE EXCEPTION 'public.bans is missing; apply the community migration first';
    END IF;

    INSERT INTO public.bans (user_id, reason, active)
    SELECT p.id, p.ban_reason, true
    FROM public.profiles p
    WHERE p.ban_reason IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM public.bans b
        WHERE b.user_id = p.id AND b.active = true
      );

    UPDATE public.bans b
    SET reason = p.ban_reason
    FROM public.profiles p
    WHERE b.user_id = p.id
      AND b.active = true
      AND b.reason IS NULL
      AND p.ban_reason IS NOT NULL;
  END IF;
END $$;

ALTER TABLE public.profiles DROP COLUMN IF EXISTS ban_reason;

NOTIFY pgrst, 'reload schema';
