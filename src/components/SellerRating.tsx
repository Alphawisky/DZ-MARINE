import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';

export default function SellerRating({ sellerId }: { sellerId: string }) {
  const { t } = useUi();
  const { profile } = useAuth();
  const [avg, setAvg] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [myRating, setMyRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setMyRating(0);
    setComment('');
    setSent(false);
    setError(false);
    (async () => {
      const { data } = await supabase
        .from('seller_reviews')
        .select('rating, reviewer_id')
        .eq('seller_id', sellerId);
      const rows = data ?? [];
      setCount(rows.length);
      setAvg(rows.length ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : null);
      if (profile) {
        const mine = rows.find((r) => r.reviewer_id === profile.id);
        if (mine) {
          setMyRating(mine.rating);
        }
      }
    })();
  }, [sellerId, profile]);

  async function rate(value: number) {
    if (!profile || profile.id === sellerId) return;
    if (value === 0) return;
    setMyRating(value);
    setError(false);
    const { error: upsertError } = await supabase
      .from('seller_reviews')
      .upsert(
        { seller_id: sellerId, reviewer_id: profile.id, rating: value, comment: comment.trim() || null },
        { onConflict: 'seller_id,reviewer_id' }
      );
    if (upsertError) {
      setError(true);
      return;
    }
    setSent(true);
    const { data } = await supabase
      .from('seller_reviews')
      .select('rating')
      .eq('seller_id', sellerId);
    const rows = data ?? [];
    setCount(rows.length);
    setAvg(rows.length ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : null);
  }

  const isSelf = profile?.id === sellerId;

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-pub dark:border-white/10 dark:bg-[#0b1118]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
          <Star className="h-3.5 w-3.5" /> {t('review.title')}
        </h3>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
          {avg != null ? `${avg.toFixed(1)} / 5` : '—'} ({count})
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              type="button"
              disabled={!profile || isSelf}
              onMouseEnter={() => setHover(v)}
              onMouseLeave={() => setHover(0)}
              onClick={() => rate(v)}
              className="disabled:cursor-default"
              aria-label={`${v} stars`}
            >
              <Star
                className={`h-6 w-6 transition ${
                  (hover || myRating) >= v
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300 dark:text-slate-600'
                } ${!isSelf && profile ? 'cursor-pointer hover:scale-110' : ''}`}
              />
            </button>
          ))}
        </div>
        <p className="text-xs font-medium text-slate-400">
          {avg != null ? `${avg.toFixed(1)} / 5` : '—'}
          <span className="ms-1">({count})</span>
        </p>
      </div>

      {sent && <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">{t('review.done')}</p>}
      {error && <p className="mt-2 text-xs text-red-500">{t('common.error')}</p>}
      {!profile && <p className="mt-2 text-xs text-slate-400">{t('comments.login')}</p>}
      {isSelf && <p className="mt-2 text-xs text-slate-400">{t('review.yourRating')}</p>}
      {profile && !isSelf && (
        <input
          className="input mt-3 text-sm"
          maxLength={1000}
          placeholder={t('review.comment')}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          onBlur={() => myRating > 0 && rate(myRating)}
        />
      )}
    </div>
  );
}
