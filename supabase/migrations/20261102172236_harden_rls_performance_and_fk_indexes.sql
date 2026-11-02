-- Add indexes for all uncovered public foreign-key columns and make
-- auth.uid() initplans statement-scoped in RLS predicates without changing
-- policy roles, commands, or authorization expressions.

CREATE INDEX IF NOT EXISTS activity_logs_admin_id_idx ON public.activity_logs (admin_id);
CREATE INDEX IF NOT EXISTS admin_members_created_by_idx ON public.admin_members (created_by);
CREATE INDEX IF NOT EXISTS bans_banned_by_idx ON public.bans (banned_by);
CREATE INDEX IF NOT EXISTS bans_user_id_idx ON public.bans (user_id);
CREATE INDEX IF NOT EXISTS categories_parent_id_idx ON public.categories (parent_id);
CREATE INDEX IF NOT EXISTS listing_comments_user_id_idx ON public.listing_comments (user_id);
CREATE INDEX IF NOT EXISTS listing_phone_click_dedupe_viewer_id_idx ON public.listing_phone_click_dedupe (viewer_id);
CREATE INDEX IF NOT EXISTS listing_views_viewer_id_idx ON public.listing_views (viewer_id);
CREATE INDEX IF NOT EXISTS listings_contact_id_idx ON public.listings (contact_id);
CREATE INDEX IF NOT EXISTS messages_sender_id_idx ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS payments_subscription_id_idx ON public.payments (subscription_id);
CREATE INDEX IF NOT EXISTS reports_reporter_id_idx ON public.reports (reporter_id);
CREATE INDEX IF NOT EXISTS seller_reviews_reviewer_id_idx ON public.seller_reviews (reviewer_id);
CREATE INDEX IF NOT EXISTS subscriptions_plan_id_idx ON public.subscriptions (plan_id);

DO $$
DECLARE
  p record;
  using_expr text;
  check_expr text;
  alter_sql text;
BEGIN
  FOR p IN
    SELECT n.nspname, c.relname, pol.polname,
           pg_get_expr(pol.polqual, pol.polrelid) AS using_expr,
           pg_get_expr(pol.polwithcheck, pol.polrelid) AS check_expr
    FROM pg_policy pol
    JOIN pg_class c ON c.oid=pol.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public'
      AND (
        coalesce(pg_get_expr(pol.polqual, pol.polrelid),'') LIKE '%auth.uid()%'
        OR coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid),'') LIKE '%auth.uid()%'
      )
  LOOP
    using_expr := CASE WHEN p.using_expr IS NULL THEN NULL
      ELSE regexp_replace(p.using_expr, 'auth\.uid\(\)', '(select auth.uid())', 'g') END;
    check_expr := CASE WHEN p.check_expr IS NULL THEN NULL
      ELSE regexp_replace(p.check_expr, 'auth\.uid\(\)', '(select auth.uid())', 'g') END;
    alter_sql := format('ALTER POLICY %I ON %I.%I', p.polname, p.nspname, p.relname);
    IF using_expr IS NOT NULL THEN alter_sql := alter_sql || format(' USING (%s)', using_expr); END IF;
    IF check_expr IS NOT NULL THEN alter_sql := alter_sql || format(' WITH CHECK (%s)', check_expr); END IF;
    EXECUTE alter_sql;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
