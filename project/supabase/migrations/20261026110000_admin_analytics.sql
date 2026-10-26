-- Time-series analytics for the admin control center.
-- admin_dashboard_summary() returns point-in-time counts; this function adds
-- the growth series and distributions the analytics views need, in one
-- round-trip. SECURITY DEFINER keeps the aggregates fast while RLS gates the
-- entry point to active admin team members only.

create or replace function public.admin_analytics_summary(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days int;
  v_start date;
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Administrator only' using errcode = '42501';
  end if;

  v_days := greatest(7, least(180, coalesce(p_days, 30)));
  v_start := current_date - (v_days - 1);

  select jsonb_build_object(
    'days', v_days,
    'start_date', v_start,
    'series', (
      with days as (
        select generate_series(
          v_start::timestamp,
          current_date::timestamp,
          interval '1 day'
        )::date as day
      ),
      u as (
        select created_at::date as day, count(*) as total
        from public.profiles
        where created_at >= v_start
          and created_at < current_date + interval '1 day'
        group by 1
      ),
      l as (
        select created_at::date as day,
               count(*) as total,
               count(*) filter (where status = 'approved') as approved,
               count(*) filter (where status = 'rejected') as rejected,
               coalesce(sum(views), 0) as views
        from public.listings
        where created_at >= v_start
          and created_at < current_date + interval '1 day'
        group by 1
      )
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'day', days.day,
          'users', coalesce(u.total, 0),
          'listings', coalesce(l.total, 0),
          'approved', coalesce(l.approved, 0),
          'rejected', coalesce(l.rejected, 0),
          'views', coalesce(l.views, 0)
        ) order by days.day
      ), '[]'::jsonb)
      from days
      left join u on u.day = days.day
      left join l on l.day = days.day
    ),
    'wilayas', (
      select coalesce(jsonb_agg(
        jsonb_build_object('wilaya', wilaya, 'total', total)
        order by total desc
      ), '[]'::jsonb)
      from (
        select wilaya, count(*) as total
        from public.listings
        where status = 'approved'
        group by wilaya
        order by total desc
        limit 10
      ) w
    ),
    'period_users', (
      select count(*)
      from public.profiles
      where created_at >= v_start
        and created_at < current_date + interval '1 day'
    ),
    'period_listings', (
      select count(*)
      from public.listings
      where created_at >= v_start
        and created_at < current_date + interval '1 day'
    ),
    'period_revenue', (
      select coalesce(sum(amount), 0)
      from public.payments
      where status = 'paid'
        and created_at >= v_start
        and created_at < current_date + interval '1 day'
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_analytics_summary(int) from public;
revoke all on function public.admin_analytics_summary(int) from anon;
grant execute on function public.admin_analytics_summary(int) to authenticated;
