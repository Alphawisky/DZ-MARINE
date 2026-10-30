import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';

export default function MessageSellerButton({ listingId, sellerId }: { listingId: string; sellerId: string }) {
  const { t } = useUi();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) {
    return (
      <Link to="/login" state={{ from: location.pathname }} className="btn-secondary w-full !py-3">
        <MessageSquare className="h-4 w-4" /> {t('msg.login')}
      </Link>
    );
  }

  if (profile.id === sellerId) return null;

  async function open() {
    setBusy(true);
    setError(null);
    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('listing_id', listingId)
      .eq('buyer_id', profile!.id)
      .eq('seller_id', sellerId)
      .maybeSingle();
    let convoId = existing?.id;
    if (!convoId) {
      const { data: created, error: err } = await supabase
        .from('conversations')
        .insert({ listing_id: listingId, buyer_id: profile!.id, seller_id: sellerId })
        .select('id')
        .single();
      if (err) {
        setBusy(false);
        setError(err.code === '42501' ? t('msg.banned') : t('common.error'));
        return;
      }
      convoId = created.id;
    }
    setBusy(false);
    navigate(`/messages/${convoId}`);
  }

  return (
    <>
      <button onClick={open} disabled={busy} className="btn-secondary w-full !py-3 disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
        {t('msg.contactSeller')}
      </button>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </>
  );
}
