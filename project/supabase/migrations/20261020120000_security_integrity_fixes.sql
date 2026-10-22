/*
# Security & integrity fixes (2026-10-20)

This migration is additive and idempotent. It does not rewrite previously
applied migrations.

1. Phone numbers
- get_listing_phone(uuid): exposes only the phone attached to an approved
  listing, replacing the broken direct SELECT on user_contacts.
- increment_view / increment_phone_clicks only count approved listings.

2. Messaging
- messages added to the realtime publication.
- recipients can mark messages as read (sender-only UPDATE policy was wrong).
- a trigger guarantees a recipient may only change is_read.

3. Visibility & reviews
- listing_images are only readable for approved listings (or by owner/admin).
- one store review per (store, user); store owners can no longer delete
  customer reviews; authors can update their review.

4. Subscriptions
- new "pending" status for paid subscriptions awaiting payment confirmation.
- users cannot self-activate a paid subscription.
- marking a payment as paid activates its subscription automatically.
- at most one active subscription per user.

5. Storage
- buckets get a 5 MB limit and an image-only MIME allow-list.

6. Operations
- expire_listings() marks overdue listings; scheduled with pg_cron when available.
- admin_listing_totals() avoids downloading every listing to sum counters.

7. Account bootstrap
- the first random signup no longer becomes admin automatically.
- data cleanup for the corrupted seed strings.
*/

-- ============================================================
-- 1. Phone access + counters
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_listing_phone(p_listing_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT uc.phone FROM public.user_contacts uc WHERE uc.id = l.contact_id),
    (SELECT uc.phone FROM public.user_contacts uc
      WHERE uc.user_id = l.user_id
      ORDER BY uc.is_primary DESC, uc.created_at ASC
      LIMIT 1)
  )
  FROM public.listings l
  WHERE l.id = p_listing_id
    AND (l.status = 'approved' OR l.user_id = auth.uid() OR public.is_admin());
$$;
REVOKE ALL ON FUNCTION public.get_listing_phone(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_listing_phone(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.increment_view(p_listing_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.listings
  SET views = views + 1
  WHERE id = p_listing_id AND status = 'approved';
$$;
GRANT EXECUTE ON FUNCTION public.increment_view(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.increment_phone_clicks(p_listing_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.listings
  SET phone_clicks = phone_clicks + 1
  WHERE id = p_listing_id AND status = 'approved';
$$;
GRANT EXECUTE ON FUNCTION public.increment_phone_clicks(uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "views_insert_anyone" ON public.listing_views;
CREATE POLICY "views_insert_anyone" ON public.listing_views FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.listings l
    WHERE l.id = listing_id AND l.status = 'approved'
  )
);

-- ============================================================
-- 2. Messaging: realtime + read receipts
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END $$;

DROP POLICY IF EXISTS "messages_recipient_update" ON public.messages;
CREATE POLICY "messages_recipient_update" ON public.messages FOR UPDATE
TO authenticated
USING (
  sender_id <> auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
  )
)
WITH CHECK (
  sender_id <> auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
  )
);

CREATE OR REPLACE FUNCTION public.protect_message_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Service-role/server contexts have no auth.uid(); leave them unrestricted.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS DISTINCT FROM OLD.sender_id THEN
    IF NEW.body IS DISTINCT FROM OLD.body
       OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
       OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Recipients may only mark messages as read';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_message ON public.messages;
CREATE TRIGGER trg_protect_message
BEFORE UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.protect_message_update();

-- ============================================================
-- 3. Visibility + review integrity
-- ============================================================
-- The original schema declared listings.store_id without a foreign key, so
-- PostgREST could not embed stores(...) and every listing query returned 400.
-- NOT VALID keeps legacy orphan rows from blocking the migration while still
-- enforcing the relationship for future writes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'public.listings'::regclass
      AND c.contype = 'f'
      AND a.attname = 'store_id'
  ) THEN
    ALTER TABLE public.listings
      ADD CONSTRAINT listings_store_id_fkey
      FOREIGN KEY (store_id) REFERENCES public.stores(id)
      ON DELETE SET NULL NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS listings_store_idx ON public.listings (store_id);

DROP POLICY IF EXISTS "images_public_read" ON public.listing_images;
CREATE POLICY "images_visible_read" ON public.listing_images FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.listings l
    WHERE l.id = listing_id
      AND (l.status = 'approved' OR l.user_id = auth.uid() OR public.is_admin())
  )
);

