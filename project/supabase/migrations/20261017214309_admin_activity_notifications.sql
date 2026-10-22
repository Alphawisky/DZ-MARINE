/*
# Realtime admin notifications for user activity

1. New Tables / Functions
- Three trigger functions + triggers on `listings`, `listing_comments`, and
  `messages`. When a user inserts one of these rows, every admin receives a
  row in the `notifications` table, so the admin panel (and bell icon) shows
  the activity instantly.

2. Security
- Trigger functions are SECURITY DEFINER so a normal user insert can create
  notifications addressed to admin users (the notifications table policy only
  allows admins or the recipient to insert; the definer function runs as owner
  which is postgres).
- No policy changes to existing tables.

3. Notes
- Each notification links to the relevant page (listing detail / chat).
- Idempotent: DROP TRIGGER IF EXISTS then CREATE.
*/

CREATE OR REPLACE FUNCTION notify_admins_new_listing()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_record record;
BEGIN
  FOR admin_record IN
    SELECT id FROM profiles WHERE role = 'admin'
  LOOP
    INSERT INTO notifications (user_id, title, body, link)
    VALUES (
      admin_record.id,
      'إعلان جديد بانتظار المراجعة',
      NEW.title,
      '/listings/' || NEW.id
    );
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION notify_admins_new_comment()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_record record;
BEGIN
  FOR admin_record IN
    SELECT id FROM profiles WHERE role = 'admin' AND id <> NEW.user_id
  LOOP
    INSERT INTO notifications (user_id, title, body, link)
    VALUES (
      admin_record.id,
      'تعليق جديد',
      left(NEW.body, 120),
      '/listings/' || NEW.listing_id
    );
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION notify_admins_new_message()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_record record;
BEGIN
  FOR admin_record IN
    SELECT id FROM profiles WHERE role = 'admin' AND id <> NEW.sender_id
  LOOP
    INSERT INTO notifications (user_id, title, body, link)
    VALUES (
      admin_record.id,
      'رسالة جديدة في المنصة',
      left(NEW.body, 120),
      '/messages/' || NEW.conversation_id
    );
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_notify_listing ON listings;
CREATE TRIGGER trg_admin_notify_listing
AFTER INSERT ON listings
FOR EACH ROW
WHEN (NEW.status = 'pending')
EXECUTE FUNCTION notify_admins_new_listing();

DROP TRIGGER IF EXISTS trg_admin_notify_comment ON listing_comments;
CREATE TRIGGER trg_admin_notify_comment
AFTER INSERT ON listing_comments
FOR EACH ROW
EXECUTE FUNCTION notify_admins_new_comment();

DROP TRIGGER IF EXISTS trg_admin_notify_message ON messages;
CREATE TRIGGER trg_admin_notify_message
AFTER INSERT ON messages
FOR EACH ROW
EXECUTE FUNCTION notify_admins_new_message();
