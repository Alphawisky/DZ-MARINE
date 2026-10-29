-- Editable / recoverable admin credentials:
-- 1) admin_update_member gains an optional p_email argument so the owner can
--    change other administrators' emails from the team manager.
-- 2) admin_change_own_credentials lets the platform owner change their own
--    email and/or password after verifying the current password.

drop function if exists public.admin_update_member(uuid, text, text[], boolean, text);

create or replace function public.admin_update_member(
  p_user_id uuid,
  p_full_name text,
  p_permissions text[],
  p_is_active boolean,
  p_password text default null,
  p_email text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_permissions text[] := '{}'::text[];
  v_old_email text;
  v_new_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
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

  select lower(u.email)
  into v_old_email
  from auth.users u
  where u.id = p_user_id;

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

  if v_new_email is not null and v_new_email <> v_old_email then
    if v_new_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
      raise exception 'Invalid email address';
    end if;
    if exists (
      select 1 from auth.users
      where lower(email) = v_new_email and id <> p_user_id
    ) then
      raise exception 'This email is already in use';
    end if;

    update auth.users
    set email = v_new_email,
        email_change = '',
        updated_at = now()
    where id = p_user_id;

    update auth.identities
    set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_new_email))
    where user_id = p_user_id
      and provider = 'email'
      and lower(email) = v_old_email;

    update public.admin_members
    set email = v_new_email
    where user_id = p_user_id;
  end if;
end;
$$;

grant execute on function public.admin_update_member(uuid, text, text[], boolean, text, text) to authenticated;

create or replace function public.admin_change_own_credentials(
  p_current_password text,
  p_new_email text default null,
  p_new_password text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_user record;
  v_old_email text;
  v_new_email text := nullif(lower(trim(coalesce(p_new_email, ''))), '');
begin
  if not public.is_owner_admin() then
    raise exception 'Only the platform owner can change these credentials';
  end if;

  if nullif(trim(coalesce(p_current_password, '')), '') is null then
    raise exception 'Current password is required';
  end if;

  select *
  into v_user
  from auth.users
  where id = v_user_id;

  if not found then
    raise exception 'Account not found';
  end if;

  if coalesce(v_user.encrypted_password, '') = '' then
    raise exception 'This account has no password set';
  end if;

  if extensions.crypt(p_current_password, v_user.encrypted_password) <> v_user.encrypted_password then
    raise exception 'Current password is incorrect';
  end if;

  v_old_email := coalesce(lower(v_user.email), '');

  if nullif(p_new_password, '') is not null and length(p_new_password) < 8 then
    raise exception 'Password must be at least 8 characters';
  end if;

  if v_new_email is null and nullif(p_new_password, '') is null then
    raise exception 'Nothing to update';
  end if;

  if v_new_email is not null and v_new_email <> v_old_email then
    if v_new_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
      raise exception 'Invalid email address';
    end if;
    if exists (
      select 1 from auth.users
      where lower(email) = v_new_email and id <> v_user_id
    ) then
      raise exception 'This email is already in use';
    end if;

    update auth.users
    set email = v_new_email,
        email_change = '',
        updated_at = now()
    where id = v_user_id;

    update auth.identities
    set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_new_email))
    where user_id = v_user_id
      and provider = 'email'
      and lower(email) = v_old_email;

    update public.admin_members
    set email = v_new_email
    where user_id = v_user_id;
  end if;

  if nullif(p_new_password, '') is not null then
    update auth.users
    set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    where id = v_user_id;
  end if;
end;
$$;

grant execute on function public.admin_change_own_credentials(text, text, text) to authenticated;
