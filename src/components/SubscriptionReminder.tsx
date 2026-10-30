import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, CreditCard } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';

type ExpiringSubscription = {
  id: string;
  ends_at: string;
  plans?: { name: string; name_ar: string; price: number } | null;
};

type PendingPayment = {
  id: string;
  amount: number;
  currency: string;
  proof_url: string | null;
};

export default function SubscriptionReminder() {
  const { t, lang } = useUi();
  const { profile } = useAuth();
  const location = useLocation();
  const [expiring, setExpiring] = useState<ExpiringSubscription | null>(null);
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const refresh = () => setRefreshKey((value) => value + 1);
    window.addEventListener('dzmarine:payment-proof-updated', refresh);
    return () => window.removeEventListener('dzmarine:payment-proof-updated', refresh);
  }, []);

  useEffect(() => {
    if (!profile) {
      setExpiring(null);
      setPendingPayment(null);
      return;
    }

    let active = true;
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    Promise.all([
      supabase
        .from('subscriptions')
        .select('id, ends_at, plans(name, name_ar, price)')
        .eq('user_id', profile.id)
        .eq('status', 'active')
        .gte('ends_at', now.toISOString())
        .lte('ends_at', inSevenDays.toISOString())
        .order('ends_at')
        .limit(1)
        .maybeSingle(),
      supabase
        .from('payments')
        .select('id, amount, currency, proof_url')
        .eq('user_id', profile.id)
        .eq('status', 'pending')
        .not('subscription_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]).then(([subscriptionRes, paymentRes]) => {
      if (!active) return;
      const subscription = (subscriptionRes.data as ExpiringSubscription | null) ?? null;
      setExpiring(subscription && Number(subscription.plans?.price ?? 0) > 0 ? subscription : null);
      setPendingPayment((paymentRes.data as PendingPayment | null) ?? null);
    });

    return () => {
      active = false;
    };
  }, [profile, location.pathname, refreshKey]);

  if (!expiring && !pendingPayment) return null;

  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-DZ';
  const planName = expiring?.plans
    ? (lang === 'ar' ? expiring.plans.name_ar : expiring.plans.name)
    : null;
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="mb-5 space-y-2">
      {expiring && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">{t('subscription.expiringSoon')}</p>
              <p className="mt-0.5 text-xs opacity-90">
                {planName ? `${planName} · ` : ''}
                {t('subscription.expiresOn')} {new Date(expiring.ends_at).toLocaleDateString(locale)}
                {' — '}
                {t('subscription.renewHint')}
              </p>
            </div>
          </div>
          <Link to="/dashboard/plans" className="btn-secondary shrink-0 !px-3 !py-2 text-xs">
            {t('subscription.renew')} <Arrow className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {pendingPayment && (
        <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 sm:flex-row sm:items-center sm:justify-between dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
          <div className="flex items-start gap-2">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">
                {pendingPayment.proof_url
                  ? t('subscription.paymentAwaitingReview')
                  : t('subscription.paymentProofNeeded')}
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                {Number(pendingPayment.amount).toLocaleString()} {pendingPayment.currency}
              </p>
            </div>
          </div>
          <Link to="/dashboard/plans" className="btn-secondary shrink-0 !px-3 !py-2 text-xs">
            {t('subscription.completePayment')} <Arrow className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
