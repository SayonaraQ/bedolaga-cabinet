import { uiLocale } from '@/utils/uiLocale';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { infoApi } from '../api/info';
import { infoPagesApi } from '../api/infoPages';
import { formatContent } from '../utils/legalContent';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

export type PublicLegalDoc = 'offer' | 'privacy' | 'recurrent' | 'consent';

// Согласие на обработку ПДн по 152-ФЗ — отдельный документ (с 01.09.2025 его нельзя
// совмещать с офертой или политикой). Своего типа документа в боте нет, поэтому он
// живёт инфо-страницей с этим slug и редактируется в админке «Инфо-страницы».
export const CONSENT_PAGE_SLUG = 'consent-to-data';

export async function fetchConsentDocument(
  language?: string,
): Promise<{ content: string; updated_at: string | null }> {
  const page = await infoPagesApi.getPageBySlug(CONSENT_PAGE_SLUG);
  const content =
    (language && page.content[language]) || page.content.ru || Object.values(page.content)[0] || '';
  return { content, updated_at: page.updated_at };
}

interface PublicLegalProps {
  doc: PublicLegalDoc;
}

const DOC_CONFIG: Record<
  PublicLegalDoc,
  {
    queryKey: string;
    titleKey: string;
    titleFallback: string;
    fetch: (language?: string) => Promise<{ content: string; updated_at: string | null }>;
  }
> = {
  offer: {
    queryKey: 'public-offer',
    titleKey: 'footer.offer',
    titleFallback: 'Публичная оферта',
    fetch: infoApi.getPublicOffer,
  },
  privacy: {
    queryKey: 'privacy-policy',
    titleKey: 'footer.privacy',
    titleFallback: 'Политика конфиденциальности',
    fetch: infoApi.getPrivacyPolicy,
  },
  recurrent: {
    queryKey: 'recurrent-payments',
    titleKey: 'footer.recurrent',
    titleFallback: 'Рекуррентные платежи',
    fetch: infoApi.getRecurrentPayments,
  },
  consent: {
    queryKey: 'consent-to-data',
    titleKey: 'footer.consent',
    titleFallback: 'Согласие на обработку персональных данных',
    fetch: fetchConsentDocument,
  },
};

// Public, unauthenticated viewer for the legal documents linked from the login
// footer. Reads the same public /cabinet/info endpoints the authenticated Info page
// uses, so the pages are reachable before login instead of bouncing to /login.
export default function PublicLegal({ doc }: PublicLegalProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language ?? '').split('-')[0];
  const config = DOC_CONFIG[doc];

  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-legal', config.queryKey, locale],
    queryFn: () => config.fetch(locale),
    staleTime: 5 * 60 * 1000,
  });

  const title = t(config.titleKey, config.titleFallback);

  return (
    <div className="min-h-viewport bg-dark-950 px-4 py-8 sm:py-12">
      <div className="fixed right-4 top-4 z-50">
        <LanguageSwitcher />
      </div>

      <div className="mx-auto w-full max-w-3xl">
        <h1 className="mb-6 text-2xl font-semibold text-dark-100">{title}</h1>

        {isLoading ? (
          <SkeletonGroup className="space-y-3">
            <Skeleton variant="card" count={3} className="h-16" />
          </SkeletonGroup>
        ) : isError || !data?.content ? (
          <div className="bento-card text-dark-400">
            {t('info.documentUnavailable', 'Документ пока недоступен.')}
          </div>
        ) : (
          <div className="bento-card prose prose-invert max-w-none">
            <div dangerouslySetInnerHTML={{ __html: formatContent(data.content) }} />
            {data.updated_at && (
              <p className="mt-4 text-xs text-dark-500">
                {t('info.updatedAt', 'Обновлено')}:{' '}
                {new Date(data.updated_at).toLocaleDateString(uiLocale())}
              </p>
            )}
          </div>
        )}

        <div className="mt-6">
          <Link to="/login" className="btn-secondary">
            {t('auth.backToLogin', 'Вернуться ко входу')}
          </Link>
        </div>
      </div>
    </div>
  );
}
