-- Strict protection for the platform owner and the administration team.
--
-- Rules enforced at the database level:
--   * There is exactly one platform owner.
--   * The owner row in admin_members can never be deleted, demoted, disabled,
--     stripped of permissions or transferred to another account.
--   * Only the owner can create, edit or remove administrators.
--   * Direct writes to admin_members from the browser are forbidden; all
--     mutations go through the owner-checked SECURITY DEFINER functions.
--   * Other administrators can never edit the owner's profile, change roles,
--     ban administrators, or tamper with the audit log.

-- ---------------------------------------------------------------------------
-- 0. Helpers
-- ---------------------------------------------------------------------------

-- Returns the user id of the one and only platform owner.
create or replace function public.admin_owner_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select am.user_id
  from public.admin_members am
  where am.is_owner = true
  limit 1;
$$;

-- True when the given user is part of the administration team.
create or replace function public.is_admin_member(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_members am where am.user_id = p_user_id
  );
$$;

revoke execute on function public.admin_owner_id() from public, anon;
revoke execute on function public.is_admin_member(uuid) from public, anon;
grant execute on function public.admin_owner_id() to authenticated;
grant execute on function public.is_admin_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Table privileges: the browser may only read admin_members.
--    Every write must use the owner-checked RPCs.
-- ---------------------------------------------------------------------------

revoke all on public.admin_members from anon;
revoke insert, update, delete, truncate, references, trigger on public.admin_members from authenticated;
grant select on public.admin_members to authenticated;

-- Only one owner row may ever exist.
create unique index if not exists admin_members_single_owner_idx
  on public.admin_members (is_owner)
  where is_owner;

-- ---------------------------------------------------------------------------
-- 2. admin_members trigger: owner rows are immutable, ownership cannot be
--    granted from the application.
-- ---------------------------------------------------------------------------

create or replace function public.protect_owner_admin_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Nobody except the platform owner can write to the admin team from the app.
  if auth.uid() is not null and not public.is_owner_admin() then
    raise exception 'Only the platform owner can manage admin accounts';
  end if;

  if tg_op = 'DELETE' then
    -- The owner row cannot be removed from the application. Direct database
    -- maintenance without a JWT is still possible for the operator.
    if old.is_owner and auth.uid() is not null then
      raise exception 'The platform owner account cannot be removed';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if new.is_owner then
      if auth.uid() is not null then
        raise exception 'Ownership cannot be assigned from the application';
      end if;
      if exists (select 1 from public.admin_members where is_owner) then
        raise exception 'There can only be one platform owner';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if old.is_owner then
    if new.is_owner is distinct from true
       or new.user_id is distinct from old.user_id
       or new.is_active is distinct from old.is_active
       or new.permissions is distinct from old.permissions then
      raise exception 'The platform owner account cannot be modified';
    end if;
  elsif new.is_owner then
    raise exception 'Ownership cannot be assigned from the application';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_owner_admin on public.admin_members;
create trigger trg_protect_owner_admin
  before insert or update or delete on public.admin_members
  for each row execute function public.protect_owner_admin_member();

-- ---------------------------------------------------------------------------
-- 3. Profile trigger: only trusted SECURITY DEFINER functions can change a
--    role; the owner profile is untouchable for other administrators;
--    verification/ban status cannot be self-modified.
--
--    This trigger function is SECURITY INVOKER on purpose: inside the
--    owner-checked RPCs (owned by postgres) the current user is postgres,
--    while direct browser calls always run as "authenticated". That makes it
--    impossible to change a role by calling the REST API directly, even for
--    the owner.
-- ---------------------------------------------------------------------------

