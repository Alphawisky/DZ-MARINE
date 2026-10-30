import { Link } from 'react-router-dom';
import { Anchor, Waves } from 'lucide-react';
import BackArrow from '@/components/BackArrow';

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
      <BackArrow />
      <Waves className="h-16 w-16 text-navy-300 dark:text-navy-700" />
      <h1 className="text-6xl font-bold text-slate-900 dark:text-white">404</h1>
      <p className="text-slate-500 dark:text-slate-400">
        <Anchor className="inline h-5 w-5 ltr:mr-1 rtl:ml-1 text-navy-500" />
        Page not found
      </p>
      <Link to="/" className="btn-primary">Home</Link>
    </div>
  );
}
