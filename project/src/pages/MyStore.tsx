import { useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Loader2, Store as StoreIcon, ImagePlus, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import BackArrow from '@/components/BackArrow';
import { WILAYAS, type Store } from '@/lib/types';

type StoreSubscription = {
  plan_id: string;
  ends_at: string;
  plans?: { name: string; name_ar: string; price: number } | null;
};

export default function MyStore() {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [store, setStore] = useState<Store | null>(null);
  const [subscription, setSubscription] = useState<StoreSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '', description: '', phone: '', whatsapp: '', website: '',
    facebook: '', instagram: '', wilaya: '', commune: '',
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview(null);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('stores')
      .select('*')
      .eq('owner_id', profile.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setStore(data);
          setForm({
            name: data.name,
            description: data.description,
            phone: data.phone ?? '',
            whatsapp: data.whatsapp ?? '',
            website: data.website ?? '',
            facebook: data.socials?.facebook ?? '',
            instagram: data.socials?.instagram ?? '',
            wilaya: data.wilaya,
            commune: data.commune ?? '',
          });
        }
        setLoading(false);
      });
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('subscriptions')
      .select('plan_id, ends_at, plans(name, name_ar, price)')
      .eq('user_id', profile.id)
      .eq('status', 'active')
      .gte('ends_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setSubscription((data as StoreSubscription | null) ?? null));
  }, [profile]);

  async function uploadTo(bucket: string, file: File, prefix: string): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `${user.id}/${prefix}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
    if (error) return null;
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setMessage(null);

    const socials: Record<string, string> = {};
    if (form.facebook) socials.facebook = form.facebook;
    if (form.instagram) socials.instagram = form.instagram;

    const payload: Record<string, unknown> = {
      name: form.name,
      description: form.description,
      phone: form.phone || null,
      whatsapp: form.whatsapp || null,
      website: form.website || null,
      socials,
      wilaya: form.wilaya,
      commune: form.commune || null,
    };

    if (logoFile) {
      const url = await uploadTo('stores', logoFile, 'logo');
      if (!url) {
        setMessage(t('common.error'));
        setSaving(false);
        return;
      }
      payload.logo_url = url;
    }
    if (coverFile) {
      const url = await uploadTo('stores', coverFile, 'cover');
      if (!url) {
        setMessage(t('common.error'));
        setSaving(false);
        return;
      }
      payload.cover_url = url;
    }

    if (store) {
      const { error } = await supabase.from('stores').update(payload).eq('id', store.id);
      if (error) setMessage(error.message);
      else setMessage(t('common.save'));
    } else {
      const { data, error } = await supabase
        .from('stores')
        .insert(payload as never)
        .select('id')
        .maybeSingle();
      if (error) setMessage(error.message);
      else if (data) {
        const { data: s } = await supabase.from('stores').select('*').eq('id', data.id).maybeSingle();
        setStore(s);
        setMessage(t('common.save'));
      }
    }
    setSaving(false);
  }

  if (!profile) {
    return (
      <div className="container-page py-16 text-center">
        <Link to="/login" className="btn-primary">{t('auth.login')}</Link>
      </div>
    );
  }
  if (loading) {
    return <div className="container-page py-16 text-center">{t('common.loading')}</div>;
  }

  return (
    <div className="container-page max-w-3xl py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('stores.myStore')}</h1>
      </div>

      {!store && (
        <div className="card mb-6 flex items-center gap-3 border-navy-200 bg-navy-50 p-4 text-sm text-navy-800 dark:border-navy-800 dark:bg-navy-500/10 dark:text-navy-200">
          <StoreIcon className="h-5 w-5 shrink-0" />
          {t('stores.noStore')}
        </div>
      )}

      {store && (
        <>
          <div className="mb-6 flex items-center gap-3">
            <Link to={`/stores/${store.slug}`} className="btn-secondary">
              {t('home.viewAll')}
            </Link>
            {store.is_verified && <span className="badge-approved">{t('stores.verified')}</span>}
          </div>

          <div className="card mb-6 flex flex-col gap-4 border-navy-200 p-5 dark:border-navy-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-600 dark:bg-navy-500/10 dark:text-navy-300">
                <CreditCard className="h-5 w-5" />
              </span>
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{t('monetize.currentStorePlan')}</p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                  {subscription?.plans
                    ? (lang === 'ar' ? subscription.plans.name_ar : subscription.plans.name)
                    : t('monetize.free')}
                  {subscription?.ends_at && (
                    <span className="text-xs text-slate-400">
                      {' '}— {t('listing.activeUntil')} {new Date(subscription.ends_at).toLocaleDateString()}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">{t('monetize.storePlanHint')}</p>
              </div>
            </div>
            <Link to="/dashboard/plans" className="btn-secondary shrink-0">
              {t('monetize.manageStorePlan')}
            </Link>
          </div>
        </>
      )}

      <form onSubmit={handleSave} className="card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">{t('auth.fullName')} *</label>
            <input className="input" required minLength={2} maxLength={80} value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('stores.createStore')} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('create.wilaya')} *</label>
              <select className="input" required value={form.wilaya} onChange={(e) => setForm({ ...form, wilaya: e.target.value })}>
                <option value="">—</option>
                {WILAYAS.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </div>
            <div>
              <label className="label">{t('create.commune')}</label>
              <input className="input" value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} />
            </div>
          </div>
        </div>
        <div>
          <label className="label">{t('create.descLabel')}</label>
          <textarea className="input min-h-24" maxLength={2000} value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">{t('listing.showPhone')}</label>
            <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">WhatsApp</label>
            <input className="input" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
          </div>
          <div>
            <label className="label">Website</label>
            <input className="input" type="url" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Facebook</label>
            <input className="input" type="url" value={form.facebook} onChange={(e) => setForm({ ...form, facebook: e.target.value })} />
          </div>
          <div>
            <label className="label">Instagram</label>
            <input className="input" type="url" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Logo</label>
            <div className="flex items-center gap-3">
              {logoPreview ? (
                <img src={logoPreview} alt="" className="h-16 w-16 rounded-xl object-cover" />
              ) : store?.logo_url ? (
                <img src={store.logo_url} alt="" className="h-16 w-16 rounded-xl object-cover" />
              ) : (
                <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                  <StoreIcon className="h-6 w-6 text-slate-400" />
                </span>
              )}
              <label className="btn-secondary cursor-pointer">
                <ImagePlus className="h-4 w-4" />
                <input type="file" accept="image/*" className="sr-only"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    setLogoFile(e.target.files?.[0] ?? null);
                  }} />
              </label>
            </div>
          </div>
          <div>
            <label className="label">Cover</label>
            <div className="flex items-center gap-3">
              {coverPreview ? (
                <img src={coverPreview} alt="" className="h-16 w-28 rounded-xl object-cover" />
              ) : store?.cover_url ? (
                <img src={store.cover_url} alt="" className="h-16 w-28 rounded-xl object-cover" />
              ) : (
                <span className="flex h-16 w-28 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                  <Upload className="h-5 w-5 text-slate-400" />
                </span>
              )}
              <label className="btn-secondary cursor-pointer">
                <ImagePlus className="h-4 w-4" />
                <input type="file" accept="image/*" className="sr-only"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    setCoverFile(e.target.files?.[0] ?? null);
                  }} />
              </label>
            </div>
          </div>
        </div>

        {message && (
          <p className={`rounded-lg px-3 py-2 text-sm ${
            message === t('common.save')
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
          }`}>
            {message}
          </p>
        )}
        <button type="submit" disabled={saving} className="btn-primary">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t('common.save')}
        </button>
      </form>
    </div>
  );
}