-- The unique index is created only when existing data is clean; otherwise the
-- migration logs a notice instead of failing on legacy duplicates.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'store_reviews_store_user_uidx'
  ) THEN
    BEGIN
      CREATE UNIQUE INDEX store_reviews_store_user_uidx
        ON public.store_reviews (store_id, user_id);
    EXCEPTION WHEN unique_violation THEN
      RAISE NOTICE 'store_reviews contains duplicates; unique index was not created';
    END;
  END IF;
END $$;

DROP POLICY IF EXISTS "reviews_author_delete" ON public.store_reviews;
CREATE POLICY "reviews_author_delete" ON public.store_reviews FOR DELETE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "comments_user_insert" ON public.listing_comments;
CREATE POLICY "comments_user_insert" ON public.listing_comments FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND public.can_interact(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.listings l
    WHERE l.id = listing_id AND l.status = 'approved'
  )
);

CREATE OR REPLACE FUNCTION public.protect_comment_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.listing_id IS DISTINCT FROM OLD.listing_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.is_hidden IS DISTINCT FROM OLD.is_hidden
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only the comment body may be edited';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_comment ON public.listing_comments;
CREATE TRIGGER trg_protect_comment
BEFORE UPDATE ON public.listing_comments
FOR EACH ROW EXECUTE FUNCTION public.protect_comment_update();

CREATE OR REPLACE FUNCTION public.protect_seller_review_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.seller_id IS DISTINCT FROM OLD.seller_id
     OR NEW.reviewer_id IS DISTINCT FROM OLD.reviewer_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'A review cannot be moved to another seller or reviewer';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_seller_review ON public.seller_reviews;
CREATE TRIGGER trg_protect_seller_review
BEFORE UPDATE ON public.seller_reviews
FOR EACH ROW EXECUTE FUNCTION public.protect_seller_review_update();

DROP POLICY IF EXISTS "reviews_author_update" ON public.store_reviews;
CREATE POLICY "reviews_author_update" ON public.store_reviews FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- One store per owner. A trigger is used (instead of a unique index) so legacy
-- duplicate rows do not make the migration fail.
CREATE OR REPLACE FUNCTION public.prevent_duplicate_store_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.stores
    WHERE owner_id = NEW.owner_id AND id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'This user already owns a store';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_one_store_per_owner ON public.stores;
CREATE TRIGGER trg_one_store_per_owner
BEFORE INSERT OR UPDATE OF owner_id ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.prevent_duplicate_store_owner();

-- ============================================================
-- 4. Subscriptions & payments
-- ============================================================
ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_status_check;
ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN ('pending','active','expired','cancelled'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'subscriptions_one_active_uidx'
  ) THEN
    BEGIN
      CREATE UNIQUE INDEX subscriptions_one_active_uidx
        ON public.subscriptions (user_id) WHERE status = 'active';
    EXCEPTION WHEN unique_violation THEN
      RAISE NOTICE 'Multiple active subscriptions exist; unique index was not created';
    END;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.protect_subscription_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  plan_price numeric;
  plan_days int;
BEGIN
  -- Admins and service-role/server contexts (no auth.uid) may set any status.
  IF public.is_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT price, duration_days INTO plan_price, plan_days
  FROM public.plans WHERE id = NEW.plan_id;

  IF TG_OP = 'INSERT' THEN
    -- Never trust client-supplied dates: derive them from the plan.
    NEW.starts_at := now();
    NEW.ends_at := now() + make_interval(days => COALESCE(plan_days, 30));

    -- Paid plans always start pending; free plans may start active.
    IF COALESCE(plan_price, 0) > 0 THEN
      NEW.status := 'pending';
    ELSIF NEW.status NOT IN ('active','pending','cancelled') THEN
      NEW.status := 'active';
    END IF;
  ELSE
    -- A user may cancel their own subscription, but never activate it or
    -- move its dates/plan.
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Subscription activation requires payment confirmation';
    END IF;
    IF NEW.plan_id IS DISTINCT FROM OLD.plan_id
       OR NEW.starts_at IS DISTINCT FROM OLD.starts_at
       OR NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
      RAISE EXCEPTION 'Subscription dates and plan are read-only';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_subscription ON public.subscriptions;
