import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MessageSquare, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import BackArrow from '@/components/BackArrow';
import type { Conversation } from '@/lib/types';
import Chat from '@/components/Chat';

export default function Messages() {
  const { t, lang } = useUi();
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-GB';
  const { profile, loading } = useAuth();
  const { id } = useParams<{ id: string }>();
  const [convos, setConvos] = useState<(Conversation & { last_body?: string })[]>([]);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      const { data } = await supabase
        .from('conversations')
        .select('*, listings(id, title), buyer:profiles!conversations_buyer_id_fkey(full_name), seller:profiles!conversations_seller_id_fkey(full_name)')
        .or(`buyer_id.eq.${profile.id},seller_id.eq.${profile.id}`)
        .order('last_message_at', { ascending: false });
      const rows = (data ?? []) as (Conversation & { last_body?: string })[];
      const withPreviews = await Promise.all(
        rows.map(async (c) => {
          const { data: last } = await supabase
            .from('messages')
            .select('body')
            .eq('conversation_id', c.id)
            .order('created_at', { ascending: false })
            .limit(1);
          return { ...c, last_body: last?.[0]?.body ?? '' };
        })
      );
      setConvos(withPreviews);
    })();
  }, [profile]);

  if (loading) {
    return (
      <div className="container-page max-w-2xl space-y-3 py-10">
        <div className="skeleton h-8 w-40" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-16 w-full" />
        ))}
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="container-page max-w-2xl py-8">
        <h1 className="mb-6 flex items-center gap-2 text-2xl font-black tracking-tight text-slate-900 dark:text-white">
          <MessageSquare className="h-6 w-6 text-ocean-600 dark:text-aqua-300" /> {t('msg.title')}
        </h1>
        <div className="card mx-auto flex max-w-xl flex-col items-center gap-4 p-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-500 ring-1 ring-ocean-100 dark:bg-aqua-500/10 dark:text-aqua-300 dark:ring-aqua-500/20">
            <MessageSquare className="h-7 w-7" />
          </span>
          <p className="text-base font-bold text-slate-700 dark:text-slate-200">{t('msg.login')}</p>
          <Link to="/login" state={{ from: '/messages' }} className="btn-primary !rounded-full px-5">
            {t('auth.login')}
          </Link>
        </div>
      </div>
    );
  }

  if (id) {
    return (
      <div className="container-page max-w-2xl py-8">
        <h1 className="mb-5 text-2xl font-black tracking-tight text-slate-900 dark:text-white">{t('msg.title')}</h1>
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-pub dark:border-white/10 dark:bg-[#0b1118]">
          <Chat conversationId={id} />
        </div>
      </div>
    );
  }

  return (
    <div className="container-page max-w-2xl py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow />
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-slate-900 dark:text-white">
          <MessageSquare className="h-6 w-6 text-ocean-600 dark:text-aqua-300" /> {t('msg.title')}
        </h1>
      </div>
      {convos.length === 0 ? (
        <div className="card mx-auto flex max-w-xl flex-col items-center gap-3 p-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-500 ring-1 ring-ocean-100 dark:bg-aqua-500/10 dark:text-aqua-300 dark:ring-aqua-500/20">
            <MessageSquare className="h-7 w-7" />
          </span>
          <p className="text-base font-bold text-slate-700 dark:text-slate-200">{t('msg.empty')}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('home.heroSub')}</p>
          <Link to="/listings" className="btn-primary mt-1 !rounded-full px-5">
            {t('nav.listings')}
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {convos.map((c) => {
            const other = c.buyer_id === profile.id ? c.seller : c.buyer;
            return (
              <Link
                key={c.id}
                to={`/messages/${c.id}`}
                className="pub-card-hover group flex items-center gap-3 rounded-2xl p-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-ocean-600 to-ocean-800 text-sm font-bold text-white shadow-pub ring-2 ring-white dark:from-ocean-700 dark:to-ocean-950 dark:ring-white/10 transition group-hover:from-aqua-500 group-hover:to-aqua-600 group-hover:text-ocean-950 dark:group-hover:from-aqua-400 dark:group-hover:to-aqua-500">
                  {(other?.full_name ?? 'U').charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-800 transition group-hover:text-ocean-800 dark:text-slate-100 dark:group-hover:text-aqua-200">{other?.full_name ?? 'User'}</p>
                  {c.listings && (
                    <p className="flex items-center gap-1 truncate text-xs font-semibold text-ocean-600 dark:text-aqua-300">
                      <Search className="h-3 w-3 shrink-0" /> {c.listings.title}
                    </p>
                  )}
                  <p className="truncate text-sm text-slate-500 dark:text-slate-400">{c.last_body}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:bg-white/5 dark:text-slate-400">
                  {new Date(c.last_message_at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
