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
        <h1 className="mb-6 flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
          <MessageSquare className="h-6 w-6 text-navy-600 dark:text-brass-300" /> {t('msg.title')}
        </h1>
        <div className="card flex flex-col items-center gap-4 p-10 text-center">
          <p className="text-slate-500 dark:text-slate-400">{t('msg.login')}</p>
          <Link to="/login" state={{ from: '/messages' }} className="btn-primary">
            {t('auth.login')}
          </Link>
        </div>
      </div>
    );
  }

  if (id) {
    return (
      <div className="container-page max-w-2xl py-8">
        <h1 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">{t('msg.title')}</h1>
        <Chat conversationId={id} />
      </div>
    );
  }

  return (
    <div className="container-page max-w-2xl py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow />
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
          <MessageSquare className="h-6 w-6 text-navy-600 dark:text-brass-300" /> {t('msg.title')}
        </h1>
      </div>
      {convos.length === 0 ? (
        <div className="card p-10 text-center text-slate-500 dark:text-slate-400">{t('msg.empty')}</div>
      ) : (
        <div className="space-y-2">
          {convos.map((c) => {
            const other = c.buyer_id === profile.id ? c.seller : c.buyer;
            return (
              <Link
                key={c.id}
                to={`/messages/${c.id}`}
                className="card card-hover flex items-center gap-3 p-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-100 text-sm font-bold text-navy-700 dark:bg-navy-800 dark:text-brass-300">
                  {(other?.full_name ?? 'U').charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{other?.full_name ?? 'User'}</p>
                  {c.listings && (
                    <p className="flex items-center gap-1 truncate text-xs text-navy-600 dark:text-brass-300">
                      <Search className="h-3 w-3 shrink-0" /> {c.listings.title}
                    </p>
                  )}
                  <p className="truncate text-sm text-slate-500 dark:text-slate-400">{c.last_body}</p>
                </div>
                <span className="shrink-0 text-end text-[10px] font-medium leading-tight text-slate-400">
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
