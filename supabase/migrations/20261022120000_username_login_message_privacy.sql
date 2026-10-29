-- ============================================================
-- DZ Marine — username login, private user messages, and new-user alerts.
--
-- 1. Adds a unique, case-insensitive username to profiles and backfills
--    existing accounts from their auth email prefix.
-- 2. Adds the two public RPCs needed by the sign-in form:
--      - username_available(username)
--      - resolve_login_email(username)
--    The latter is intentionally narrow: it only resolves an existing
--    username to the auth email so the client can call Supabase Auth's
--    password verification. It never returns profile data.
-- 3. Updates handle_new_user() to persist the chosen (or generated) username.
-- 4. Removes the admin-wide message notification trigger and its historical
--    notifications. Admins only see conversations they participate in.
-- 5. Removes the admin read bypass from conversations/messages RLS.
-- 6. Adds an admin notification whenever a new profile is created.
-- 7. Makes the admin dashboard message counters reflect the admin's own
--    conversations rather than every conversation on the platform.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Username column + existing account backfill
-- ------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;

-- Normalise any pre-existing value and discard values that cannot be kept.
UPDATE public.profiles
SET username = lower(btrim(username))
WHERE username IS NOT NULL;

UPDATE public.profiles
SET username = NULL
WHERE username IS NOT NULL
  AND username !~ '^[a-z0-9_]{3,30}$';

DO $$
DECLARE
  profile_row record;
  base text;
  candidate text;
  suffix integer;
BEGIN
  FOR profile_row IN
    SELECT p.id, lower(coalesce(u.email, '')) AS email
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE p.username IS NULL
  LOOP
    base := lower(split_part(profile_row.email, '@', 1));
    base := regexp_replace(base, '[^a-z0-9_]+', '_', 'g');
    base := trim(both '_' from base);

    IF base = '' OR length(base) < 3 THEN
      base := 'user_' || left(replace(profile_row.id::text, '-', ''), 8);
    END IF;

    base := left(base, 20);
    candidate := base;
    suffix := 0;

    WHILE EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE lower(username) = candidate
        AND id <> profile_row.id
    ) LOOP
      suffix := suffix + 1;
      candidate := left(base, 20) || '_' || suffix::text;
    END LOOP;

    UPDATE public.profiles
    SET username = candidate
    WHERE id = profile_row.id;
  END LOOP;
END $$;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_username_format_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_format_check
  CHECK (username IS NULL OR username ~ '^[a-z0-9_]{3,30}$');

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

-- Keep usernames lowercase even when a client or an admin writes them.
CREATE OR REPLACE FUNCTION public.normalize_profile_username()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.username IS NOT NULL THEN
    NEW.username := lower(btrim(NEW.username));
    IF NEW.username = '' THEN
      NEW.username := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_profile_username ON public.profiles;
CREATE TRIGGER trg_normalize_profile_username
BEFORE INSERT OR UPDATE OF username ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.normalize_profile_username();

-- ------------------------------------------------------------
-- 2. Login helpers
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.username_available(p_username text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p_username IS NOT NULL
    AND lower(btrim(p_username)) ~ '^[a-z0-9_]{3,30}$'
    AND NOT EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE lower(username) = lower(btrim(p_username))
        AND (auth.uid() IS NULL OR id <> auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.username_available(text) TO anon;
GRANT EXECUTE ON FUNCTION public.username_available(text) TO authenticated;

-- Returns only the auth email needed by signInWithPassword. The function is
-- limited to a single exact username lookup and is rate-limited by Supabase
-- Auth / PostgREST on the platform side.
CREATE OR REPLACE FUNCTION public.resolve_login_email(p_username text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.email
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE lower(p.username) = lower(btrim(p_username))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO anon;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO authenticated;

-- ------------------------------------------------------------
-- 3. New accounts: persist username + Free subscription
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  requested_username text;
  base_username text;
  candidate text;
  suffix integer := 0;
BEGIN
  requested_username := lower(btrim(coalesce(NEW.raw_user_meta_data ->> 'username', '')));

  IF requested_username ~ '^[a-z0-9_]{3,30}$' THEN
    candidate := requested_username;
  ELSE
    base_username := lower(coalesce(
      NEW.raw_user_meta_data ->> 'full_name',
      split_part(coalesce(NEW.email, ''), '@', 1)
    ));
    base_username := regexp_replace(base_username, '[^a-z0-9_]+', '_', 'g');
    base_username := trim(both '_' from base_username);

    IF base_username = '' OR length(base_username) < 3 THEN
      base_username := 'user_' || left(replace(NEW.id::text, '-', ''), 8);
    END IF;

    base_username := left(base_username, 20);
    candidate := base_username;

    WHILE EXISTS (
      SELECT 1 FROM public.profiles WHERE lower(username) = candidate
    ) LOOP
      suffix := suffix + 1;
      candidate := left(base_username, 20) || '_' || suffix::text;
    END LOOP;
  END IF;

  INSERT INTO public.profiles (id, full_name, username, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(coalesce(NEW.email, ''), '@', 1)),
    candidate,
    CASE
      WHEN lower(NEW.email) = 'admin@dzmarine.dz'
       AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
      ELSE 'user'
    END
  );

  PERFORM public.ensure_free_subscription(NEW.id);

  RETURN NEW;
END;
$function$;

-- ------------------------------------------------------------
-- 4. Remove the old admin-wide message notifications
-- ------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_admin_notify_message ON public.messages;
DROP FUNCTION IF EXISTS public.notify_admins_new_message();

-- Historical rows created by that trigger include private message bodies.
DELETE FROM public.notifications
WHERE title = 'رسالة جديدة في المنصة'
   OR link LIKE '/messages/%';

-- ------------------------------------------------------------
-- 5. Conversations/messages are participant-only, including for admins
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "conversations_participant_read" ON public.conversations;
CREATE POLICY "conversations_participant_read" ON public.conversations FOR SELECT
TO authenticated
USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "messages_participant_read" ON public.messages;
CREATE POLICY "messages_participant_read" ON public.messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
  )
);

