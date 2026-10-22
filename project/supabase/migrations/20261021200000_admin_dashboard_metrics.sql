-- Fast, read-only metrics for the admin control center.
-- The old admin page issued dozens of sequential queries on every action.
-- These SECURITY DEFINER functions return the same aggregates in one round-trip
-- and are restricted to active admin team members (or public listing counts).

create or replace function public.admin_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Administrator only' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'listings_total', (select count(*) from public.listings),
    'listings', (select count(*) from public.listings where status <> 'pending'),
    'pending', (select count(*) from public.listings where status = 'pending'),
    'draft', (select count(*) from public.listings where status = 'draft'),
    'approved', (select count(*) from public.listings where status = 'approved'),
    'rejected', (select count(*) from public.listings where status = 'rejected'),
    'expired', (select count(*) from public.listings where status = 'expired'),
    'featured', (select count(*) from public.listings where is_featured = true),
    'stores', (select count(*) from public.stores),
    'reports', (select count(*) from public.reports where status = 'open'),
    'reviews', (select count(*) from public.store_reviews),
    'views', (select coalesce(sum(views), 0) from public.listings),
    'phone_clicks', (select coalesce(sum(phone_clicks), 0) from public.listings),
    'comments', (select count(*) from public.listing_comments),
    'hidden_comments', (select count(*) from public.listing_comments where is_hidden = true),
    'seller_reviews', (select count(*) from public.seller_reviews),
    'conversations', (select count(*) from public.conversations),
    'messages', (select count(*) from public.messages),
    'unread_messages', (select count(*) from public.messages where is_read = false),
    'verified_users', (select count(*) from public.profiles where is_verified = true),
    'verified_stores', (select count(*) from public.stores where is_verified = true),
    'admins', (select count(*) from public.profiles where role = 'admin'),
    'banned_users', (select count(*) from public.profiles where is_banned = true),
    'pending_payments', (select count(*) from public.payments where status = 'pending'),
    'paid_revenue', (select coalesce(sum(amount), 0) from public.payments where status = 'paid'),
    'active_promotions', (select count(*) from public.listing_promotions where status = 'active'),
    'pending_promotions', (select count(*) from public.listing_promotions where status = 'pending'),
    'categories', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'slug', c.slug,
          'name_ar', c.name_ar,
          'name_fr', c.name_fr,
          'name_en', c.name_en,
          'total', coalesce(counts.total, 0)
        )
        order by c.sort_order, c.slug
      )
      from public.categories c
      left join (
        select category_id, count(*) as total
        from public.listings
        where status = 'approved' and expires_at > now()
        group by category_id
      ) counts on counts.category_id = c.id
      where c.is_active = true
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_dashboard_summary() from public;
revoke all on function public.admin_dashboard_summary() from anon;
grant execute on function public.admin_dashboard_summary() to authenticated;

create or replace function public.admin_navigation_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Administrator only' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'pending_listings', (select count(*) from public.listings where status = 'pending'),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'pending_payments', (select count(*) from public.payments where status = 'pending'),
    'pending_promotions', (select count(*) from public.listing_promotions where status = 'pending')
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_navigation_counts() from public;
revoke all on function public.admin_navigation_counts() from anon;
grant execute on function public.admin_navigation_counts() to authenticated;

-- Public, aggregate-only counts used by the home page category tabs.
create or replace function public.category_listing_counts()
returns table(category_id uuid, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  select l.category_id, count(*)::bigint
  from public.listings l
  where l.status = 'approved'
    and l.expires_at > now()
  group by l.category_id;
$$;

revoke all on function public.category_listing_counts() from public;
grant execute on function public.category_listing_counts() to anon;
grant execute on function public.category_listing_counts() to authenticated;
