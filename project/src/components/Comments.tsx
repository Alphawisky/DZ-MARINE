import { useEffect, useState } from 'react';
import { MessageSquare, Send, Loader2, ShieldOff, UserRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import type { ListingComment } from '@/lib/types';

export default function Comments({ listingId }: { listingId: string }) {
  const { t } = useUi();
  const { profile } = useAuth();
  const [comments, setComments] = useState<ListingComment[]>([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Privacy: commenter identities are never fetched. A user's name shows up
    // only under their listing (seller card) and in private messages.
    supabase
      .from('listing_comments')
      .select('*')
      .eq('listing_id', listingId)
      .order('created_at', { ascending: false })
      .then(({ data }) => setComments((data ?? []) as ListingComment[]));
  }, [listingId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    setError(null);
    const { error: err } = await supabase
      .from('listing_comments')
      .insert({ listing_id: listingId, body: body.trim() });
    setSending(false);
    if (err) {
      setError(err.message.includes('can_interact') || err.code === '42501' ? t('comments.banned') : t('common.error'));
      return;
    }
    setBody('');
    const { data } = await supabase
      .from('listing_comments')
      .select('*')
      .eq('listing_id', listingId)
      .order('created_at', { ascending: false });
    setComments((data ?? []) as ListingComment[]);
  }

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-pub dark:border-white/10 dark:bg-[#0b1118] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-base font-extrabold text-slate-800 dark:text-slate-100">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
            <MessageSquare className="h-4 w-4" />
          </span>
          {t('comments.title')}
          <span className="text-xs font-bold text-slate-400">({comments.length})</span>
        </h2>
      </div>

      {profile ? (
        <form onSubmit={submit} className="mt-4 flex items-end gap-2">
          <input
            className="input flex-1"
            maxLength={2000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t('comments.placeholder')}
          />
          <button type="submit" disabled={sending || !body.trim()} className="btn-primary shrink-0 !px-4 disabled:opacity-50">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}
            <span className="hidden sm:inline">{t('comments.send')}</span>
          </button>
        </form>
      ) : (
        <p className="mt-4 rounded-xl bg-foam-100 px-4 py-3 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
          {t('comments.login')}
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}

      <div className="mt-5 divide-y divide-slate-100 dark:divide-white/5">
        {comments.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <MessageSquare className="h-6 w-6 text-ocean-200 dark:text-aqua-500/50" />
            <p className="mt-2 text-sm text-slate-400">{t('comments.empty')}</p>
          </div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <UserRound className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                  {t('common.anonymousUser')}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {c.body}
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  {new Date(c.created_at).toLocaleDateString()}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {profile?.is_banned && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
          <ShieldOff className="h-4 w-4" /> {t('comments.banned')}
        </p>
      )}
    </div>
  );
}
