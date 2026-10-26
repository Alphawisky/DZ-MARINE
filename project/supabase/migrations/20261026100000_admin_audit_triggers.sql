-- Server-enforced audit trail for the admin control center.
-- Until now audit rows were inserted by the client only; an admin could skip
-- them. These triggers log every admin-driven change to sensitive tables
-- directly in the database. Regular user activity is never logged, and the
-- activity_logs table keeps its existing protections (admin read/insert,
-- owner-only delete).

create or replace function public.admin_audit_row()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  old_row jsonb;
  new_row jsonb;
  changed text[];
begin
  -- Only admin sessions are audited; user-driven changes are ignored.
  if auth.uid() is null or not public.is_admin() then
    return null;
  end if;

  if TG_OP = 'DELETE' then
    old_row := to_jsonb(OLD);
  else
    new_row := to_jsonb(NEW);
    if TG_OP = 'UPDATE' then
      old_row := to_jsonb(OLD);
      select array_agg(key order by key)
      into changed
      from jsonb_object_keys(new_row) as k(key)
      where key not in ('updated_at', 'created_at', 'refreshed_at')
        and (new_row -> key) is distinct from (old_row -> key);
      -- No-op updates (touch-only) are not audited.
      if changed is null then
        return null;
      end if;
    end if;
  end if;

  insert into public.activity_logs (admin_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    lower(TG_OP) || '_' || TG_TABLE_NAME,
    TG_TABLE_NAME,
    coalesce(
      new_row ->> 'id',
      old_row ->> 'id',
      new_row ->> 'key',
      old_row ->> 'key'
    ),
    jsonb_build_object(
      'op', TG_OP,
      'source', 'trigger',
      'changed', to_jsonb(changed)
    )
  );

  return null;
end;
$$;

-- Attach the audit trigger to every sensitive table managed from the
-- control center. drop-if-exists keeps this migration idempotent.
do $$
declare
  target text;
begin
  foreach target in array array[
    'listings',
    'profiles',
    'stores',
    'payments',
    'plans',
    'subscriptions',
    'site_settings',
    'admin_members',
    'listing_promotions',
    'directory_entries',
    'listing_comments'
  ]
  loop
    execute format('drop trigger if exists trg_admin_audit on public.%I;', target);
    execute format(
      'create trigger trg_admin_audit
         after insert or update or delete
         on public.%I
         for each row execute function public.admin_audit_row();',
      target
    );
  end loop;
end;
$$;

-- Row values are logged as summaries only (op + changed column names), so the
-- audit trail never duplicates sensitive payloads.
