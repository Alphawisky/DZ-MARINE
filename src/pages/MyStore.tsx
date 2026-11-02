import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  CreditCard,
  ExternalLink,
  Eye,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  ImagePlus,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import BackArrow from '@/components/BackArrow';
import { WILAYAS, wilayaLabel, type Listing, type Store } from '@/lib/types';
import { validateImageFile, imageExtension } from '@/lib/uploadValidation';

type StoreSubscription = {
  plan_id: string;
  ends_at: string;
  plans?: { name: string; name_ar: string; price: number; max_listings: number } | null;
};

const statusCls: Record<string, string> = {
  draft: 'badge-draft',
  pending: 'badge-pending',
  approved: 'badge-approved',
  rejected: 'badge-rejected',
  expired: 'badge-expired',
};

const rowIconBtn =
  'flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-ocean-200 hover:bg-ocean-50 hover:text-ocean-700 dark:border-white/10 dark:text-slate-300 dark:hover:border-ocean-500/30 dark:hover:bg-ocean-500/10';

/** Field label + input pair used by the create/edit store form. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

export default function MyStore() {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [store, setStore] = useState<Store | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [subscription, setSubscription] = useState<StoreSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const editPanelRef = useRef<HTMLDivElement>(null);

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
          // Owner view: every store listing regardless of publication status.
          void supabase
            .from('listings')
            .select('*, listing_images(*), categories(*)')
            .eq('store_id', data.id)
            .order('created_at', { ascending: false })
            .limit(50)
            .then(({ data: rows }) => setListings((rows ?? []) as Listing[]));
        }
        setLoading(false);
      });
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('subscriptions')
      .select('plan_id, ends_at, plans(name, name_ar, price, max_listings)')
      .eq('user_id', profile.id)
      .eq('status', 'active')
      .gte('ends_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setSubscription((data as StoreSubscription | null) ?? null));
  }, [profile]);

  // Toast-style status messages dismiss themselves.
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(null), 4500);
    return () => clearTimeout(id);
  }, [message]);

  async function uploadTo(bucket: string, file: File, prefix: string): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    if (await validateImageFile(file)) return null;
    const ext = imageExtension(file.type);
    const path = `${user.id}/${prefix}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: false,
      contentType: file.type,
    });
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
      const { error, data } = await supabase.from('stores').update(payload).eq('id', store.id).select('*').maybeSingle();
      if (error) setMessage(error.message);
      else {
        if (data) setStore(data);
        setMessage(t('common.save'));
      }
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

  async function handleDeleteStore() {
    if (!store) return;
    if (!window.confirm(t('stores.deleteStoreConfirm'))) return;
    setSaving(true);
    setMessage(null);
    const { error } = await supabase.from('stores').delete().eq('id', store.id);
    setSaving(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setStore(null);
    setListings([]);
    setMessage(t('stores.storeDeleted'));
  }

  /** Open/close the edit panel; opening scrolls it into view. */
  function toggleEdit() {
    setEditing((value) => {
      if (!value) {
        setTimeout(() => {
          editPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
      return !value;
    });
  }

  /**
   * Pause/resume a store listing without leaving the page. Pausing moves an
   * approved/pending listing back to draft (hidden from the public shelf);
   * resuming sends the draft back to the moderation queue.
   */
  async function togglePause(listing: Listing) {
    const nextStatus = listing.status === 'draft' ? 'pending' : 'draft';
    const { error } = await supabase.from('listings').update({ status: nextStatus }).eq('id', listing.id);
    if (error) {
      setMessage(error.message);
      return;
    }
    setListings((rows) => rows.map((row) => (row.id === listing.id ? { ...row, status: nextStatus } : row)));
  }

  async function deleteListing(listing: Listing) {
    if (!window.confirm(t('common.confirmDelete'))) return;
    const { error } = await supabase.from('listings').delete().eq('id', listing.id);
    if (error) {
      setMessage(error.message);
      return;
    }
    setListings((rows) => rows.filter((row) => row.id !== listing.id));
  }

  if (!profile) {
    return (
      <div className="container-page py-16 text-center">
        <Link to="/login" className="btn-primary">{t('auth.login')}</Link>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="pb-14" aria-busy="true">
        <div className="h-52 animate-pulse bg-slate-200/80 dark:bg-white/5 sm:h-64" />
        <div className="container-page -mt-14 sm:-mt-16">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-pub-lg dark:border-white/10 dark:bg-[#0b1118] sm:p-7">
            <div className="flex gap-5">
              <div className="-mt-16 h-24 w-24 shrink-0 animate-pulse rounded-[1.4rem] bg-slate-200 ring-4 ring-white dark:bg-white/10 dark:ring-[#0b1118] sm:h-28 sm:w-28" />
              <div className="flex-1 space-y-3 pt-2">
                <div className="h-6 w-1/2 animate-pulse rounded-full bg-slate-200/75 dark:bg-white/5" />
                <div className="h-14 w-full max-w-md animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Shelf usage mirrors the server-side quota: live listings only (draft,
  // pending, approved — not expired). The DB trigger remains authoritative.
  const liveListingCount = listings.filter((listing) =>
    ['draft', 'pending', 'approved'].includes(listing.status)
    && (!listing.expires_at || new Date(listing.expires_at) > new Date())
  ).length;
  const storeQuota = { used: liveListingCount, max: subscription?.plans?.max_listings ?? 5 };
  const roundedRating = store ? Math.round(store.rating_avg) : 0;

  return (
    <div className="pb-14">
      {message && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
          <p className={`card pointer-events-auto flex items-center gap-2 px-4 py-3 text-sm font-bold shadow-pub-lg ${
            message === t('common.save') || message === t('stores.storeDeleted')
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-red-600 dark:text-red-400'
          }`}>
            {message}
          </p>
        </div>
      )}

      {!store ? (
        <div className="container-page py-8">
          <div className="mb-6 flex items-center gap-2">
            <BackArrow />
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('stores.myStore')}</h1>
          </div>
          <div className="card mb-6 flex items-center gap-3 border-navy-200 bg-navy-50 p-4 text-sm text-navy-800 dark:border-navy-800 dark:bg-navy-500/10 dark:text-navy-200">
            <StoreIcon className="h-5 w-5 shrink-0" />
            {t('stores.noStore')}
          </div>

          {/* Store creation form */}
          <form onSubmit={handleSave} className="card space-y-5 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`${t('auth.fullName')} *`}>
                <input className="input" required minLength={2} maxLength={80} value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('stores.createStore')} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label={`${t('create.wilaya')} *`}>
                  <select className="input" required value={form.wilaya} onChange={(e) => setForm({ ...form, wilaya: e.target.value })}>
                    <option value="">—</option>
                    {WILAYAS.map((w) => <option key={w} value={w}>{wilayaLabel(w, lang)}</option>)}
                  </select>
                </Field>
                <Field label={t('create.commune')}>
                  <input className="input" value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} />
                </Field>
              </div>
            </div>
            <Field label={t('create.descLabel')}>
              <textarea className="input min-h-24" maxLength={2000} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('listing.showPhone')}>
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
              <Field label="WhatsApp">
                <input className="input" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
              </Field>
              <Field label="Website">
                <input className="input" type="url" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Facebook">
                <input className="input" type="url" value={form.facebook} onChange={(e) => setForm({ ...form, facebook: e.target.value })} />
              </Field>
              <Field label="Instagram">
                <input className="input" type="url" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Logo</label>
                <div className="flex items-center gap-3">
                  {logoPreview ? (
                    <img src={logoPreview} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                      <StoreIcon className="h-6 w-6 text-slate-400" />
                    </span>
                  )}
                  <label className="btn-secondary cursor-pointer">
                    <ImagePlus className="h-4 w-4" />
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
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
                  ) : (
                    <span className="flex h-16 w-28 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                      <Upload className="h-5 w-5 text-slate-400" />
                    </span>
                  )}
                  <label className="btn-secondary cursor-pointer">
                    <ImagePlus className="h-4 w-4" />
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
                      onChange={(e: ChangeEvent<HTMLInputElement>) => {
                        setCoverFile(e.target.files?.[0] ?? null);
                      }} />
                  </label>
                </div>
              </div>
            </div>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('common.save')}
            </button>
          </form>
        </div>
      ) : (
        <>
          {/* ── Hero: my storefront ──────────────────────────────────────── */}
          <section className="relative h-52 overflow-hidden bg-gradient-to-br from-ocean-800 via-ocean-950 to-aqua-950 sm:h-64">
            <div className="absolute inset-0">
              {store.cover_url ? (
                <img src={store.cover_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <>
                  <div
                    className="absolute inset-0 opacity-20"
                    style={{
                      backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.45) 1px, transparent 0)',
                      backgroundSize: '24px 24px',
                    }}
                  />
                  <div className="absolute -top-24 h-72 w-72 rounded-full bg-aqua-400/20 blur-3xl ltr:-right-16 rtl:-left-16" />
                  <div className="absolute -bottom-28 h-72 w-72 rounded-full bg-ocean-400/15 blur-3xl ltr:-left-16 rtl:-right-16" />
                  <StoreIcon className="absolute bottom-4 h-36 w-36 text-white/[0.07] ltr:left-1/2 rtl:right-1/2" strokeWidth={0.7} />
                </>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ocean-950/85 via-ocean-950/25 to-ocean-950/10" />
            </div>
            <div className="container-page relative flex h-full items-start gap-3 pt-4">
              <BackArrow showLabel className="!bg-white/95 !text-ocean-900 shadow-sm backdrop-blur hover:!bg-white dark:!bg-ocean-950/85 dark:!text-white" />
              <h1 className="pt-2 text-lg font-black text-white drop-shadow-sm">{t('stores.myStore')}</h1>
            </div>
          </section>

          {/* ── Identity card: profile picture front and center ──────────── */}
          <div className="container-page -mt-14 sm:-mt-16">
            <div className="relative rounded-3xl border border-slate-200/80 bg-white/95 p-5 shadow-pub-lg backdrop-blur dark:border-white/10 dark:bg-[#0b1118]/95 sm:p-7">
              <div className="flex flex-col gap-6">
                {store.logo_url ? (
                  <img
                    src={store.logo_url}
                    alt=""
                    className="relative z-10 -mt-16 h-24 w-24 shrink-0 rounded-[1.4rem] object-cover shadow-pub-lg ring-4 ring-white dark:ring-[#0b1118] sm:-mt-20 sm:h-28 sm:w-28"
                  />
                ) : (
                  <span className="relative z-10 -mt-16 flex h-24 w-24 shrink-0 items-center justify-center rounded-[1.4rem] bg-gradient-to-br from-ocean-600 to-aqua-600 text-white shadow-pub-lg ring-4 ring-white dark:ring-[#0b1118] sm:-mt-20 sm:h-28 sm:w-28">
                    <StoreIcon className="h-11 w-11" />
                  </span>
                )}

                <div>
                  <p className="pub-eyebrow">{t('stores.myStore')}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-2">
                    <h2 className="min-w-0 break-words text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-[1.7rem] sm:leading-tight">
                      {store.name}
                    </h2>
                    {store.is_verified && (
                      <span title={t('stores.verified')} className="flex items-center">
                        <BadgeCheck className="h-6 w-6 fill-emerald-500/15 text-emerald-500" />
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-ocean-400 dark:text-aqua-500" />
                    <span>{store.wilaya}</span>
                    {store.commune && <span className="text-slate-300 dark:text-slate-600">·</span>}
                    {store.commune && <span>{store.commune}</span>}
                  </p>
                </div>

                {/* Stats strip — same language as the public store page */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-white/5 dark:bg-white/[0.04] sm:gap-x-7">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl font-black leading-none text-slate-900 dark:text-white">
                      {store.rating_count > 0 ? store.rating_avg.toFixed(1) : '—'}
                    </span>
                    <div>
                      <span className="flex items-center gap-0.5" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-3.5 w-3.5 ${star <= roundedRating ? 'fill-amber-400 text-amber-400' : 'text-slate-200 dark:text-slate-700'}`}
                          />
                        ))}
                      </span>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        {t('stores.rating')} ({store.rating_count})
                      </p>
                    </div>
                  </div>
                  <span className="hidden h-9 w-px bg-slate-200 dark:bg-white/10 sm:block" />
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-ocean-400 dark:text-aqua-500" />
                    <div>
                      <p className="text-lg font-black leading-none text-slate-900 dark:text-white">{store.followers_count}</p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.followers')}</p>
                    </div>
                  </div>
                  <span className="hidden h-9 w-px bg-slate-200 dark:bg-white/10 sm:block" />
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-ocean-400 dark:text-aqua-500" />
                    <div>
                      <p className="text-lg font-black leading-none text-slate-900 dark:text-white">
                        {liveListingCount} <span className="text-xs font-bold text-slate-400">/ {storeQuota.max}</span>
                      </p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">{t('stores.listingsShort')}</p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Link to={`/stores/${store.slug}`} className="btn-secondary !px-4 !py-2.5">
                    <ExternalLink className="h-4 w-4" />
                    {t('stores.visit')}
                  </Link>
                  <Link to="/create-listing" className="btn-primary !px-4 !py-2.5">
                    <Plus className="h-4 w-4" />
                    {t('stores.addListing')}
                  </Link>
                  <span className="flex-1" />
                  <button
                    type="button"
                    onClick={toggleEdit}
                    title={t('stores.editStore')}
                    aria-expanded={editing}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                      editing
                        ? 'border-navy-300 bg-navy-50 text-navy-700 dark:border-navy-700 dark:bg-navy-500/10 dark:text-navy-200'
                        : 'border-slate-200 text-slate-500 hover:border-navy-200 hover:text-navy-700 dark:border-white/10 dark:text-slate-300 dark:hover:border-navy-700 dark:hover:text-navy-200'
                    }`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>

                {store.description && !editing && (
                  <p className="line-clamp-2 text-sm leading-7 text-slate-600 dark:text-slate-300">{store.description}</p>
                )}
              </div>
            </div>
          </div>

          {/* ── 2) Store listings ────────────────────────────────────────── */}
          <div className="container-page mt-8">
            <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="pub-eyebrow">{t('home.stores')}</p>
                  <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('stores.listings')}</h2>
                </div>
                <span className="pub-chip">
                  {liveListingCount} / {storeQuota.max} {t('stores.quotaUsage')}
                </span>
              </div>
              {liveListingCount >= storeQuota.max && (
                <div className="card mb-3 flex flex-wrap items-center gap-2 border-red-200 bg-red-50/60 p-3 text-xs font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/5 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {t('stores.quotaAtLimit')}
                  <Link to="/dashboard/plans" className="underline underline-offset-2">{t('monetize.plans')}</Link>
                </div>
              )}
              {listings.length === 0 ? (
                <div className="card flex flex-col items-center px-6 py-8 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ocean-50 text-ocean-600 dark:bg-aqua-500/10 dark:text-aqua-300">
                    <StoreIcon className="h-6 w-6" />
                  </span>
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('stores.noListingsHint')}</p>
                  <Link to="/create-listing" className="btn-primary mt-4 !py-2">
                    <Plus className="h-4 w-4" />
                    {t('stores.addListing')}
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {listings.map((listing) => {
                    const image = listing.listing_images?.[0]?.url;
                    return (
                      <div key={listing.id} className="card flex items-center gap-3 p-3 transition hover:shadow-pub">
                        {image ? (
                          <img src={image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                            <StoreIcon className="h-5 w-5 text-slate-400" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <Link to={`/listings/${listing.id}`} className="block truncate text-sm font-bold text-slate-800 hover:text-ocean-700 dark:text-slate-100 dark:hover:text-aqua-200">
                            {listing.title}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className={statusCls[listing.status] ?? 'badge-neutral'}>{t(`status.${listing.status}`)}</span>
                            {listing.price != null && (
                              <span className="font-bold text-ocean-800 dark:text-aqua-200">
                                {Number(listing.price).toLocaleString()} {t('common.dzd')}
                              </span>
                            )}
                            <span className="flex items-center gap-0.5"><Eye className="h-3 w-3" /> {listing.views}</span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {listing.status === 'draft' && (
                            <button type="button" onClick={() => togglePause(listing)} title={t('listing.resume')} className={`${rowIconBtn} hover:!border-emerald-300 hover:!bg-emerald-50 hover:!text-emerald-700 dark:hover:!bg-emerald-500/10`}>
                              <Play className="h-4 w-4" />
                            </button>
                          )}
                          {['approved', 'pending'].includes(listing.status) && (
                            <button type="button" onClick={() => togglePause(listing)} title={t('listing.pause')} className={`${rowIconBtn} hover:!border-amber-300 hover:!bg-amber-50 hover:!text-amber-700 dark:hover:!bg-amber-500/10`}>
                              <Pause className="h-4 w-4" />
                            </button>
                          )}
                          <Link to={`/listings/${listing.id}`} title={t('dashboard.preview')} className={rowIconBtn}>
                            <Eye className="h-4 w-4" />
                          </Link>
                          <Link to={`/listings/${listing.id}/edit`} title={t('dashboard.edit')} className={rowIconBtn}>
                            <Pencil className="h-4 w-4" />
                          </Link>
                          <button type="button" onClick={() => deleteListing(listing)} title={t('dashboard.delete')} className={`${rowIconBtn} hover:!border-red-300 hover:!bg-red-50 hover:!text-red-600 dark:hover:!bg-red-500/10`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-1 text-center text-[11px] text-slate-400">{t('stores.listingManageHint')}</p>
                </div>
              )}
            </section>

            {/* ── 3) Edit options — reachable only through the pencil icon ── */}
            {editing && (
              <section ref={editPanelRef} className="mt-8 scroll-mt-4">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="pub-eyebrow">{t('stores.myStore')}</p>
                    <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('stores.editStore')}</h2>
                  </div>
                </div>
                <form onSubmit={handleSave} className="card space-y-5 p-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={`${t('auth.fullName')} *`}>
                      <input className="input" required minLength={2} maxLength={80} value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('stores.createStore')} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label={`${t('create.wilaya')} *`}>
                        <select className="input" required value={form.wilaya} onChange={(e) => setForm({ ...form, wilaya: e.target.value })}>
                          <option value="">—</option>
                          {WILAYAS.map((w) => <option key={w} value={w}>{wilayaLabel(w, lang)}</option>)}
                        </select>
                      </Field>
                      <Field label={t('create.commune')}>
                        <input className="input" value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} />
                      </Field>
                    </div>
                  </div>
                  <Field label={t('create.descLabel')}>
                    <textarea className="input min-h-24" maxLength={2000} value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t('listing.showPhone')}>
                      <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </Field>
                    <Field label="WhatsApp">
                      <input className="input" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
                    </Field>
                    <Field label="Website">
                      <input className="input" type="url" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Facebook">
                      <input className="input" type="url" value={form.facebook} onChange={(e) => setForm({ ...form, facebook: e.target.value })} />
                    </Field>
                    <Field label="Instagram">
                      <input className="input" type="url" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} />
                    </Field>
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
                          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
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
                          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
                            onChange={(e: ChangeEvent<HTMLInputElement>) => {
                              setCoverFile(e.target.files?.[0] ?? null);
                            }} />
                        </label>
                      </div>
                    </div>
                  </div>

                  <button type="submit" disabled={saving} className="btn-primary">
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {t('common.save')}
                  </button>
                </form>
              </section>
            )}

            {/* ── 4) Settings — follower privacy note intact ──────────────── */}
            <section className="mt-8">
              <h2 className="mb-3 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('stores.settings')}</h2>

              <div className="card mb-4 flex flex-col gap-4 border-navy-200 p-5 dark:border-navy-800 sm:flex-row sm:items-center sm:justify-between">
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
                      {/* The Free plan never expires — only paid plans show a renewal date. */}
                      {subscription?.ends_at && Number(subscription.plans?.price ?? 0) > 0 && (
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

              <div className="card flex flex-col gap-3 border-red-200 bg-red-50/60 p-5 dark:border-red-500/20 dark:bg-red-500/5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-bold text-red-700 dark:text-red-300">{t('stores.deleteStore')}</p>
                    <p className="mt-0.5 text-xs text-red-600/80 dark:text-red-400/70">{t('stores.deleteStoreHint')}</p>
                  </div>
                </div>
                <button type="button" onClick={handleDeleteStore} disabled={saving} className="btn-danger shrink-0">
                  {t('dashboard.delete')}
                </button>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