-- ------------------------------------------------------------
-- 6. Notify admins about every new account
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_admins_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_record record;
  display_name text;
BEGIN
  display_name := COALESCE(NULLIF(NEW.full_name, ''), 'مستخدم جديد');

  FOR admin_record IN
    SELECT id
    FROM public.profiles
    WHERE role = 'admin'
      AND id <> NEW.id
  LOOP
    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (
      admin_record.id,
      'مستخدم جديد على المنصة',
      display_name || CASE WHEN NEW.username IS NOT NULL THEN ' (@' || NEW.username || ')' ELSE '' END,
      '/admin?tab=users'
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_notify_new_user ON public.profiles;
CREATE TRIGGER trg_admin_notify_new_user
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_new_user();

-- ------------------------------------------------------------
-- 7. Admin dashboard message counters = the admin's own inbox
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator only' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'users', (SELECT count(*) FROM public.profiles),
    'listings_total', (SELECT count(*) FROM public.listings),
    'listings', (SELECT count(*) FROM public.listings WHERE status <> 'pending'),
    'pending', (SELECT count(*) FROM public.listings WHERE status = 'pending'),
    'draft', (SELECT count(*) FROM public.listings WHERE status = 'draft'),
    'approved', (SELECT count(*) FROM public.listings WHERE status = 'approved'),
    'rejected', (SELECT count(*) FROM public.listings WHERE status = 'rejected'),
    'expired', (SELECT count(*) FROM public.listings WHERE status = 'expired'),
    'featured', (SELECT count(*) FROM public.listings WHERE is_featured = true),
    'stores', (SELECT count(*) FROM public.stores),
    'reports', (SELECT count(*) FROM public.reports WHERE status = 'open'),
    'reviews', (SELECT count(*) FROM public.store_reviews),
    'views', (SELECT coalesce(sum(views), 0) FROM public.listings),
    'phone_clicks', (SELECT coalesce(sum(phone_clicks), 0) FROM public.listings),
    'comments', (SELECT count(*) FROM public.listing_comments),
    'hidden_comments', (SELECT count(*) FROM public.listing_comments WHERE is_hidden = true),
    'seller_reviews', (SELECT count(*) FROM public.seller_reviews),
    'conversations', (
      SELECT count(*) FROM public.conversations
      WHERE buyer_id = auth.uid() OR seller_id = auth.uid()
    ),
    'messages', (
      SELECT count(*)
      FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE c.buyer_id = auth.uid() OR c.seller_id = auth.uid()
    ),
    'unread_messages', (
      SELECT count(*)
      FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
        AND m.is_read = false
        AND m.sender_id <> auth.uid()
    ),
    'verified_users', (SELECT count(*) FROM public.profiles WHERE is_verified = true),
    'verified_stores', (SELECT count(*) FROM public.stores WHERE is_verified = true),
    'admins', (SELECT count(*) FROM public.profiles WHERE role = 'admin'),
    'banned_users', (SELECT count(*) FROM public.profiles WHERE is_banned = true),
    'pending_payments', (SELECT count(*) FROM public.payments WHERE status = 'pending'),
    'paid_revenue', (SELECT coalesce(sum(amount), 0) FROM public.payments WHERE status = 'paid'),
    'active_promotions', (SELECT count(*) FROM public.listing_promotions WHERE status = 'active'),
    'pending_promotions', (SELECT count(*) FROM public.listing_promotions WHERE status = 'pending'),
    'categories', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'slug', c.slug,
          'name_ar', c.name_ar,
          'name_fr', c.name_fr,
          'name_en', c.name_en,
          'total', coalesce(counts.total, 0)
        )
        ORDER BY c.sort_order, c.slug
      )
      FROM public.categories c
      LEFT JOIN (
        SELECT category_id, count(*) AS total
        FROM public.listings
        WHERE status = 'approved' AND expires_at > now()
        GROUP BY category_id
      ) counts ON counts.category_id = c.id
      WHERE c.is_active = true
    ), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_dashboard_summary() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_dashboard_summary() FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_summary() TO authenticated;