CREATE TRIGGER trg_protect_subscription
BEFORE INSERT OR UPDATE ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.protect_subscription_status();

DROP POLICY IF EXISTS "payments_own_insert" ON public.payments;
CREATE POLICY "payments_own_insert" ON public.payments FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin()
  OR (
    auth.uid() = user_id
    AND (
      subscription_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.subscriptions s
        WHERE s.id = subscription_id AND s.user_id = auth.uid()
      )
    )
  )
);

CREATE OR REPLACE FUNCTION public.enforce_payment_amount() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  plan_price numeric;
  plan_currency text;
BEGIN
  -- Admins and service-role/server contexts may record manual payments.
  IF public.is_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.subscription_id IS NOT NULL THEN
    SELECT p.price, p.currency INTO plan_price, plan_currency
    FROM public.subscriptions s
    JOIN public.plans p ON p.id = s.plan_id
    WHERE s.id = NEW.subscription_id AND s.user_id = auth.uid();

    IF plan_price IS NOT NULL THEN
      NEW.amount := plan_price;
      NEW.currency := plan_currency;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_payment_amount ON public.payments;
CREATE TRIGGER trg_enforce_payment_amount
BEFORE INSERT OR UPDATE OF amount, subscription_id ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.enforce_payment_amount();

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
    WHERE id = NEW.subscription_id AND status = 'pending';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_subscription_payment ON public.payments;
CREATE TRIGGER trg_sync_subscription_payment
AFTER UPDATE OF status ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.sync_subscription_on_payment();

-- ============================================================
-- 5. Storage limits
-- ============================================================
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/avif']
WHERE id IN ('listings','stores','avatars');

-- ============================================================
-- 6. Expiry job + admin totals
-- ============================================================
CREATE OR REPLACE FUNCTION public.expire_listings() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  affected integer;
BEGIN
  WITH updated AS (
    UPDATE public.listings
    SET status = 'expired'
    WHERE status = 'approved' AND expires_at < now()
    RETURNING 1
  )
  SELECT count(*) INTO affected FROM updated;
  RETURN affected;
END;
$$;
REVOKE ALL ON FUNCTION public.expire_listings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.expire_listings() TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    BEGIN
      PERFORM cron.schedule('expire-listings', '15 * * * *', 'SELECT public.expire_listings();');
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_cron schedule not created: %', SQLERRM;
    END;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron unavailable: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.admin_listing_totals()
RETURNS TABLE(total_views bigint, total_clicks bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator only';
  END IF;
  RETURN QUERY
    SELECT COALESCE(sum(l.views), 0)::bigint,
           COALESCE(sum(l.phone_clicks), 0)::bigint
    FROM public.listings l;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_listing_totals() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_listing_totals() TO authenticated;

-- ============================================================
-- 7. Account bootstrap + seed cleanup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    -- The reserved address becomes admin only after its email is confirmed,
    -- so an unverified signup can never take over the platform.
    CASE
      WHEN lower(NEW.email) = 'admin@dzmarine.dz'
       AND NEW.email_confirmed_at IS NOT NULL THEN 'admin'
      ELSE 'user'
    END
  );
  RETURN NEW;
END;
$$;

-- Promote the reserved account when it confirms its address later.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Admins and server-side auth flows (email verification has no end-user JWT)
  -- may change privileged columns; regular users still cannot.
  IF public.is_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
    RAISE EXCEPTION 'Only administrators can change role or verification';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.promote_confirmed_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'admin@dzmarine.dz' AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles
    SET role = 'admin'
    WHERE id = NEW.id AND role <> 'admin';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_confirmed
AFTER UPDATE OF email_confirmed_at ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.promote_confirmed_admin();

UPDATE public.directory_entries
SET content = replace(content, ',副本.', '.')
WHERE content LIKE '%副本%';

UPDATE public.directory_entries
SET name = replace(name, 'de的能力', 'de navigation')
WHERE name LIKE '%de的能力%';

UPDATE public.directory_entries
SET name = replace(name, 'de navigation de navigation', 'de navigation')
WHERE name LIKE '%de navigation de navigation%';

-- Ask PostgREST to refresh its schema cache so the new listings.store_id
-- relationship (and all new functions) are available immediately.
NOTIFY pgrst, 'reload schema';
