/*
  DZ MARINE - scope admin dashboard RPC output to the caller's permissions.

  Keep the overview available to active administrators, but return zero for
  metrics belonging to sections they cannot manage. Dedicated analytics and
  listing-total RPCs require view_stats. Navigation badges are permission-scoped.
  Authorization is enforced server-side; UI tab visibility is not trusted.
*/

CREATE OR REPLACE FUNCTION public.admin_dashboard_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  result jsonb;
  can_users boolean := public.is_admin() AND public.has_admin_permission('manage_users');
  can_listings boolean := public.is_admin() AND public.has_admin_permission('manage_listings');
  can_stores boolean := public.is_admin() AND public.has_admin_permission('manage_stores');
  can_reports boolean := public.is_admin() AND public.has_admin_permission('manage_reports');
  can_comments boolean := public.is_admin() AND public.has_admin_permission('manage_comments');
  can_stats boolean := public.is_admin() AND public.has_admin_permission('view_stats');
  can_payments boolean := public.is_admin() AND public.has_admin_permission('manage_payments');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator only' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'users', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles) ELSE 0 END,
    'listings_total', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings) ELSE 0 END,
    'listings', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status <> 'pending') ELSE 0 END,
    'pending', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'pending') ELSE 0 END,
    'draft', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'draft') ELSE 0 END,
    'approved', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'approved') ELSE 0 END,
    'rejected', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'rejected') ELSE 0 END,
    'expired', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE status = 'expired') ELSE 0 END,
    'featured', CASE WHEN can_listings THEN (SELECT count(*) FROM public.listings WHERE is_featured = true) ELSE 0 END,
    'stores', CASE WHEN can_stores THEN (SELECT count(*) FROM public.stores) ELSE 0 END,
    'reports', CASE WHEN can_reports THEN (SELECT count(*) FROM public.reports WHERE status = 'open') ELSE 0 END,
    'reviews', CASE WHEN can_stores THEN (SELECT count(*) FROM public.store_reviews) ELSE 0 END,
    'views', CASE WHEN can_stats THEN (SELECT coalesce(sum(views), 0) FROM public.listings) ELSE 0 END,
    'phone_clicks', CASE WHEN can_stats THEN (SELECT coalesce(sum(phone_clicks), 0) FROM public.listings) ELSE 0 END,
    'comments', CASE WHEN can_comments THEN (SELECT count(*) FROM public.listing_comments) ELSE 0 END,
    'hidden_comments', CASE WHEN can_comments THEN (SELECT count(*) FROM public.listing_comments WHERE is_hidden = true) ELSE 0 END,
    'seller_reviews', CASE WHEN can_stores THEN (SELECT count(*) FROM public.seller_reviews) ELSE 0 END,
    'conversations', (SELECT count(*) FROM public.conversations WHERE buyer_id = auth.uid() OR seller_id = auth.uid()),
    'messages', (
      SELECT count(*) FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE c.buyer_id = auth.uid() OR c.seller_id = auth.uid()
    ),
    'unread_messages', (
      SELECT count(*) FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
        AND m.is_read = false AND m.sender_id <> auth.uid()
    ),
    'verified_users', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles WHERE is_verified = true) ELSE 0 END,
    'verified_stores', CASE WHEN can_stores THEN (SELECT count(*) FROM public.stores WHERE is_verified = true) ELSE 0 END,
    'admins', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles WHERE role = 'admin') ELSE 0 END,
    'banned_users', CASE WHEN can_users THEN (SELECT count(*) FROM public.profiles WHERE is_banned = true) ELSE 0 END,
    'pending_payments', CASE WHEN can_payments THEN (SELECT count(*) FROM public.payments WHERE status = 'pending') ELSE 0 END,
    'paid_revenue', CASE WHEN can_payments THEN (SELECT coalesce(sum(amount), 0) FROM public.payments WHERE status = 'paid') ELSE 0 END,
    'active_promotions', CASE WHEN can_payments THEN (SELECT count(*) FROM public.listing_promotions WHERE status = 'active') ELSE 0 END,
    'pending_promotions', CASE WHEN can_payments THEN (SELECT count(*) FROM public.listing_promotions WHERE status = 'pending') ELSE 0 END,
    'categories', CASE WHEN can_listings THEN coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'slug', c.slug, 'name_ar', c.name_ar, 'name_fr', c.name_fr,
          'name_en', c.name_en, 'total', coalesce(counts.total, 0)
        ) ORDER BY c.sort_order, c.slug
      )
      FROM public.categories c
      LEFT JOIN (
        SELECT category_id, count(*) AS total
        FROM public.listings
        WHERE status = 'approved' AND expires_at > now()
        GROUP BY category_id
      ) counts ON counts.category_id = c.id
      WHERE c.is_active = true
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO result;

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_analytics_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_days integer;
  v_start date;
  result jsonb;
