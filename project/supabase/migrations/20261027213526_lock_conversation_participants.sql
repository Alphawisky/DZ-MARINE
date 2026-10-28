/*
  Conversations are created with immutable participants and an immutable
  listing reference.  RLS limits updates to an existing participant, but an
  UPDATE policy alone cannot compare NEW values with OLD values.  Without this
  trigger, a participant could replace buyer_id or seller_id and redirect a
  conversation to another account.

  The application only updates last_message_at after a message is sent.
*/

CREATE OR REPLACE FUNCTION public.protect_conversation_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
     OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
     OR NEW.listing_id IS DISTINCT FROM OLD.listing_id THEN
    RAISE EXCEPTION 'Conversation participants and listing cannot be changed';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Conversation creation time cannot be changed';
  END IF;

  IF NEW.last_message_at < OLD.last_message_at
     OR NEW.last_message_at > now() + interval '5 minutes' THEN
    RAISE EXCEPTION 'Invalid conversation timestamp';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_conversation_update ON public.conversations;
CREATE TRIGGER trg_protect_conversation_update
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.protect_conversation_update();

NOTIFY pgrst, 'reload schema';
