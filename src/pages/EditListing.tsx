import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi, localizeName } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import BackArrow from '@/components/BackArrow';
import { WILAYAS, wilayaLabel, type Category, type Listing } from '@/lib/types';
import { COMMUNES } from '@/lib/communes';

export default function EditListing() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '', description: '', price: '', negotiable: false,
    condition: 'used' as 'new' | 'used', category_id: '', wilaya: '', commune: '',
  });

  useEffect(() => {
    (async () => {
      const [catRes, listRes] = await Promise.all([
        supabase.from('categories').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('listings').select('*, categories(*)').eq('id', id!).maybeSingle(),
      ]);
      setCategories(catRes.data ?? []);
      if (listRes.data) {
        const l = listRes.data;
        setListing(l);
        setForm({
          title: l.title,
          description: l.description,
          price: l.price == null ? '' : String(l.price),
          negotiable: l.negotiable,
          condition: l.condition,
          category_id: l.category_id ?? '',
          wilaya: l.wilaya,
          commune: l.commune ?? '',
        });
      }
      setLoading(false);
    })();
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const { error } = await supabase
      .from('listings')
      .update({
        title: form.title,
        description: form.description,
        price: form.price === '' ? null : Number(form.price),
        negotiable: form.negotiable,
        condition: form.condition,
        category_id: form.category_id || null,
        wilaya: form.wilaya,
        commune: form.commune || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id!);
    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    navigate(`/dashboard?preview=${id}`);
  }

  function handleCancel() {
    if (window.history.length > 1) navigate(-1);
    else navigate('/dashboard');
  }

  if (loading) {
    return (
      <div className="container-page mx-auto max-w-3xl space-y-4 py-16">
        <div className="skeleton h-9 w-64 max-w-full" />
        <div className="skeleton h-12 w-full" />
        <div className="skeleton h-40 w-full" />
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }
  if (!listing) {
    return <div className="container-page py-16 text-center text-slate-500">{t('listings.noResults')}</div>;
  }
  if (profile && listing.user_id !== profile.id && profile.role !== 'admin') {
    return <div className="container-page py-16 text-center text-slate-500">{t('common.unauthorized')}</div>;
  }

  return (
    <div className="container-page max-w-3xl py-8">
      <div className="mb-6 flex items-center gap-2">
        <BackArrow fallback="/dashboard" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('dashboard.edit')}</h1>
      </div>
      <form onSubmit={handleSubmit} className="card space-y-5 p-6">
        <div>
          <label className="label">{t('create.titleLabel')} *</label>
          <input className="input" required minLength={5} maxLength={120} value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        <div>
          <label className="label">{t('create.descLabel')}</label>
          <textarea className="input min-h-32" maxLength={5000} value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">{t('create.price')}</label>
            <input className="input" type="number" min={0} value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={form.negotiable} onChange={(e) => setForm({ ...form, negotiable: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-navy-600" />
              {t('listings.negotiable')}
            </label>
          </div>
          <div>
            <label className="label">{t('listings.condition')} *</label>
            <div className="flex gap-2">
              {(['new', 'used'] as const).map((c) => (
                <button type="button" key={c} onClick={() => setForm({ ...form, condition: c })}
                  className={`flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    form.condition === c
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
            <select className="input" required value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">—</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{localizeName(c, lang)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">{t('create.wilaya')} *</label>
            <select className="input" required value={form.wilaya}
              onChange={(e) => setForm({ ...form, wilaya: e.target.value, commune: '' })}>
              <option value="">—</option>
              {WILAYAS.map((w) => <option key={w} value={w}>{wilayaLabel(w, lang)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t('create.commune')}</label>
            <select className="input" value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} disabled={!form.wilaya}>
              <option value="">—</option>
              {(COMMUNES[form.wilaya] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">{error}</p>
        )}
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('edit.statusKept')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('common.save')}
          </button>
          <button type="button" onClick={handleCancel} disabled={saving} className="btn-secondary">
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