BEGIN
  IF NOT public.is_admin() OR NOT public.has_admin_permission('view_stats') THEN
    RAISE EXCEPTION 'Statistics permission required' USING ERRCODE = '42501';
  END IF;

  v_days := greatest(7, least(180, coalesce(p_days, 30)));
  v_start := current_date - (v_days - 1);

  SELECT jsonb_build_object(
    'days', v_days,
    'start_date', v_start,
    'series', (
      WITH days AS (
        SELECT generate_series(v_start::timestamp, current_date::timestamp, interval '1 day')::date AS day
      ),
      u AS (
        SELECT created_at::date AS day, count(*) AS total
        FROM public.profiles
        WHERE created_at >= v_start AND created_at < current_date + interval '1 day'
        GROUP BY 1
      ),
      l AS (
        SELECT created_at::date AS day, count(*) AS total,
          count(*) FILTER (WHERE status = 'approved') AS approved,
          count(*) FILTER (WHERE status = 'rejected') AS rejected,
          coalesce(sum(views), 0) AS views
        FROM public.listings
        WHERE created_at >= v_start AND created_at < current_date + interval '1 day'
        GROUP BY 1
      )
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'day', days.day, 'users', coalesce(u.total, 0),
        'listings', coalesce(l.total, 0), 'approved', coalesce(l.approved, 0),
        'rejected', coalesce(l.rejected, 0), 'views', coalesce(l.views, 0)
      ) ORDER BY days.day), '[]'::jsonb)
      FROM days LEFT JOIN u ON u.day = days.day LEFT JOIN l ON l.day = days.day
    ),
    'wilayas', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('wilaya', wilaya, 'total', total) ORDER BY total DESC), '[]'::jsonb)
      FROM (
        SELECT wilaya, count(*) AS total FROM public.listings
        WHERE status = 'approved' GROUP BY wilaya ORDER BY total DESC LIMIT 10
      ) w
    ),
    'period_users', (
      SELECT count(*) FROM public.profiles
      WHERE created_at >= v_start AND created_at < current_date + interval '1 day'
    ),
    'period_listings', (
      SELECT count(*) FROM public.listings
      WHERE created_at >= v_start AND created_at < current_date + interval '1 day'
    ),
    'period_revenue', (
      SELECT coalesce(sum(amount), 0) FROM public.payments
      WHERE status = 'paid' AND created_at >= v_start AND created_at < current_date + interval '1 day'
    )
  ) INTO result;

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_listing_totals()
RETURNS TABLE(total_views bigint, total_clicks bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.is_admin() OR NOT public.has_admin_permission('view_stats') THEN
    RAISE EXCEPTION 'Statistics permission required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT coalesce(sum(l.views), 0)::bigint, coalesce(sum(l.phone_clicks), 0)::bigint
  FROM public.listings l;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_navigation_counts()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator only' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'pending_listings', CASE WHEN public.has_admin_permission('manage_listings')
      THEN (SELECT count(*) FROM public.listings WHERE status = 'pending') ELSE 0 END,
    'open_reports', CASE WHEN public.has_admin_permission('manage_reports')
      THEN (SELECT count(*) FROM public.reports WHERE status = 'open') ELSE 0 END,
    'pending_payments', CASE WHEN public.has_admin_permission('manage_payments')
      THEN (SELECT count(*) FROM public.payments WHERE status = 'pending') ELSE 0 END,
    'pending_promotions', CASE WHEN public.has_admin_permission('manage_payments')
      THEN (SELECT count(*) FROM public.listing_promotions WHERE status = 'pending') ELSE 0 END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_dashboard_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_summary() TO authenticated;
REVOKE ALL ON FUNCTION public.admin_analytics_summary(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_analytics_summary(integer) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_listing_totals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_listing_totals() TO authenticated;
REVOKE ALL ON FUNCTION public.admin_navigation_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_navigation_counts() TO authenticated;

NOTIFY pgrst, 'reload schema';
