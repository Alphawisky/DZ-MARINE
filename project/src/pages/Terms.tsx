import LegalPage from '@/components/LegalPage';
import { useUi } from '@/lib/i18n';
import { termsContent } from '@/lib/legal';
import { usePageMeta } from '@/lib/seo';

export default function Terms() {
  const { lang } = useUi();
  const doc = termsContent[lang];

  usePageMeta({
    title: `${doc.title} — DZ Marine`,
    description: doc.subtitle,
    canonical: '/terms',
  });

  return <LegalPage doc={doc} />;
}