create or replace function public.protect_profile_privileged()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_owner_id uuid := public.admin_owner_id();
begin
  -- Server-side auth flows / migrations have no end-user JWT.
  if auth.uid() is null then
    return new;
  end if;

  -- Nobody except the owner may edit the owner's profile row.
  if v_owner_id is not null and old.id = v_owner_id and auth.uid() <> v_owner_id then
    raise exception 'The platform owner profile cannot be modified';
  end if;

  if new.role is distinct from old.role then
    -- Role changes are only accepted from trusted SECURITY DEFINER functions.
    if current_user not in ('postgres', 'supabase_admin', 'service_role') then
      raise exception 'Account roles can only be changed by the platform owner';
    end if;
    if v_owner_id is not null and old.id = v_owner_id and new.role is distinct from 'admin' then
      raise exception 'The platform owner role cannot be changed';
    end if;
    if new.role not in ('user', 'admin') then
      raise exception 'Invalid account role';
    end if;
  end if;

  if new.is_verified is distinct from old.is_verified
     or new.is_banned is distinct from old.is_banned then
    if not public.is_admin() then
      raise exception 'Only administrators can change verification or ban status';
    end if;
    if new.is_banned is distinct from old.is_banned
       and public.is_admin_member(old.id)
       and not public.is_owner_admin() then
      raise exception 'Only the platform owner can manage bans for administrators';
    end if;
  end if;

  return new;
end;
$$;

-- The trigger already exists (BEFORE UPDATE ON public.profiles); ensure it is
-- attached even on a fresh database.
drop trigger if exists trg_protect_profile on public.profiles;
create trigger trg_protect_profile
  before update on public.profiles
  for each row execute function public.protect_profile_privileged();

-- ---------------------------------------------------------------------------
-- 4. RLS: administrators cannot even target the owner's profile row.
-- ---------------------------------------------------------------------------

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles
  for update
  to authenticated
  using (
    public.is_admin()
    and id is distinct from public.admin_owner_id()
  )
  with check (
    public.is_admin()
    and id is distinct from public.admin_owner_id()
  );

-- ---------------------------------------------------------------------------
-- 5. Bans: the owner can never be banned and only the owner can manage bans
--    that target an administrator.
-- ---------------------------------------------------------------------------

create or replace function public.protect_admin_bans()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id = public.admin_owner_id() then
    raise exception 'The platform owner cannot be banned';
  end if;

  if auth.uid() is not null
     and public.is_admin_member(new.user_id)
     and not public.is_owner_admin() then
    raise exception 'Only the platform owner can manage bans for administrators';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_admin_bans on public.bans;
create trigger trg_protect_admin_bans
  before insert or update on public.bans
  for each row execute function public.protect_admin_bans();

-- Audit and ban history may only be deleted by the owner.
drop policy if exists logs_admin_delete on public.activity_logs;
create policy logs_admin_delete on public.activity_logs
  for delete
  to authenticated
  using (public.is_owner_admin());

drop policy if exists bans_admin_delete on public.bans;
create policy bans_admin_delete on public.bans
  for delete
  to authenticated
  using (public.is_owner_admin());

-- ---------------------------------------------------------------------------
-- 6. Admin RPCs are for signed-in users only; anonymous calls are rejected
--    even before the is_owner_admin() check runs.
-- ---------------------------------------------------------------------------

revoke execute on function public.admin_create_member(text, text, text, text[]) from public, anon;
revoke execute on function public.admin_update_member(uuid, text, text[], boolean, text, text) from public, anon;
revoke execute on function public.admin_remove_member(uuid) from public, anon;
revoke execute on function public.admin_change_own_credentials(text, text, text) from public, anon;

grant execute on function public.admin_create_member(text, text, text, text[]) to authenticated;
grant execute on function public.admin_update_member(uuid, text, text[], boolean, text, text) to authenticated;
grant execute on function public.admin_remove_member(uuid) to authenticated;
grant execute on function public.admin_change_own_credentials(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Create administrator identities the same way GoTrue does
--    (provider_id = user id, not the email address) and repair old rows.
--    The rest of the function is unchanged.
-- ---------------------------------------------------------------------------

create or replace function public.admin_create_member(p_email text, p_password text, p_full_name text, p_permissions text[])
returns uuid
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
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
    v_user_id::text,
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
$function$;

-- Repair identities created by the previous version of the function.
update auth.identities
set provider_id = user_id::text,
    updated_at = now()
where provider = 'email'
  and provider_id like '%@%'
  and provider_id is distinct from user_id::text;
