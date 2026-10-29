/*
# Fix admin login, account verification, column protection, scalability indexes

1. Admin account
- The previously hand-inserted admin row is deleted (its data was incomplete for the
  auth system, causing "Database error querying schema" on login).
- handle_new_user() is updated so that the email admin@dzmarine.dz ALWAYS becomes
  admin when signing up, and if no admin exists at all, the first signup becomes admin.

2. New column
- profiles.is_verified (boolean, default false): account verification badge,
  controllable ONLY from the admin panel.

3. Security (privilege escalation protection)
- Trigger on profiles: non-admin users can no longer change role / is_verified on
  their own profile (previously any user could self-promote — critical fix).
- Trigger on stores: non-admin owners can no longer change is_verified / is_featured /
  featured_start / featured_end themselves; only the admin panel can.

4. Scalability indexes
- profiles(role), partial index on unread notifications, store_reviews(user_id),
  reports(listing_id), user_contacts(user_id), listings(store_id).
*/

-- ============ 1. admin account ============
DELETE FROM auth.users WHERE email = 'admin@dzmarine.dz';

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  has_admin boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') INTO has_admin;
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    CASE
      WHEN NEW.email = 'admin@dzmarine.dz' THEN 'admin'
      WHEN NOT has_admin THEN 'admin'
      ELSE 'user'
    END
  );
  RETURN NEW;
END;
$$;

-- ============ 2. account verification ============
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;

-- ============ 3. protect privileged columns ============
CREATE OR REPLACE FUNCTION public.protect_profile_privileged() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
      RAISE EXCEPTION 'Only administrators can change role or verification';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile ON public.profiles;
CREATE TRIGGER trg_protect_profile
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged();

CREATE OR REPLACE FUNCTION public.protect_store_privileged() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
       OR NEW.featured_start IS DISTINCT FROM OLD.featured_start
       OR NEW.featured_end IS DISTINCT FROM OLD.featured_end THEN
      RAISE EXCEPTION 'Only administrators can verify or feature stores';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_store ON public.stores;
CREATE TRIGGER trg_protect_store
BEFORE UPDATE ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.protect_store_privileged();

-- ============ 4. scalability indexes ============
CREATE INDEX IF NOT EXISTS profiles_role_idx ON public.profiles (role);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON public.notifications (user_id, created_at DESC) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS store_reviews_user_idx ON public.store_reviews (user_id);
CREATE INDEX IF NOT EXISTS reports_listing_idx ON public.reports (listing_id);
CREATE INDEX IF NOT EXISTS user_contacts_user_idx ON public.user_contacts (user_id);
CREATE INDEX IF NOT EXISTS listings_store_idx ON public.listings (store_id);
CREATE INDEX IF NOT EXISTS listings_status_expiry_idx ON public.listings (status, expires_at);
