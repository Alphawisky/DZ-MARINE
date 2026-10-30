import { useEffect, useState } from 'react';
import { KeyRound, Loader2, Mail } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, type Lang } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { WILAYAS, wilayaLabel } from '@/lib/types';
import {
  authErrorKey,
  isUsernameAvailable,
  isValidUsername,
  normalizeUsername,
} from '@/lib/usernames';

export default function Settings() {
  const { t, lang, setLang } = useUi();
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [wilaya, setWilaya] = useState('');
  const [contacts, setContacts] = useState<{ id?: string; label: string; phone: string }[]>([{ label: 'phone', phone: '' }]);
  const [message, setMessage] = useState<string | null>(null);
  const [messageOk, setMessageOk] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetMessageOk, setResetMessageOk] = useState(true);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name);
    setUsername(profile.username ?? '');
    setWilaya(profile.wilaya ?? '');
    supabase
      .from('user_contacts')
      .select('*')
      .eq('user_id', profile.id)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setContacts(data.map((c) => ({ id: c.id, label: c.label, phone: c.phone })));
        }
      });
  }, [profile]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;

    const normalizedUsername = normalizeUsername(username);
    if (!isValidUsername(normalizedUsername)) {
      setMessageOk(false);
      setMessage(t('auth.usernameInvalid'));
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const available = await isUsernameAvailable(normalizedUsername);
      if (!available) {
        setSaving(false);
        setMessageOk(false);
        setMessage(t('auth.usernameTaken'));
        return;
      }
    } catch {
      setSaving(false);
      setMessageOk(false);
      setMessage(t('common.error'));
      return;
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ full_name: fullName, username: normalizedUsername, wilaya: wilaya || null })
      .eq('id', profile.id);
    if (profileError) {
      setSaving(false);
      setMessageOk(false);
      setMessage(profileError.message);
      return;
    }

    let contactError: string | null = null;
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      for (const c of contacts) {
        if (!c.phone.trim()) continue;
        const { error } = c.id
          ? await supabase.from('user_contacts').update({ phone: c.phone }).eq('id', c.id)
          : await supabase.from('user_contacts').insert({ user_id: user.id, phone: c.phone, is_primary: c.label === 'phone' });
        if (error) {
          contactError = error.message;
          break;
        }
      }
    }
    await refreshProfile();
    setSaving(false);
    setMessageOk(!contactError);
    setMessage(contactError ?? t('common.save'));
  }

  async function sendPasswordReset() {
    setResetSending(true);
    setResetMessage(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) {
        setResetMessageOk(false);
        setResetMessage(t('auth.noEmail'));
        return;
      }
      sessionStorage.setItem('dzmarine_after_auth', '/reset-password');
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: window.location.origin + '/auth/callback',
      });
      if (error) {
        const key = authErrorKey(error.message);
        setResetMessageOk(false);
        setResetMessage(key ? t(key) : error.message);
        return;
      }
      setResetMessageOk(true);
      setResetMessage(t('auth.resetLinkSent'));
    } catch {
      setResetMessageOk(false);
      setResetMessage(t('common.error'));
    } finally {
      setResetSending(false);
    }
  }

  if (!profile) {
    return <div className="card p-10 text-center text-slate-500">{t('auth.login')}</div>;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <form onSubmit={save} className="card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">{t('auth.fullName')}</label>
            <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <label className="label">{t('auth.username')}</label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 ltr:left-3.5 rtl:right-3.5">@</span>
              <input
                className="input ltr:pl-8 rtl:pr-8"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                autoCapitalize="none"
                spellCheck={false}
                maxLength={30}
                placeholder={t('auth.usernamePlaceholder')}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">{t('auth.usernameHint')}</p>
          </div>
          <div>
            <label className="label">{t('listings.wilaya')}</label>
            <select className="input" value={wilaya} onChange={(e) => setWilaya(e.target.value)}>
              <option value="">—</option>
              {WILAYAS.map((w) => <option key={w} value={w}>{wilayaLabel(w, lang)}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="label">{t('listing.showPhone')}</label>
          <div className="space-y-2">
            {contacts.map((c, i) => (
              <div key={i} className="flex gap-2">
                <input className="input" placeholder="+213..." value={c.phone}
                  onChange={(e) => setContacts(contacts.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} />
                {contacts.length > 1 && (
                  <button type="button" className="btn-secondary shrink-0 text-red-500"
                    onClick={() => {
                      if (c.id) supabase.from('user_contacts').delete().eq('id', c.id);
                      setContacts(contacts.filter((_, j) => j !== i));
                    }}>
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
          {contacts.length < 5 && (
            <button type="button" className="btn-secondary mt-2 !py-1.5 text-xs"
              onClick={() => setContacts([...contacts, { label: 'phone', phone: '' }])}>
              + {t('common.more')}
            </button>
          )}
        </div>

        <div>
          <label className="label">Language / اللغة / Langue</label>
          <div className="flex gap-2">
            {(['ar', 'fr', 'en'] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
                  lang === l
                    ? 'border-navy-500 bg-navy-50 text-navy-700 dark:bg-navy-500/15 dark:text-navy-300'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {l === 'ar' ? 'العربية' : l === 'fr' ? 'Français' : 'English'}
              </button>
            ))}
          </div>
        </div>

        {message && (
          <p className={`rounded-lg px-3 py-2 text-sm ${
            messageOk
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
          }`}>
            {message}
          </p>
        )}
        <button type="submit" disabled={saving} className="btn-primary">{t('common.save')}</button>
      </form>

      <div className="card space-y-4 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">{t('auth.changePassword')}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.changePasswordDesc')}</p>
          </div>
        </div>
        {resetMessage && (
          <p className={`rounded-lg px-3 py-2 text-sm ${
            resetMessageOk
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
          }`}>
            {resetMessage}
          </p>
        )}
        <button type="button" onClick={sendPasswordReset} disabled={resetSending} className="btn-secondary">
          {resetSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
          {t('auth.sendResetLink')}
        </button>
      </div>
    </div>
  );
}
