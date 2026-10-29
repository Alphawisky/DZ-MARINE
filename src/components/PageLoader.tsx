import { Anchor, Loader2 } from 'lucide-react';

export default function PageLoader() {
  return (
    <div
      className="relative flex min-h-[60vh] flex-col items-center justify-center gap-5 overflow-hidden px-6"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute h-72 w-72 rounded-full border border-ocean-100 dark:border-white/5" aria-hidden="true" />
      <div className="pointer-events-none absolute h-96 w-96 rounded-full border border-dashed border-ocean-100/80 dark:border-white/5" aria-hidden="true" />
      <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-ocean-500 via-ocean-700 to-ocean-950 text-white shadow-pub-lg">
        <Anchor className="h-8 w-8" />
      </span>
      <span className="relative flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-aqua-500" />
        جارٍ التحميل… · Chargement… · Loading…
      </span>
    </div>
  );
}
