import LegalPage from '@/components/LegalPage';
import { useUi } from '@/lib/i18n';
import { privacyContent } from '@/lib/legal';
import { usePageMeta } from '@/lib/seo';

export default function Privacy() {
  const { lang } = useUi();
  const doc = privacyContent[lang];

  usePageMeta({
    title: `${doc.title} — DZ Marine`,
    description: doc.subtitle,
    canonical: '/privacy',
  });

  return <LegalPage doc={doc} />;
}
