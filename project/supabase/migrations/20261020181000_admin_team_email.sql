-- Store the admin account email for the team management screen.
-- Emails live in auth.users (not exposed to the browser), so keep a safe
-- mirrored copy on admin_members and fill it automatically.

alter table public.admin_members
  add column if not exists email text;

update public.admin_members am
set email = lower(u.email)
from auth.users u
where u.id = am.user_id
  and am.email is null;

create or replace function public.sync_admin_member_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null then
    select lower(u.email)
    into new.email
    from auth.users u
    where u.id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists admin_members_sync_email on public.admin_members;
create trigger admin_members_sync_email
  before insert or update of user_id on public.admin_members
  for each row execute function public.sync_admin_member_email();

create unique index if not exists admin_members_email_key
  on public.admin_members (lower(email));
