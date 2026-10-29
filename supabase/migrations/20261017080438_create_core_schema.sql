/*
# DZ Marine — core marketplace schema

1. New Tables
- profiles: public user info (full name, avatar, wilaya, role user/admin, language)
- user_contacts: multiple phone numbers per user
- categories: hierarchical (parent_id), trilingual names
- listings: ads with listing number, price, condition, location, status, expiration, featured fields, counters
- listing_images: up to 10 images per listing
- listing_views: one row per view
- favorites: user-saved listings
- stores: seller stores with logo/cover, socials, verification, featured, counters
- store_followers: follow relations
- store_reviews: 1-5 star rating + comment
- reports: user reports on listings
- directory_entries: ports, fishing directorates, search & rescue (1054), safety instructions, documents
- plans: Free/Basic/Pro/Premium
- subscriptions: user plan subscriptions
- payments: payment records
- site_settings: key/value app settings (monetization toggles)
- notifications: per-user notifications
- activity_logs: admin action log

2. Functions
- is_admin(): plpgsql security definer helper checking admin role
- handle_new_user(): profile auto-creation; first user becomes admin
- assign_listing_number(), slugify_store_name(), sync_followers_count(), sync_store_rating(),
  increment_phone_clicks(uuid)

3. Security
- RLS on all tables; public read of shared content; owner-scoped writes; admin via is_admin()
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ profiles table (before helper) ============
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  avatar_url text,
  wilaya text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  language text NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','fr','en')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============ helper ============
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
END;
$$;

DROP POLICY IF EXISTS "profiles_public_read" ON public.profiles;
CREATE POLICY "profiles_public_read" ON public.profiles FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "profiles_own_update" ON public.profiles;
CREATE POLICY "profiles_own_update" ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id OR public.is_admin())
WITH CHECK (auth.uid() = id);

-- ============ handle_new_user ============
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
    CASE WHEN has_admin THEN 'user' ELSE 'admin' END
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ user_contacts ============
CREATE TABLE IF NOT EXISTS public.user_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'phone',
  phone text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contacts_own_select" ON public.user_contacts;
CREATE POLICY "contacts_own_select" ON public.user_contacts FOR SELECT
TO authenticated USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "contacts_own_insert" ON public.user_contacts;
CREATE POLICY "contacts_own_insert" ON public.user_contacts FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "contacts_own_update" ON public.user_contacts;
CREATE POLICY "contacts_own_update" ON public.user_contacts FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "contacts_own_delete" ON public.user_contacts;
CREATE POLICY "contacts_own_delete" ON public.user_contacts FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ categories ============
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  slug text UNIQUE NOT NULL,
  name_ar text NOT NULL,
  name_fr text NOT NULL,
  name_en text NOT NULL,
  icon text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read" ON public.categories FOR SELECT
TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "categories_admin_write" ON public.categories;
CREATE POLICY "categories_admin_write" ON public.categories FOR INSERT
TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "categories_admin_update" ON public.categories;
CREATE POLICY "categories_admin_update" ON public.categories FOR UPDATE
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "categories_admin_delete" ON public.categories;
CREATE POLICY "categories_admin_delete" ON public.categories FOR DELETE
TO authenticated USING (public.is_admin());

-- ============ listings ============
CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_number text UNIQUE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  store_id uuid,
  category_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 5000),
  price numeric(12,2) CHECK (price IS NULL OR price >= 0),
  negotiable boolean NOT NULL DEFAULT false,
  condition text NOT NULL DEFAULT 'used' CHECK (condition IN ('new','used')),
  wilaya text NOT NULL,
  commune text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  rejection_reason text,
  is_featured boolean NOT NULL DEFAULT false,
  featured_start timestamptz,
  featured_end timestamptz,
  views integer NOT NULL DEFAULT 0,
  phone_clicks integer NOT NULL DEFAULT 0,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS listings_status_created_idx ON public.listings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS listings_category_idx ON public.listings (category_id);
CREATE INDEX IF NOT EXISTS listings_wilaya_idx ON public.listings (wilaya);
CREATE INDEX IF NOT EXISTS listings_user_idx ON public.listings (user_id);
CREATE INDEX IF NOT EXISTS listings_featured_idx ON public.listings (is_featured, featured_end);

CREATE SEQUENCE IF NOT EXISTS listing_number_seq;

CREATE OR REPLACE FUNCTION public.assign_listing_number() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.listing_number IS NULL THEN
    NEW.listing_number := 'DZM-' || lpad(nextval('listing_number_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_listing_number ON public.listings;
CREATE TRIGGER trg_assign_listing_number
BEFORE INSERT ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.assign_listing_number();

DROP POLICY IF EXISTS "listings_public_read" ON public.listings;
CREATE POLICY "listings_public_read" ON public.listings FOR SELECT
TO anon, authenticated
USING (status = 'approved' OR user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "listings_own_insert" ON public.listings;
CREATE POLICY "listings_own_insert" ON public.listings FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "listings_own_update" ON public.listings;
CREATE POLICY "listings_own_update" ON public.listings FOR UPDATE
TO authenticated
USING (auth.uid() = user_id OR public.is_admin())
WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "listings_own_delete" ON public.listings;
CREATE POLICY "listings_own_delete" ON public.listings FOR DELETE
TO authenticated USING (auth.uid() = user_id OR public.is_admin());

-- ============ listing_images ============
CREATE TABLE IF NOT EXISTS public.listing_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.listing_images ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS listing_images_listing_idx ON public.listing_images (listing_id, sort_order);

DROP POLICY IF EXISTS "images_public_read" ON public.listing_images;
CREATE POLICY "images_public_read" ON public.listing_images FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "images_owner_write" ON public.listing_images;
CREATE POLICY "images_owner_write" ON public.listing_images FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.listings WHERE listings.id = listing_id AND listings.user_id = auth.uid())
  OR public.is_admin()
);
DROP POLICY IF EXISTS "images_owner_delete" ON public.listing_images;
CREATE POLICY "images_owner_delete" ON public.listing_images FOR DELETE
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.listings WHERE listings.id = listing_id AND listings.user_id = auth.uid())
  OR public.is_admin()
);

-- ============ listing_views ============
CREATE TABLE IF NOT EXISTS public.listing_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  viewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.listing_views ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS listing_views_listing_idx ON public.listing_views (listing_id, created_at DESC);

DROP POLICY IF EXISTS "views_insert_anyone" ON public.listing_views;
CREATE POLICY "views_insert_anyone" ON public.listing_views FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "views_owner_read" ON public.listing_views;
CREATE POLICY "views_owner_read" ON public.listing_views FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.listings WHERE listings.id = listing_id AND listings.user_id = auth.uid())
  OR public.is_admin()
);
DROP POLICY IF EXISTS "views_admin_delete" ON public.listing_views;
CREATE POLICY "views_admin_delete" ON public.listing_views FOR DELETE
TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.increment_phone_clicks(p_listing_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.listings SET phone_clicks = phone_clicks + 1 WHERE id = p_listing_id;
$$;
GRANT EXECUTE ON FUNCTION public.increment_phone_clicks(uuid) TO anon, authenticated;

-- ============ favorites ============
CREATE TABLE IF NOT EXISTS public.favorites (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS favorites_listing_idx ON public.favorites (listing_id);

DROP POLICY IF EXISTS "favorites_own_select" ON public.favorites;
CREATE POLICY "favorites_own_select" ON public.favorites FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "favorites_own_insert" ON public.favorites;
CREATE POLICY "favorites_own_insert" ON public.favorites FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "favorites_own_delete" ON public.favorites;
CREATE POLICY "favorites_own_delete" ON public.favorites FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ stores ============
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  slug text UNIQUE NOT NULL,
  logo_url text,
  cover_url text,
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  phone text,
  whatsapp text,
  website text,
  socials jsonb NOT NULL DEFAULT '{}'::jsonb,
  wilaya text NOT NULL,
  commune text,
  is_verified boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  featured_start timestamptz,
  featured_end timestamptz,
  followers_count integer NOT NULL DEFAULT 0,
  rating_avg numeric(3,2) NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS stores_owner_idx ON public.stores (owner_id);
CREATE INDEX IF NOT EXISTS stores_featured_idx ON public.stores (is_featured, featured_end);

DROP POLICY IF EXISTS "stores_public_read" ON public.stores;
CREATE POLICY "stores_public_read" ON public.stores FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "stores_own_insert" ON public.stores;
CREATE POLICY "stores_own_insert" ON public.stores FOR INSERT
TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "stores_own_update" ON public.stores;
CREATE POLICY "stores_own_update" ON public.stores FOR UPDATE
TO authenticated
USING (auth.uid() = owner_id OR public.is_admin())
WITH CHECK (auth.uid() = owner_id OR public.is_admin());
DROP POLICY IF EXISTS "stores_own_delete" ON public.stores;
CREATE POLICY "stores_own_delete" ON public.stores FOR DELETE
TO authenticated USING (auth.uid() = owner_id OR public.is_admin());

CREATE OR REPLACE FUNCTION public.slugify_store_name() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  base text;
  candidate text;
  i int := 0;
BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    base := lower(regexp_replace(NEW.name, '[^a-zA-Z0-9\u0600-\u06FF]+', '-', 'g'));
    base := trim(both '-' from base);
    IF base = '' THEN base := 'store'; END IF;
    candidate := base;
    WHILE EXISTS (SELECT 1 FROM public.stores WHERE slug = candidate) LOOP
      i := i + 1;
      candidate := base || '-' || i;
    END LOOP;
    NEW.slug := candidate;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_slugify_store ON public.stores;
CREATE TRIGGER trg_slugify_store
BEFORE INSERT ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.slugify_store_name();

-- ============ store_followers ============
CREATE TABLE IF NOT EXISTS public.store_followers (
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, user_id)
);
ALTER TABLE public.store_followers ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS store_followers_user_idx ON public.store_followers (user_id);

CREATE OR REPLACE FUNCTION public.sync_followers_count() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.stores SET followers_count = followers_count + 1 WHERE id = NEW.store_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.stores SET followers_count = GREATEST(followers_count - 1, 0) WHERE id = OLD.store_id;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_followers_count ON public.store_followers;
CREATE TRIGGER trg_followers_count
AFTER INSERT OR DELETE ON public.store_followers
FOR EACH ROW EXECUTE FUNCTION public.sync_followers_count();

DROP POLICY IF EXISTS "followers_public_read" ON public.store_followers;
CREATE POLICY "followers_public_read" ON public.store_followers FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "followers_own_insert" ON public.store_followers;
CREATE POLICY "followers_own_insert" ON public.store_followers FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "followers_own_delete" ON public.store_followers;
CREATE POLICY "followers_own_delete" ON public.store_followers FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ store_reviews ============
CREATE TABLE IF NOT EXISTS public.store_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (comment IS NULL OR char_length(comment) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.store_reviews ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS store_reviews_store_idx ON public.store_reviews (store_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sync_store_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t_store uuid;
BEGIN
  t_store := COALESCE(NEW.store_id, OLD.store_id);
  UPDATE public.stores s SET
    rating_avg = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM public.store_reviews WHERE store_id = t_store), 0),
    rating_count = (SELECT COUNT(*) FROM public.store_reviews WHERE store_id = t_store)
  WHERE s.id = t_store;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_store_rating ON public.store_reviews;
CREATE TRIGGER trg_store_rating
AFTER INSERT OR DELETE OR UPDATE OF rating ON public.store_reviews
FOR EACH ROW EXECUTE FUNCTION public.sync_store_rating();

DROP POLICY IF EXISTS "reviews_public_read" ON public.store_reviews;
CREATE POLICY "reviews_public_read" ON public.store_reviews FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "reviews_own_insert" ON public.store_reviews;
CREATE POLICY "reviews_own_insert" ON public.store_reviews FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "reviews_author_delete" ON public.store_reviews;
CREATE POLICY "reviews_author_delete" ON public.store_reviews FOR DELETE
TO authenticated USING (
  auth.uid() = user_id
  OR public.is_admin()
  OR EXISTS (SELECT 1 FROM public.stores WHERE stores.id = store_id AND stores.owner_id = auth.uid())
);

-- ============ reports ============
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('scam','prohibited','wrong_category','duplicate','sold','other')),
  description text CHECK (description IS NULL OR char_length(description) <= 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS reports_status_idx ON public.reports (status, created_at DESC);

DROP POLICY IF EXISTS "reports_own_insert" ON public.reports;
CREATE POLICY "reports_own_insert" ON public.reports FOR INSERT
TO authenticated WITH CHECK (auth.uid() = reporter_id);
DROP POLICY IF EXISTS "reports_admin_read" ON public.reports;
CREATE POLICY "reports_admin_read" ON public.reports FOR SELECT
TO authenticated USING (public.is_admin() OR auth.uid() = reporter_id);
DROP POLICY IF EXISTS "reports_admin_update" ON public.reports;
CREATE POLICY "reports_admin_update" ON public.reports FOR UPDATE
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "reports_admin_delete" ON public.reports;
CREATE POLICY "reports_admin_delete" ON public.reports FOR DELETE
TO authenticated USING (public.is_admin());

-- ============ directory_entries ============
CREATE TABLE IF NOT EXISTS public.directory_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('port','directorate','rescue_center','safety','document')),
  name text NOT NULL,
  wilaya text,
  phone text,
  address text,
  content text,
  url text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.directory_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "directory_public_read" ON public.directory_entries;
CREATE POLICY "directory_public_read" ON public.directory_entries FOR SELECT
TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "directory_admin_write" ON public.directory_entries;
CREATE POLICY "directory_admin_write" ON public.directory_entries FOR INSERT
TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "directory_admin_update" ON public.directory_entries;
CREATE POLICY "directory_admin_update" ON public.directory_entries FOR UPDATE
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "directory_admin_delete" ON public.directory_entries;
CREATE POLICY "directory_admin_delete" ON public.directory_entries FOR DELETE
TO authenticated USING (public.is_admin());

-- ============ plans ============
CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  name_ar text NOT NULL,
  price numeric(10,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  duration_days int NOT NULL DEFAULT 30,
  max_listings int NOT NULL DEFAULT 5,
  featured_slots int NOT NULL DEFAULT 0,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0
);
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plans_public_read" ON public.plans;
CREATE POLICY "plans_public_read" ON public.plans FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "plans_admin_write" ON public.plans;
CREATE POLICY "plans_admin_write" ON public.plans FOR INSERT
TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "plans_admin_update" ON public.plans;
CREATE POLICY "plans_admin_update" ON public.plans FOR UPDATE
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "plans_admin_delete" ON public.plans;
CREATE POLICY "plans_admin_delete" ON public.plans FOR DELETE
TO authenticated USING (public.is_admin());

-- ============ subscriptions ============
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','cancelled')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS subscriptions_user_idx ON public.subscriptions (user_id);

DROP POLICY IF EXISTS "subs_own_read" ON public.subscriptions;
CREATE POLICY "subs_own_read" ON public.subscriptions FOR SELECT
TO authenticated USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "subs_own_insert" ON public.subscriptions;
CREATE POLICY "subs_own_insert" ON public.subscriptions FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "subs_own_update" ON public.subscriptions;
CREATE POLICY "subs_own_update" ON public.subscriptions FOR UPDATE
TO authenticated USING (public.is_admin() OR auth.uid() = user_id) WITH CHECK (public.is_admin() OR auth.uid() = user_id);
DROP POLICY IF EXISTS "subs_admin_delete" ON public.subscriptions;
CREATE POLICY "subs_admin_delete" ON public.subscriptions FOR DELETE
TO authenticated USING (public.is_admin());

-- ============ payments ============
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  amount numeric(10,2) NOT NULL,
  currency text NOT NULL DEFAULT 'DZD',
  method text NOT NULL DEFAULT 'ccp' CHECK (method IN ('ccp','baridimob','cash','bank_transfer')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','refunded')),
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS payments_user_idx ON public.payments (user_id);

DROP POLICY IF EXISTS "payments_own_read" ON public.payments;
CREATE POLICY "payments_own_read" ON public.payments FOR SELECT
TO authenticated USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "payments_own_insert" ON public.payments;
CREATE POLICY "payments_own_insert" ON public.payments FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "payments_admin_update" ON public.payments;
CREATE POLICY "payments_admin_update" ON public.payments FOR UPDATE
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "payments_admin_delete" ON public.payments;
CREATE POLICY "payments_admin_delete" ON public.payments FOR DELETE
TO authenticated USING (public.is_admin());

-- ============ site_settings ============
CREATE TABLE IF NOT EXISTS public.site_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "settings_public_read" ON public.site_settings;
CREATE POLICY "settings_public_read" ON public.site_settings FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "settings_admin_write" ON public.site_settings;
CREATE POLICY "settings_admin_write" ON public.site_settings FOR INSERT
TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "settings_admin_update" ON public.site_settings;
CREATE POLICY "settings_admin_update" ON public.site_settings FOR UPDATE
TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ notifications ============
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, created_at DESC);

DROP POLICY IF EXISTS "notifications_own_select" ON public.notifications;
CREATE POLICY "notifications_own_select" ON public.notifications FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications_own_insert" ON public.notifications;
CREATE POLICY "notifications_own_insert" ON public.notifications FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "notifications_own_update" ON public.notifications;
CREATE POLICY "notifications_own_update" ON public.notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications_own_delete" ON public.notifications;
CREATE POLICY "notifications_own_delete" ON public.notifications FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ activity_logs ============
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS activity_logs_created_idx ON public.activity_logs (created_at DESC);

DROP POLICY IF EXISTS "logs_admin_read" ON public.activity_logs;
CREATE POLICY "logs_admin_read" ON public.activity_logs FOR SELECT
TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "logs_admin_insert" ON public.activity_logs;
CREATE POLICY "logs_admin_insert" ON public.activity_logs FOR INSERT
TO authenticated WITH CHECK (public.is_admin() AND auth.uid() = admin_id);
DROP POLICY IF EXISTS "logs_admin_delete" ON public.activity_logs;
CREATE POLICY "logs_admin_delete" ON public.activity_logs FOR DELETE
TO authenticated USING (public.is_admin());
