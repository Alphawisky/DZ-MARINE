import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Waves } from 'lucide-react';
import { useUi } from '@/lib/i18n';

type Props = {
  eyebrow: string;
  title: string;
  to: string;
};

export default function SectionHead({ eyebrow, title, to }: Props) {
  const { t, lang } = useUi();
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <p className="pub-eyebrow flex items-center gap-1.5">
          <Waves className="h-3.5 w-3.5" /> {eyebrow}
        </p>
        <h2 className="mt-1.5 text-[22px] font-black leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[27px]">
          {title}
        </h2>
      </div>
      <Link
        to={to}
        className="group inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-bold text-ocean-800 shadow-pub transition duration-200 hover:border-ocean-200 hover:bg-ocean-50 hover:shadow-pub-lg dark:border-white/10 dark:bg-white/5 dark:text-aqua-200 dark:hover:border-aqua-500/30 dark:hover:bg-aqua-500/10"
      >
        {t('home.viewAll')}
        <Arrow className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
      </Link>
    </div>
  );
}
