import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useUi } from '@/lib/i18n';

type Props = {
  /** Navigate to a fixed destination instead of browser history. */
  to?: string;
  /** Custom action (e.g. close a modal) instead of navigating. */
  onClick?: () => void;
  /** Show the localized label next to the arrow (icon-only by default). */
  showLabel?: boolean;
  className?: string;
  /** Destination when there is no history to go back to. */
  fallback?: string;
};

export default function BackArrow({
  to,
  onClick,
  showLabel = false,
  className = '',
  fallback = '/',
}: Props) {
  const navigate = useNavigate();
  const { t, lang } = useUi();
  // RTL: back points to the right. LTR: back points to the left.
  const ArrowIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  function handleBack() {
    if (onClick) {
      onClick();
      return;
    }
    if (to) {
      navigate(to);
      return;
    }
    if (window.history.length > 1) navigate(-1);
    else navigate(fallback);
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className={
        showLabel
          ? `back-arrow inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-ocean-700 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white ${className}`
          : `back-arrow rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-ocean-700 dark:text-slate-300 dark:hover:bg-white/5 ${className}`
      }
      aria-label={t('common.back')}
      title={t('common.back')}
    >
      <ArrowIcon className="h-[18px] w-[18px]" />
      {showLabel && <span>{t('common.back')}</span>}
    </button>
  );
}
