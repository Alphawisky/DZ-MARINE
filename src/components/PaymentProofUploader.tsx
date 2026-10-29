import { useEffect, useState, type ChangeEvent } from 'react';
import { Eye, Loader2, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUi } from '@/lib/i18n';

type Props = {
  paymentId: string;
  initialProofPath?: string | null;
  onUploaded?: () => void;
  className?: string;
};

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export default function PaymentProofUploader({
  paymentId,
  initialProofPath,
  onUploaded,
  className = '',
}: Props) {
  const { t } = useUi();
  const [current, setCurrent] = useState<string | null>(initialProofPath ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setCurrent(initialProofPath ?? null);
    supabase
      .from('payments')
      .select('proof_url')
      .eq('id', paymentId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setCurrent((data as { proof_url: string | null } | null)?.proof_url ?? null);
      });
    return () => {
      active = false;
    };
  }, [paymentId, initialProofPath]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setMessage(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError(t('payment.proofTypeError'));
      return;
    }
    if (file.size > MAX_SIZE) {
      setError(t('payment.proofSizeError'));
      return;
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      setError(t('common.error'));
      return;
    }

    setBusy(true);
    const extension = (file.name.split('.').pop() ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      || (file.type === 'application/pdf' ? 'pdf' : 'jpg');
    const path = `${user.id}/${paymentId}/${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('payment-proofs')
      .upload(path, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      setBusy(false);
      setError(t('payment.proofUploadError'));
      return;
    }

    const { error: attachError } = await supabase.rpc('attach_payment_proof', {
      p_payment_id: paymentId,
      p_proof_path: path,
    });

    if (attachError) {
      await supabase.storage.from('payment-proofs').remove([path]);
      setBusy(false);
      setError(
        attachError.message.includes('not pending')
          ? t('payment.proofNotPending')
          : t('payment.proofUploadError'),
      );
      return;
    }

    const previous = current;
    setCurrent(path);
    setBusy(false);
    setMessage(t('payment.proofUploaded'));

    if (previous && previous !== path && previous.startsWith(`${user.id}/`)) {
      await supabase.storage.from('payment-proofs').remove([previous]);
    }
    window.dispatchEvent(new CustomEvent('dzmarine:payment-proof-updated', { detail: { paymentId } }));
    onUploaded?.();
  }

  async function viewProof() {
    if (!current) return;
    setError(null);
    const { data, error: signedError } = await supabase.storage
      .from('payment-proofs')
      .createSignedUrl(current, 600);

    if (signedError || !data?.signedUrl) {
      setError(t('payment.proofOpenError'));
      return;
    }

    const link = document.createElement('a');
    link.href = data.signedUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-navy-800 dark:bg-navy-900/40 ${className}`}>
      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{t('payment.proofTitle')}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('payment.proofHint')}</p>

      {current ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="badge-approved !text-[10px]">{t('payment.proofAttached')}</span>
          <button type="button" onClick={() => void viewProof()} className="btn-secondary !px-3 !py-2 text-xs">
            <Eye className="h-3.5 w-3.5" /> {t('payment.viewProof')}
          </button>
          <label className={`btn-secondary !px-3 !py-2 text-xs ${busy ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {busy ? t('payment.uploadingProof') : t('payment.replaceProof')}
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={busy}
              onChange={(event) => void upload(event)}
            />
          </label>
        </div>
      ) : (
        <label className={`btn-secondary mt-3 !px-3 !py-2 text-xs ${busy ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {busy ? t('payment.uploadingProof') : t('payment.uploadProof')}
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={busy}
            onChange={(event) => void upload(event)}
          />
        </label>
      )}

      {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      {message && <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">{message}</p>}
    </div>
  );
}
