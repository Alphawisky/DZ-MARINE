import { X } from 'lucide-react';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';

const REASONS = ['scam', 'prohibited', 'wrong_category', 'duplicate', 'sold', 'other'] as const;

export default function ReportModal({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const { t } = useUi();
  const [reason, setReason] = useState<string>('scam');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setLoading(true);
    setError(null);
    const { error: insertError } = await supabase
      .from('reports')
      .insert({ listing_id: listingId, reason, description: description || null });
    setLoading(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setSubmitted(true);
  }

  return (
    <div className="pub-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in" onClick={onClose}>
      <div className="card pub-modal-in w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('report.title')}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        {submitted ? (
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            {t('report.thanks')}
          </p>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="label">{t('report.reason')} *</label>
              <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map((r) => (
                  <option key={r} value={r}>{t(`report.${r}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('report.desc')}</label>
              <textarea className="input min-h-24" maxLength={1000} value={description}
                onChange={(e) => setDescription(e.target.value)} />
            </div>
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={submit} disabled={loading}>
                {loading ? '...' : t('report.submit')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
