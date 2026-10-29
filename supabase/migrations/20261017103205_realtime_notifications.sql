/*
# Realtime notifications

1. Functions & Triggers (notifications become fully automatic):
- notify_listing_status(): when a listing's status changes (approved / rejected / expired),
  the owner instantly receives a notification.
- notify_store_owner_on_review(): when a store receives a new review, its owner is notified.
- notify_admins_on_report(): when a report is filed, every admin is notified.

2. Realtime
- public.notifications added to the supabase_realtime publication so the UI can
  live-subscribe to new notifications without refreshing.
*/

-- ============ notification triggers ============
CREATE OR REPLACE FUNCTION public.notify_listing_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (
      NEW.user_id,
      CASE NEW.status
        WHEN 'approved' THEN 'تم قبول إعلانك'
        WHEN 'rejected' THEN 'تم رفض إعلانك'
        WHEN 'expired'  THEN 'انتهت صلاحية إعلانك'
        ELSE 'تحديث حالة الإعلان'
      END,
      NEW.title,
      '/listings/' || NEW.id::text
    );
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_listing_status ON public.listings;
CREATE TRIGGER trg_notify_listing_status
AFTER UPDATE OF status ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.notify_listing_status();

CREATE OR REPLACE FUNCTION public.notify_store_owner_on_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t_owner uuid;
  t_slug text;
BEGIN
  SELECT owner_id, slug INTO t_owner, t_slug FROM public.stores WHERE id = NEW.store_id;
  IF t_owner IS NOT NULL AND t_owner <> NEW.user_id THEN
    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (t_owner, 'تقييم جديد ' || NEW.rating || '/5', COALESCE(NEW.comment, ''), '/stores/' || t_slug);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_store_review ON public.store_reviews;
CREATE TRIGGER trg_notify_store_review
AFTER INSERT ON public.store_reviews
FOR EACH ROW EXECUTE FUNCTION public.notify_store_owner_on_review();

CREATE OR REPLACE FUNCTION public.notify_admins_on_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body, link)
  SELECT id, 'إبلاغ جديد', NEW.reason, '/admin'
  FROM public.profiles WHERE role = 'admin';
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admins_report ON public.reports;
CREATE TRIGGER trg_notify_admins_report
AFTER INSERT ON public.reports
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_on_report();

-- ============ realtime ============
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;
