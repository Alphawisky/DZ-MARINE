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
  Pencil,
  Pause,
  Play,
  Plus,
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
import { WILAYAS, type Listing, type Store } from '@/lib/types';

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
    return <div className="container-page py-16 text-center">{t('common.loading')}</div>;
  }

  // Shelf usage mirrors the server-side quota: live listings only (draft,
  // pending, approved — not expired). The DB trigger remains authoritative.
  const liveListingCount = listings.filter((listing) =>
    ['draft', 'pending', 'approved'].includes(listing.status)
    && (!listing.expires_at || new Date(listing.expires_at) > new Date())
  ).length;
  const storeQuota = { used: liveListingCount, max: subscription?.plans?.max_listings ?? 5 };

  return (
    <div className="container-page max-w-4xl py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('stores.myStore')}</h1>
      </div>

      {message && (
        <p className={`mb-6 rounded-lg px-3 py-2 text-sm ${
          message === t('common.save') || message === t('stores.storeDeleted')
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
            : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
        }`}>
          {message}
        </p>
      )}

      {!store && (
        <div className="card mb-6 flex items-center gap-3 border-navy-200 bg-navy-50 p-4 text-sm text-navy-800 dark:border-navy-800 dark:bg-navy-500/10 dark:text-navy-200">
          <StoreIcon className="h-5 w-5 shrink-0" />
          {t('stores.noStore')}
        </div>
      )}

      {store && (
        <>
          {/* 1) Store preview */}
          <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-pub dark:border-white/10 dark:bg-[#0b1118]">
            <div className="relative h-32 bg-gradient-to-br from-ocean-800 via-ocean-950 to-aqua-950 sm:h-40">
              {store.cover_url && <img src={store.cover_url} alt="" className="h-full w-full object-cover" />}
              <div className="absolute inset-0 bg-gradient-to-t from-ocean-950/80 via-ocean-950/20 to-transparent" />
            </div>
            <div className="p-5">
              <div className="-mt-14 flex items-end gap-4">
                {store.logo_url ? (
                  <img src={store.logo_url} alt="" className="h-20 w-20 shrink-0 rounded-3xl border-4 border-white bg-white object-cover shadow-pub dark:border-[#0b1118] dark:bg-[#0b1118]" />
                ) : (
                  <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl border-4 border-white bg-ocean-700 text-white shadow-pub dark:border-[#0b1118]">
                    <StoreIcon className="h-8 w-8" />
                  </span>
                )}
                <div className="min-w-0 flex-1 pb-1">
                  <p className="flex min-w-0 items-center gap-1.5 text-lg font-black text-slate-900 dark:text-white">
                    <span className="truncate">{store.name}</span>
                    {store.is_verified && <BadgeCheck className="h-5 w-5 shrink-0 text-emerald-500" />}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-ocean-400 dark:text-aqua-500" />
                      {store.wilaya}{store.commune ? ` — ${store.commune}` : ''}
                    </span>
                    <span className="flex items-center gap-1">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count})` : '—'}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3 text-ocean-400 dark:text-aqua-500" />
                      {store.followers_count} {t('stores.followers')}
                    </span>
                  </div>
                </div>
              </div>
              {store.description && (
                <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{store.description}</p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to={`/stores/${store.slug}`} className="btn-secondary !py-2">
                  <ExternalLink className="h-4 w-4" />
                  {t('stores.visit')}
                </Link>
                <Link to="/create-listing" className="btn-primary !py-2">
                  <Plus className="h-4 w-4" />
                  {t('stores.addListing')}
                </Link>
                <span className="flex-1" />
                <button
                  type="button"
                  onClick={toggleEdit}
                  title={t('stores.editStore')}
                  aria-expanded={editing}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                    editing
                      ? 'border-navy-300 bg-navy-50 text-navy-700 dark:border-navy-700 dark:bg-navy-500/10 dark:text-navy-200'
                      : 'border-slate-200 text-slate-500 hover:border-navy-200 hover:text-navy-700 dark:border-white/10 dark:text-slate-300 dark:hover:border-navy-700 dark:hover:text-navy-200'
                  }`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>

          {/* 2) Store listings */}
          <section className="mt-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">{t('stores.listings')}</h2>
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
                <StoreIcon className="h-6 w-6 text-ocean-300 dark:text-aqua-500/60" />
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('stores.noListingsHint')}</p>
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
                    <div key={listing.id} className="card flex items-center gap-3 p-3">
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

          {/* 3) Edit options — reachable only through the pencil icon */}
          {editing && (
            <section ref={editPanelRef} className="mt-8 scroll-mt-4">
              <h2 className="mb-3 text-lg font-black text-slate-900 dark:text-white">{t('stores.editStore')}</h2>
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

              <button type="submit" disabled={saving} className="btn-primary">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('common.save')}
              </button>
            </form>
            </section>
          )}

          {/* 4) Settings — follower identities stay private: the count in the
              store header above is the only thing displayed. */}
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-black text-slate-900 dark:text-white">{t('stores.settings')}</h2>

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
              <div>
                <p className="font-bold text-red-700 dark:text-red-300">{t('stores.deleteStore')}</p>
                <p className="mt-0.5 text-xs text-red-600/80 dark:text-red-400/70">{t('stores.deleteStoreHint')}</p>
              </div>
              <button type="button" onClick={handleDeleteStore} disabled={saving} className="btn-danger shrink-0">
                {t('dashboard.delete')}
              </button>
            </div>
          </section>
        </>
      )}

      {!store && (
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
      )}
    </div>
  );
}
