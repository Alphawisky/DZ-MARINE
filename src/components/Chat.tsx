import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Loader2, ArrowLeft, ArrowRight, MessageSquare } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import type { Message, Profile } from '@/lib/types';

export default function Chat({ conversationId }: { conversationId: string }) {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [other, setOther] = useState<Profile | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data: convo } = await supabase
      .from('conversations')
      .select('buyer_id, seller_id')
      .eq('id', conversationId)
      .maybeSingle();
    if (!convo || !profile) return;
    const otherId = convo.buyer_id === profile.id ? convo.seller_id : convo.buyer_id;
    const { data: otherProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', otherId)
      .maybeSingle();
    setOther((otherProfile as Profile) ?? null);
    const { data: msgs } = await supabase
      .from('messages')
      .select('*, profiles(full_name)')
      .eq('conversation_id', conversationId)
      .order('created_at');
    setMessages((msgs ?? []) as Message[]);
    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .neq('sender_id', profile.id)
      .eq('is_read', false);
  }, [conversationId, profile]);

  useEffect(() => {
    setMessages([]);
    setOther(null);
    setSendError(false);
    load();
    const channel = supabase
      .channel(`chat-${conversationId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        () => load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || !profile) return;
    setSending(true);
    setSendError(false);
    const { error } = await supabase
      .from('messages')
      .insert({ conversation_id: conversationId, body: body.trim() });
    if (error) {
      setSendError(true);
      setSending(false);
      return;
    }
    await supabase
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', conversationId);
    setBody('');
    setSending(false);
    await load();
  }

  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div className="card flex h-[70vh] flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-slate-100 p-4 dark:border-navy-800">
        <Link to="/messages" className="btn-secondary !p-2">
          <Back className="h-4 w-4" />
        </Link>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-100 text-sm font-bold text-navy-700 dark:bg-navy-800 dark:text-brass-300">
          {(other?.full_name ?? 'U').charAt(0).toUpperCase()}
        </span>
        <p className="font-semibold text-slate-800 dark:text-slate-100">{other?.full_name ?? '…'}</p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-slate-400">
            <MessageSquare className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            {t('msg.noMessages')}
          </div>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === profile?.id;
          const created = new Date(m.created_at);
          const locale = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-GB';
          const dateTime = created.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                  mine
                    ? 'rounded-br-md bg-navy-600 text-white'
                    : 'rounded-bl-md bg-slate-100 text-slate-800 dark:bg-navy-800 dark:text-slate-100'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p
                  className={`mt-1 text-[10px] ${mine ? 'text-navy-200' : 'text-slate-400'}`}
                  title={created.toLocaleString(locale, { dateStyle: 'full', timeStyle: 'medium' })}
                >
                  {dateTime}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {profile?.is_banned ? (
        <p className="p-4 text-center text-sm text-red-500">{t('msg.banned')}</p>
      ) : (
        <div className="border-t border-slate-100 dark:border-navy-800">
          {sendError && <p className="px-3 pt-2 text-xs text-red-500">{t('common.error')}</p>}
          <form onSubmit={send} className="flex gap-2 p-3">
            <input
              className="input flex-1"
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t('msg.placeholder')}
            />
            <button type="submit" disabled={sending || !body.trim()} className="btn-primary shrink-0 disabled:opacity-50">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
