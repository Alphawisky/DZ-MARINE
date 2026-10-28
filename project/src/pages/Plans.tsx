import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, Star, Store as StoreIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import PaymentProofUploader from '@/components/PaymentProofUploader';
import type { Payment, Plan, Store } from '@/lib/types';

type ActiveSubscription = {
  id: string;
  plan_id: string;
  status: string;
  ends_at: string;
  plans?: { name: string; name_ar: string; price: number } | null;
};

type PendingPayment = {
  id: string;
  amount: number;
  currency: string;
  method: Payment['method'];
  proof_url: string | null;
  created_at: string;
  subscription_id: string | null;
  subscriptions?: { plans?: { name: string; name_ar: string } | null } | null;
};

export default function Plans() {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [settings, setSettings] = useState<{ subscriptions: boolean; payments: boolean } | null>(null);
  const [current, setCurrent] = useState<ActiveSubscription | null>(null);
  const [subscribing, setSubscribing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageOk, setMessageOk] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  const [store, setStore] = useState<Pick<Store, 'id' | 'name'> | null>(null);
  const [storeLoading, setStoreLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [pRes, sRes] = await Promise.all([
        supabase.from('plans').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('site_settings').select('value').eq('key', 'monetization').maybeSingle(),
      ]);
      setPlans(pRes.data ?? []);
      if (sRes.data?.value) setSettings(sRes.data.value);
    })();
  }, []);

  useEffect(() => {
    if (!profile) {
      setStore(null);
      setStoreLoading(false);
      return;
    }
    setStoreLoading(true);
    supabase
      .from('stores')
      .select('id, name')
      .eq('owner_id', profile.id)
      .maybeSingle()
      .then(({ data }) => {
        setStore((data as Pick<Store, 'id' | 'name'> | null) ?? null);
        setStoreLoading(false);
      });
  }, [profile]);

  useEffect(() => {
    if (!profile) {
      setCurrent(null);
      return;
    }
    supabase
      .from('subscriptions')
      .select('id, plan_id, status, ends_at, plans(name, name_ar, price)')
      .eq('user_id', profile.id)
      .eq('status', 'active')
      .gte('ends_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setCurrent((data as ActiveSubscription | null) ?? null));
  }, [profile, reloadKey]);

  useEffect(() => {
    if (!profile) {
      setPendingPayment(null);
      return;
    }
    let active = true;
    supabase
      .from('payments')
      .select('id, amount, currency, method, proof_url, created_at, subscription_id, subscriptions(plans(name, name_ar))')
      .eq('user_id', profile.id)
      .eq('status', 'pending')
      .not('subscription_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setPendingPayment((data as PendingPayment | null) ?? null);
      });
    return () => {
      active = false;
    };
  }, [profile, reloadKey]);

  function show(text: string, ok = true) {
    setMessage(text);
    setMessageOk(ok);
  }

  async function subscribe(plan: Plan) {
    if (!profile) return;
    if (!store) {
      show(t('monetize.storeRequired'), false);
      return;
    }
    if (settings && !settings.subscriptions) {
      show(t('monetize.disabled'), false);
      return;
    }
    if (Number(plan.price) > 0 && settings && !settings.payments) {
      show(t('monetize.paymentsDisabled'), false);
      return;
    }

    setSubscribing(plan.id);
    setMessage(null);

    // The database function creates a pending paid subscription and its
    // payment atomically, or ensures the Free plan is active.
    const { data, error } = await supabase.rpc('subscribe_to_plan', { p_plan_id: plan.id });
    setSubscribing(null);

    if (error) {
      const msg = error.message;
      if (msg.includes('Pending subscription')) show(t('monetize.pendingExists'), false);
      else if (msg.includes('Active paid')) show(t('monetize.paidActive'), false);
      else if (msg.includes('already active')) show(t('monetize.alreadyActive'), false);
      else if (msg.includes('Subscriptions are disabled')) show(t('monetize.disabled'), false);
      else if (msg.includes('Payments are disabled')) show(t('monetize.paymentsDisabled'), false);
      else if (msg.includes('Store subscription required')) show(t('monetize.storeRequired'), false);
      else show(msg, false);
      return;
    }

    const status = (data as { status?: string } | null)?.status;
    if (status === 'pending') show(t('monetize.pending'), true);
    else show(t('monetize.freeActivated'), true);
    setReloadKey((v) => v + 1);
  }

  const currentName = current?.plans
    ? (lang === 'ar' ? current.plans.name_ar : current.plans.name)
    : null;
  const currentIsPaid = Number(current?.plans?.price ?? 0) > 0;
  const pendingPlanName = pendingPayment?.subscriptions?.plans
    ? (lang === 'ar'
      ? pendingPayment.subscriptions.plans.name_ar
      : pendingPayment.subscriptions.plans.name)
    : null;
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-DZ';
  const hasPendingPayment = Boolean(pendingPayment);

  if (!profile) {
    return (
      <div className="max-w-4xl">
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <StoreIcon className="h-10 w-10 text-slate-300" />
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('monetize.storeOnly')}</p>
          <Link to="/login" state={{ from: '/dashboard/plans' }} className="btn-primary">
            {t('auth.login')}
          </Link>
        </div>
      </div>
    );
  }

  if (storeLoading) {
    return (
      <div className="max-w-4xl space-y-4 py-10">
        <div className="skeleton h-8 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-52 w-full" />
          ))}
        </div>
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="max-w-4xl">
        <div className="card flex flex-col items-center gap-4 p-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-600 dark:bg-navy-500/10 dark:text-navy-300">
            <StoreIcon className="h-7 w-7" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('monetize.storePlans')}</h2>
            <p className="mt-2 max-w-lg text-sm text-slate-500 dark:text-slate-400">{t('monetize.storeOnly')}</p>
          </div>
          <Link to="/my-store" className="btn-primary">
            <StoreIcon className="h-4 w-4" /> {t('monetize.createStoreFirst')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <div className="mb-5">
        <p className="pub-eyebrow">{t('monetize.plans')}</p>
        <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">{t('monetize.storePlans')}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {store.name} — {t('monetize.storePlanHint')}
        </p>
      </div>
      {currentName && (
        <p className="mb-4 rounded-lg bg-navy-50 px-4 py-2 text-sm text-navy-700 dark:bg-navy-500/10 dark:text-navy-200">
          {t('monetize.current')}: <b>{currentName}</b>
          {currentIsPaid && (
            <>
              <span className="mx-1.5 opacity-60">·</span>
              {t('subscription.expiresOn')} {new Date(current!.ends_at).toLocaleDateString(locale)}
            </>
          )}
        </p>
      )}
      {settings && !settings.subscriptions && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          {t('monetize.disabled')}
        </p>
      )}
      {message && (
        <p className={`mb-4 rounded-lg px-4 py-2 text-sm ${
          messageOk
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
            : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
        }`}>
          {message}
        </p>
      )}

      {pendingPayment && (
        <div className="card mb-5 border-amber-200 p-5 dark:border-amber-500/30">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">{t('payment.pendingTitle')}</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('payment.pendingDesc')}</p>
            </div>
            <span className="badge-pending">{t('payment.pending')}</span>
          </div>

          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-navy-900/40">
              <dt className="text-slate-500 dark:text-slate-400">{t('payment.amountLabel')}</dt>
              <dd className="font-bold text-slate-800 dark:text-slate-100">
                {Number(pendingPayment.amount).toLocaleString()} {pendingPayment.currency}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-navy-900/40">
              <dt className="text-slate-500 dark:text-slate-400">{t('payment.methodLabel')}</dt>
              <dd className="font-bold text-slate-800 dark:text-slate-100">{t(`payment.${pendingPayment.method}`)}</dd>
            </div>
            {pendingPlanName && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-navy-900/40">
                <dt className="text-slate-500 dark:text-slate-400">{t('monetize.plans')}</dt>
                <dd className="font-bold text-slate-800 dark:text-slate-100">{pendingPlanName}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-navy-900/40">
              <dt className="text-slate-500 dark:text-slate-400">{t('payment.createdAt')}</dt>
              <dd className="font-bold text-slate-800 dark:text-slate-100">
                {new Date(pendingPayment.created_at).toLocaleDateString(locale)}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <PaymentProofUploader
              paymentId={pendingPayment.id}
              initialProofPath={pendingPayment.proof_url}
              onUploaded={() => setReloadKey((value) => value + 1)}
            />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const isCurrent = current?.plan_id === p.id;
          const isFreeDowngrade = Number(p.price) === 0 && currentIsPaid && !isCurrent;
          return (
            <div key={p.id} className={`card flex flex-col p-5 ${p.name === 'Pro' ? 'border-navy-400 ring-1 ring-navy-200 dark:border-navy-700 dark:ring-navy-900' : ''}`}>
              <h3 className="font-bold text-slate-900 dark:text-white">
                {lang === 'ar' ? p.name_ar : p.name}
              </h3>
              <p className="mt-2 text-2xl font-extrabold text-navy-700 dark:text-navy-400">
                {Number(p.price) === 0 ? t('monetize.free') : `${Number(p.price).toLocaleString()} ${p.currency}`}
                {Number(p.price) > 0 && <span className="text-xs font-normal text-slate-400"> {t('monetize.month')}</span>}
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-1.5 font-semibold">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <span>{p.max_listings} {t('plans.listingsIncluded')}</span>
                </li>
                <li className="flex items-start gap-1.5 font-semibold">
                  <Star className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <span>{p.featured_slots} {t('plans.featuredSlots')}</span>
                </li>
                {(p.features ?? []).map((f, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {f}
                  </li>
                ))}
              </ul>
              <button
                className="btn-primary mt-5 w-full"
                disabled={!profile || subscribing === p.id || isCurrent || isFreeDowngrade || hasPendingPayment || (settings != null && !settings.subscriptions)}
                onClick={() => subscribe(p)}
              >
                {subscribing === p.id && <Loader2 className="h-4 w-4 animate-spin" />}
                {isCurrent
                  ? t('monetize.current')
                  : hasPendingPayment
                    ? t('payment.pending')
                    : isFreeDowngrade
                      ? t('monetize.notAvailable')
                      : t('monetize.subscribe')}
              </button>
            </div>
          );
        })}
      </div>
      {!profile && (
        <p className="mt-4 text-center text-sm text-slate-500">
          <Link to="/login" state={{ from: '/dashboard/plans' }} className="font-bold text-navy-600 hover:underline dark:text-brass-300">
            {t('auth.login')}
          </Link>
        </p>
      )}
    </div>
  );
}
