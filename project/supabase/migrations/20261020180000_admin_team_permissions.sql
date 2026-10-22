-- Admin team accounts and granular permissions.
-- The platform owner can create/update limited admin accounts from the admin panel.
-- Existing admin RLS continues to work for active team members, while team
-- management itself is restricted to the owner.

create table if not exists public.admin_members (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  is_owner boolean not null default false,
  permissions text[] not null default '{}'::text[],
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_members_permissions_check check (
    permissions <@ array[
      'view_stats',
      'manage_listings',
      'manage_stores',
      'manage_users',
      'manage_payments',
      'manage_plans',
      'manage_subscriptions',
      'manage_comments',
      'manage_reports',
      'manage_directory',
      'manage_settings'
    ]::text[]
  )
);

create index if not exists admin_members_active_idx
  on public.admin_members (is_active)
  where is_active = true;

alter table public.admin_members enable row level security;

create or replace function public.is_owner_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_members
    where user_id = auth.uid()
      and is_owner = true
      and is_active = true
  );
$$;

create or replace function public.current_admin_permissions()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case
    when am.is_owner then array[
      'view_stats',
      'manage_listings',
      'manage_stores',
      'manage_users',
      'manage_payments',
      'manage_plans',
      'manage_subscriptions',
      'manage_comments',
      'manage_reports',
      'manage_directory',
      'manage_settings'
    ]::text[]
    else am.permissions
  end
  from public.admin_members am
  where am.user_id = auth.uid()
    and am.is_active = true;
$$;

create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select am.is_owner or p_permission = any(am.permissions)
    from public.admin_members am
    where am.user_id = auth.uid()
      and am.is_active = true
  ), false);
$$;

-- RLS: members can read their own row, only the owner can manage the team.
drop policy if exists admin_members_self_read on public.admin_members;
create policy admin_members_self_read
  on public.admin_members
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_owner_admin());

drop policy if exists admin_members_owner_manage on public.admin_members;
create policy admin_members_owner_manage
  on public.admin_members
  for all
  to authenticated
  using (public.is_owner_admin())
  with check (public.is_owner_admin());

grant select, insert, update, delete on public.admin_members to authenticated;

-- Ensure the platform owner always has a full permissions row.
insert into public.admin_members (user_id, is_owner, permissions, is_active)
select p.id,
       true,
       array[
         'view_stats',
         'manage_listings',
         'manage_stores',
         'manage_users',
         'manage_payments',
         'manage_plans',
         'manage_subscriptions',
         'manage_comments',
         'manage_reports',
         'manage_directory',
         'manage_settings'
       ]::text[],
       true
from public.profiles p
join auth.users u on u.id = p.id
where lower(u.email) = 'admin@dzmarine.dz'
on conflict (user_id) do update
set is_owner = true,
    permissions = excluded.permissions,
    is_active = true,
    updated_at = now();

-- Active team membership is now required for all admin-level RLS access.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_members am on am.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'admin'
      and am.is_active = true
  );
$$;

create or replace function public.admin_create_member(
  p_email text,
  p_password text,
  p_full_name text,
  p_permissions text[]
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := gen_random_uuid();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_full_name, ''));
  v_permissions text[] := '{}'::text[];
  v_allowed text[] := array[
    'view_stats',
    'manage_listings',
    'manage_stores',
    'manage_users',
    'manage_payments',
    'manage_plans',
    'manage_subscriptions',
    'manage_comments',
    'manage_reports',
    'manage_directory',
    'manage_settings'
  ]::text[];
begin
  if not public.is_owner_admin() then
    raise exception 'Only the platform owner can manage admin accounts';
  end if;

  if v_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Invalid email address';
  end if;

  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Password must be at least 8 characters';
  end if;

  if v_name = '' then
    raise exception 'Full name is required';
  end if;

  if p_permissions is not null then
    if not (p_permissions <@ v_allowed) then
      raise exception 'Invalid admin permission';
    end if;
    select coalesce(array_agg(distinct permission order by permission), '{}'::text[])
    into v_permissions
    from unnest(p_permissions) as permission;
  end if;

  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'An account with this email already exists';
  end if;

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    raw_app_meta_data,
    raw_user_meta_data,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(),
    now(),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', v_name),
    '',
    '',
    '',
    ''
  );

  insert into auth.identities (
    provider_id,
    user_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    v_email,
    v_user_id,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    now(),
    now(),
    now()
  );

  update public.profiles
  set role = 'admin',
      full_name = v_name
  where id = v_user_id;

  insert into public.admin_members (user_id, is_owner, permissions, is_active, created_by)
  values (v_user_id, false, v_permissions, true, auth.uid());

  return v_user_id;
end;
$$;

create or replace function public.admin_update_member(
  p_user_id uuid,
  p_full_name text,
  p_permissions text[],
  p_is_active boolean,
  p_password text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_permissions text[] := '{}'::text[];
  v_allowed text[] := array[
    'view_stats',
    'manage_listings',
    'manage_stores',
    'manage_users',
    'manage_payments',
    'manage_plans',
    'manage_subscriptions',
    'manage_comments',
    'manage_reports',
    'manage_directory',
    'manage_settings'
  ]::text[];
begin
  if not public.is_owner_admin() then
    raise exception 'Only the platform owner can manage admin accounts';
  end if;

  if exists (
    select 1 from public.admin_members
    where user_id = p_user_id and is_owner = true
  ) then
    raise exception 'The platform owner account cannot be modified here';
  end if;

  if not exists (select 1 from public.admin_members where user_id = p_user_id) then
    raise exception 'Admin account not found';
  end if;

  if p_permissions is not null then
    if not (p_permissions <@ v_allowed) then
      raise exception 'Invalid admin permission';
    end if;
    select coalesce(array_agg(distinct permission order by permission), '{}'::text[])
    into v_permissions
    from unnest(p_permissions) as permission;
  end if;

  update public.profiles
  set role = 'admin',
      full_name = coalesce(nullif(trim(p_full_name), ''), full_name)
  where id = p_user_id;

  update public.admin_members
  set permissions = v_permissions,
      is_active = coalesce(p_is_active, true),
      updated_at = now()
  where user_id = p_user_id;

  if nullif(p_password, '') is not null then
    if length(p_password) < 8 then
      raise exception 'Password must be at least 8 characters';
    end if;
    update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
        updated_at = now()
    where id = p_user_id;
  end if;
end;
$$;

-- Remove administrative access without deleting the person's account or data.
create or replace function public.admin_remove_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner_admin() then
    raise exception 'Only the platform owner can manage admin accounts';
  end if;

  if exists (
    select 1 from public.admin_members
    where user_id = p_user_id and is_owner = true
  ) then
    raise exception 'The platform owner account cannot be removed';
  end if;

  delete from public.admin_members where user_id = p_user_id;

  update public.profiles
  set role = 'user'
  where id = p_user_id;
end;
$$;

grant execute on function public.is_owner_admin() to authenticated;
grant execute on function public.current_admin_permissions() to authenticated;
grant execute on function public.has_admin_permission(text) to authenticated;
grant execute on function public.admin_create_member(text, text, text, text[]) to authenticated;
grant execute on function public.admin_update_member(uuid, text, text[], boolean, text) to authenticated;
grant execute on function public.admin_remove_member(uuid) to authenticated;
