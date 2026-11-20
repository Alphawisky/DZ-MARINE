import { Mail, ShieldCheck } from 'lucide-react';
import BackArrow from '@/components/BackArrow';
import { useUi } from '@/lib/i18n';
import type { LegalDoc } from '@/lib/legal';

export default function LegalPage({ doc }: { doc: LegalDoc }) {
  const { t } = useUi();

  return (
    <div className="container-page max-w-5xl py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackArrow showLabel fallback="/" />
        <span className="pub-chip">
          <ShieldCheck className="h-3.5 w-3.5 text-aqua-600 dark:text-aqua-400" />
          {doc.updated}
        </span>
      </div>

      <header className="relative mt-5 overflow-hidden rounded-3xl border border-ocean-100 bg-gradient-to-br from-white via-foam-50 to-ocean-50 p-7 shadow-pub sm:p-10 dark:border-white/10 dark:from-[#0b1118] dark:via-[#0b1118] dark:to-[#0c1a24]">
        <div className="pointer-events-none absolute -top-20 h-56 w-56 rounded-full border border-ocean-100/70 ltr:-right-16 rtl:-left-16 dark:border-white/5" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 h-64 w-64 rounded-full bg-aqua-200/25 blur-3xl ltr:left-1/3 rtl:right-1/3 dark:bg-aqua-500/10" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-ocean-500 via-ocean-700 to-ocean-950 text-white shadow-pub-lg">
            <ShieldCheck className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{doc.title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-500 dark:text-slate-400">{doc.subtitle}</p>
          </div>
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[230px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-44">
            <div className="card p-4">
              <p className="pub-eyebrow px-2">{t('shell.contents')}</p>
              <nav className="mt-3 space-y-0.5">
                {doc.sections.map((section, index) => (
                  <a
                    key={section.heading}
                    href={`#section-${index}`}
                    className="flex items-start gap-2.5 rounded-lg px-2 py-2 text-xs font-medium text-slate-500 transition hover:bg-foam-100 hover:text-ocean-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                  >
                    <span className="font-mono text-[10px] font-bold text-ocean-500 dark:text-aqua-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="leading-5">{section.heading}</span>
                  </a>
                ))}
              </nav>
            </div>
          </div>
        </aside>

        <div className="space-y-5">
          {doc.sections.map((section, index) => (
            <section
              key={section.heading}
              id={`section-${index}`}
              className="card scroll-mt-44 p-6 sm:p-8"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ocean-50 font-mono text-xs font-bold text-ocean-700 ring-1 ring-ocean-100 dark:bg-aqua-500/10 dark:text-aqua-300 dark:ring-aqua-500/20">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h2 className="pt-1 text-base font-bold text-slate-900 dark:text-white sm:text-lg">{section.heading}</h2>
              </div>
              <div className="mt-4 space-y-2.5 text-sm leading-7 text-slate-600 sm:ps-12 dark:text-slate-300">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <div className="relative mt-6 overflow-hidden rounded-2xl border border-ocean-100 bg-ocean-50/70 p-6 sm:p-8 dark:border-aqua-500/15 dark:bg-aqua-500/[0.06]">
        <div className="pointer-events-none absolute -top-16 h-44 w-44 rounded-full bg-aqua-200/30 blur-3xl ltr:-right-10 rtl:-left-10 dark:bg-aqua-500/10" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{doc.contactTitle}</h2>
            <p className="mt-2 max-w-xl text-sm leading-7 text-slate-600 dark:text-slate-300">{doc.contactBody}</p>
          </div>
          <a href="mailto:Alphawisky1990@gmail.com" className="btn-primary shrink-0">
            <Mail className="h-4 w-4" /> Alphawisky1990@gmail.com
          </a>
        </div>
      </div>
    </div>
  );
}
