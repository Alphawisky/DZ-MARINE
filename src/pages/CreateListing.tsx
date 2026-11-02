import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ImagePlus, X, Loader2, Phone, Check, ArrowLeft, ArrowRight, Images, AlertTriangle, Store as StoreIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import BackArrow from '@/components/BackArrow';
import { WILAYAS, wilayaLabel, type Category } from '@/lib/types';
import { COMMUNES } from '@/lib/communes';
import { areListingTitlesSimilar, type ListingDuplicate } from '@/lib/listingDuplicates';
import { validateImageFile, imageExtension } from '@/lib/uploadValidation';

type Contact = { id: string | undefined; label: string; phone: string };

export default function CreateListing() {
  const { t, lang } = useUi();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1); // 1 info, 2 phone, 3 photos, 4 review+confirm
  const [categories, setCategories] = useState<Category[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [myStore, setMyStore] = useState<{ id: string; name: string } | null>(null);
  const [storeQuota, setStoreQuota] = useState<{ used: number; max: number } | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [freePrice, setFreePrice] = useState(false);
  const [negotiable, setNegotiable] = useState(false);
  const [condition, setCondition] = useState<'new' | 'used'>('used');
  const [categoryId, setCategoryId] = useState('');
  const [wilaya, setWilaya] = useState('');
  const [commune, setCommune] = useState('');
  const [contactId, setContactId] = useState<string | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [duplicates, setDuplicates] = useState<ListingDuplicate[]>([]);
  const [duplicateAck, setDuplicateAck] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);

  useEffect(() => {
    supabase.from('categories').select('*').eq('is_active', true).order('sort_order')
      .then(({ data }) => setCategories(data ?? []));
  }, []);

  // Create previews from the current files and revoke the previous object
  // URLs on every change/unmount so the browser can free the memory.
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  useEffect(() => {
    setDuplicates([]);
    setDuplicateAck(false);
  }, [title, categoryId, wilaya]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setContactsLoading(false);
        return;
      }
      const { data } = await supabase
        .from('user_contacts')
        .select('id, label, phone')
        .eq('user_id', user.id)
        .order('is_primary', { ascending: false });
      setContacts((data ?? []) as Contact[]);
      setContactsLoading(false);
    })();
  }, []);

  // Listings created by a store owner are automatically published under
  // their store (the DB trigger rejects stores they do not own).
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('stores').select('id, name').eq('owner_id', user.id).maybeSingle();
      setMyStore(data as { id: string; name: string } | null);
      if (!data) return;

      // Free stores can hold 5 live listings; an active plan raises the
      // ceiling. The DB trigger enforces it server-side — this is the UI view.
      const now = new Date().toISOString();
      const [usedRes, subRes] = await Promise.all([
        supabase
          .from('listings')
          .select('id', { count: 'exact', head: true })
          .eq('store_id', data.id)
          .in('status', ['draft', 'pending', 'approved'])
          .or(`expires_at.is.null,expires_at.gt.${now}`),
        supabase
          .from('subscriptions')
          .select('plans(max_listings)')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .gt('ends_at', now)
          .order('ends_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const max = ((subRes.data?.plans as unknown as { max_listings: number } | null)?.max_listings) ?? 5;
      setStoreQuota({ used: usedRes.count ?? 0, max });
    })();
  }, []);

  async function onFilesPicked(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;

    const checks = await Promise.all(picked.map(async (file) => ({
      file,
      error: await validateImageFile(file),
    })));
    const valid = checks.filter((item) => !item.error).map((item) => item.file);
    const rejected = checks.some((item) => Boolean(item.error));
    const merged = [...files, ...valid];
    if (merged.length > 10) {
      setError(t('create.imageError'));
      setFiles(merged.slice(0, 10));
      return;
    }
    setError(rejected ? t('create.imageError') : null);
    setFiles(merged);
  }

  function removeFile(idx: number) {
    setFiles(files.filter((_, i) => i !== idx));
  }

  async function uploadImages(listingId: string): Promise<string[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const urls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      if (await validateImageFile(files[i])) continue;
      const ext = imageExtension(files[i].type);
      const path = `${user.id}/${listingId}/${i}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('listings').upload(path, files[i], {
        upsert: false,
        contentType: files[i].type,
      });
      if (error) continue;
      const { data } = supabase.storage.from('listings').getPublicUrl(path);
      urls.push(data.publicUrl);
    }
    return urls;
  }

  async function checkDuplicates(): Promise<ListingDuplicate[]> {
    const cleanTitle = title.trim();
    if (!cleanTitle || !categoryId || !wilaya) return [];

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [titleRes, areaRes] = await Promise.all([
      supabase
        .from('listings')
        .select('id, title, listing_number, wilaya, created_at')
        .eq('status', 'approved')
        .ilike('title', `%${cleanTitle}%`)
        .limit(6),
      supabase
        .from('listings')
        .select('id, title, listing_number, wilaya, created_at')
        .eq('status', 'approved')
        .eq('category_id', categoryId)
        .eq('wilaya', wilaya)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    const matches = new Map<string, ListingDuplicate>();
    const rows = [
      ...(titleRes.data ?? []),
      ...(areaRes.data ?? []),
    ] as ListingDuplicate[];
    for (const row of rows) {
      if (row.id && areListingTitlesSimilar(cleanTitle, row.title)) {
        matches.set(row.id, row);
      }
    }
    return [...matches.values()].slice(0, 5);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (duplicates.length > 0 && !duplicateAck) {
      setError(t('create.duplicateBlocked'));
      return;
    }
    setError(null);
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      navigate('/login');
      return;
    }
    const chosen = contacts.find((c) => c.id === contactId) ?? null;
    const { data: contactRow } = chosen?.id
      ? await supabase.from('user_contacts').select('id').eq('id', chosen.id).maybeSingle()
      : { data: null };
    const { data: listing, error: insertError } = await supabase
      .from('listings')
      .insert({
        title,
        description,
        price: freePrice ? null : price === '' ? null : Number(price),
        negotiable,
        condition,
        category_id: categoryId,
        wilaya,
        commune: commune || null,
        contact_id: contactRow?.id ?? null,
        store_id: myStore?.id ?? null,
        status: 'draft',
      })
      .select('id')
      .single();
    if (insertError || !listing) {
      // Server quota rejection → localized, actionable message.
      if (insertError?.message.includes('STORE_LISTING_LIMIT_REACHED')) setError(t('create.storeLimitReached'));
      else setError(insertError?.message ?? t('common.error'));
      setLoading(false);
      return;
    }
    if (files.length > 0) {
      const urls = await uploadImages(listing.id);
      if (urls.length > 0) {
        await supabase.from('listing_images').insert(
          urls.map((url, i) => ({ listing_id: listing.id, url, sort_order: i }))
        );
      }
    }
    setLoading(false);
    navigate(`/dashboard?preview=${listing.id}`);
  }

  async function goNext() {
    if (checkingDuplicates) return;
    setError(null);
    if (step === 1) {
      if (!title.trim() || title.trim().length < 5 || !categoryId || !wilaya) {
        setError(t('create.required'));
        return;
      }
      if (myStore && storeQuota && storeQuota.used >= storeQuota.max) {
        setError(t('create.storeLimitReached'));
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!contactId) {
        setError(t('create.required'));
        return;
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      setCheckingDuplicates(true);
      try {
        const matches = await checkDuplicates();
        setDuplicates(matches);
        setDuplicateAck(false);
      } finally {
        setCheckingDuplicates(false);
        setStep(4);
      }
    }
  }

  const selCategory = categories.find((c) => c.id === categoryId) ?? null;

  const steps = [
    { n: 1, label: t('create.step1') },
    { n: 2, label: t('create.step2') },
    { n: 3, label: t('create.step3') },
    { n: 4, label: t('create.review') },
  ];

  const ArrowNext = lang === 'ar' ? ArrowLeft : ArrowRight;
  const ArrowBack = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-3xl py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow fallback="/dashboard" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('create.title')}</h1>
      </div>

      {/* Stepper */}
      <div className="mb-6 flex items-center gap-2">
        {steps.map((s, i) => (
          <div key={s.n} className="flex flex-1 items-center gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition ${
                  step > s.n
                    ? 'bg-emerald-500 text-white'
                    : step === s.n
                      ? 'bg-navy-600 text-white shadow-lift'
                      : 'bg-slate-200 text-slate-500 dark:bg-navy-800 dark:text-slate-400'
                }`}
              >
                {step > s.n ? <Check className="h-4 w-4" /> : s.n}
              </span>
              <span className={`hidden text-xs font-semibold sm:block ${step >= s.n ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400'}`}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`h-0.5 flex-1 rounded-full transition ${step > s.n ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-navy-800'}`} />
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="card space-y-5 p-6">
        {/* ============ Step 1: listing info ============ */}
        {step === 1 && (
          <div className="animate-fade-in space-y-5">
            {myStore && (
              storeQuota && storeQuota.used >= storeQuota.max ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {t('create.storeLimitReached')}
                  <Link to="/dashboard/plans" className="underline underline-offset-2">{t('monetize.plans')}</Link>
                </div>
              ) : (
                <p className="flex flex-wrap items-center gap-2 rounded-xl bg-foam-50 px-3 py-2 text-xs font-semibold text-ocean-700 dark:bg-aqua-500/10 dark:text-aqua-300">
                  <StoreIcon className="h-4 w-4 shrink-0" />
                  {t('stores.publishAsStore')} — {myStore.name}
                  {storeQuota && (
                    <span className="text-slate-400">({storeQuota.used} / {storeQuota.max} {t('stores.quotaUsage')})</span>
                  )}
                </p>
              )
            )}
            <div>
              <label className="label">{t('create.titleLabel')} *</label>
              <input className="input" required minLength={5} maxLength={120} value={title}
                onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="label">{t('create.descLabel')}</label>
              <textarea className="input min-h-32" maxLength={5000} value={description}
                onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">{t('create.price')}</label>
                <div className="flex gap-2">
                  <input className="input" type="number" min={0} disabled={freePrice} value={freePrice ? '' : price}
                    onChange={(e) => setPrice(e.target.value)} />
                  <label className="btn-secondary shrink-0 cursor-pointer select-none">
                    <input type="checkbox" className="sr-only" checked={freePrice} onChange={(e) => setFreePrice(e.target.checked)} />
                    {t('create.free')}
                  </label>
                </div>
                <label className="mt-2 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-navy-600" />
                  {t('listings.negotiable')}
                </label>
              </div>
              <div>
                <label className="label">{t('listings.condition')} *</label>
                <div className="flex gap-2">
                  {(['new', 'used'] as const).map((c) => (
                    <button type="button" key={c} onClick={() => setCondition(c)}
                      className={`flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                        condition === c
                          ? 'border-navy-500 bg-navy-50 text-navy-700 dark:bg-navy-500/15 dark:text-navy-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}>
                      {c === 'new' ? t('listings.new') : t('listings.used')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label">{t('create.category')} *</label>
                <select className="input" required value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">—</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{localizeName(c, lang)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{t('create.wilaya')} *</label>
                <select className="input" required value={wilaya}
                  onChange={(e) => { setWilaya(e.target.value); setCommune(''); }}>
                  <option value="">—</option>
                  {WILAYAS.map((w) => <option key={w} value={w}>{wilayaLabel(w, lang)}</option>)}
                </select>
              </div>
              <div>
                <label className="label">{t('create.commune')}</label>
                <select className="input" value={commune} onChange={(e) => setCommune(e.target.value)} disabled={!wilaya}>
                  <option value="">—</option>
                  {(COMMUNES[wilaya] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* ============ Step 2: phone selection (mandatory) ============ */}
        {step === 2 && (
          <div className="animate-fade-in space-y-4">
            <p className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <Phone className="h-4 w-4 text-navy-600 dark:text-brass-300" /> {t('create.phonePrompt')}
            </p>
            {contactsLoading ? (
              <div className="skeleton h-14" />
            ) : contacts.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <p className="flex items-center gap-2 font-semibold"><X className="h-4 w-4" /> {t('create.noPhones')}</p>
                <Link to="/dashboard/settings" className="btn-primary mt-3 inline-flex !py-2 text-sm">
                  {t('create.goSettings')}
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {contacts.map((c) => (
                  <button
                    type="button"
                    key={c.id ?? c.phone}
                    onClick={() => setContactId(c.id ?? null)}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-start transition ${
                      contactId === c.id
                        ? 'border-navy-500 bg-navy-50 ring-2 ring-navy-500/20 dark:bg-navy-500/15'
                        : 'border-slate-200 hover:border-slate-300 dark:border-navy-800 dark:hover:border-navy-700'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-full ${contactId === c.id ? 'bg-navy-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-navy-800 dark:text-slate-300'}`}>
                        <Phone className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="block font-semibold text-slate-800 dark:text-slate-100" dir="ltr">{c.phone}</span>
                        {c.label && c.label !== 'phone' && <span className="text-xs text-slate-400">{c.label}</span>}
                      </span>
                    </span>
                    {contactId === c.id && <Check className="h-5 w-5 text-emerald-500" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============ Step 3: photos only ============ */}
        {step === 3 && (
          <div className="animate-fade-in space-y-5">
            <div>
              <label className="label">{t('create.images')}</label>
              <div className="flex flex-wrap gap-3">
                {previews.map((p, i) => (
                  <div key={i} className="relative h-20 w-20 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                    <img src={p} alt="" className="h-full w-full object-cover" />
                    <button type="button" onClick={() => removeFile(i)}
                      className="absolute top-1 ltr:right-1 rtl:left-1 rounded-full bg-red-500 p-0.5 text-white">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {files.length < 10 && (
                  <button type="button" onClick={() => fileRef.current?.click()}
                    className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-slate-400 transition hover:border-navy-400 hover:text-navy-500 dark:border-slate-600">
                    <ImagePlus className="h-5 w-5" />
                    <span className="text-[10px]">{files.length}/10</span>
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={onFilesPicked} />
            </div>
          </div>
        )}

        {/* ============ Step 4: full review + confirm ============ */}
        {step === 4 && (
          <div className="animate-fade-in space-y-5">
            {/* Photo preview */}
            {previews.length > 0 && (
              <div>
                <label className="label">{t('create.images')}</label>
                <div className="flex flex-wrap gap-3">
                  {previews.map((p, i) => (
                    <div key={i} className="relative h-24 w-32 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                      <img src={p} alt="" className="h-full w-full object-cover" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="rounded-xl border border-slate-200 p-4 text-sm dark:border-navy-800">
              <p className="mb-3 flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                <Images className="h-4 w-4 text-navy-600 dark:text-brass-300" /> {t('create.review')}
              </p>
              <dl className="space-y-1.5 text-slate-600 dark:text-slate-300">
                <div className="flex gap-2"><dt className="font-medium">{t('create.field.title')}:</dt><dd className="truncate">{title}</dd></div>
                {selCategory && <div className="flex gap-2"><dt className="font-medium">{t('create.field.cat')}:</dt><dd>{localizeName(selCategory, lang)}</dd></div>}
                <div className="flex gap-2"><dt className="font-medium">{t('create.field.loc')}:</dt><dd>{wilaya}{commune ? ` — ${commune}` : ''}</dd></div>
                <div className="flex gap-2"><dt className="font-medium">{t('create.field.price')}:</dt><dd>{freePrice ? t('create.free') : price !== '' ? `${Number(price).toLocaleString()} ${t('common.dzd')}` : '—'}{negotiable ? ` (${t('listings.negotiable')})` : ''}</dd></div>
                <div className="flex gap-2"><dt className="font-medium">{t('create.field.cond')}:</dt><dd>{condition === 'new' ? t('listings.new') : t('listings.used')}</dd></div>
                <div className="flex gap-2"><dt className="font-medium">{t('create.step2')}:</dt><dd dir="ltr">{contacts.find((c) => c.id === contactId)?.phone ?? '—'}</dd></div>
              </dl>
            </div>

            {duplicates.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="flex items-start gap-2 font-bold">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {t('create.duplicateWarning')}
                </p>
                <ul className="mt-3 space-y-2">
                  {duplicates.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 px-3 py-2 dark:bg-navy-950/30">
                      <Link
                        to={`/listings/${item.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 truncate font-semibold underline underline-offset-2 hover:opacity-80"
                      >
                        {item.title}
                      </Link>
                      <span className="shrink-0 text-[11px] opacity-80">
                        {item.listing_number} · {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
                <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={duplicateAck}
                    onChange={(event) => setDuplicateAck(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600"
                  />
                  {t('create.duplicateConfirm')}
                </label>
              </div>
            )}

            <p className="text-sm text-slate-500 dark:text-slate-400">{t('create.pending')}</p>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">{error}</p>
        )}

        {/* Navigation buttons */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-navy-800">
          {step > 1 ? (
            <button type="button" onClick={() => { setStep(step - 1); setError(null); }} className="btn-secondary">
              <ArrowBack className="h-4 w-4" /> {t('create.back')}
            </button>
          ) : (
            <span />
          )}
          {step < 4 ? (
            <button type="button" onClick={() => void goNext()} disabled={checkingDuplicates} className="btn-primary">
              {checkingDuplicates
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <>{t('create.next')} <ArrowNext className="h-4 w-4" /></>}
              {checkingDuplicates && t('create.duplicateChecking')}
            </button>
          ) : (
            <button type="submit" disabled={loading} className="btn-primary">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? t('create.submitting') : t('create.submit')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
