import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useAppCode } from '@/hooks/useAppCode';
import { useAuthStore } from '@/store/auth';
import { accountName } from '@/utils/accountName';
import { appAccountLink, clearAppEntry } from '@/utils/appEntry';

/**
 * Asks a person whose app has the subscription already whether to link it to this account.
 */
export function LinkApp({ request, onDone }: { request: string; onDone: () => void }) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const opening = useRef(false);
  const { data, error } = useAppCode(request);

  useEffect(() => {
    const onVisibility = () => {
      if (opening.current && document.visibilityState === 'hidden') {
        clearAppEntry();
        onDone();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [onDone]);

  const noContact = (error as { response?: { status?: number } } | null)?.response?.status === 403;
  if (!user || (!data && !noContact)) return null;

  return (
    <section className="card mb-6 text-center">
      <h2 className="text-[22px] font-bold tracking-tight text-dark-50">{t('appLink.title')}</h2>
      <p className="mt-1.5 text-sm text-dark-400">
        {t(noContact ? 'appLink.noContact' : 'appLink.what')}
      </p>
      {!noContact && (
        <p className="mt-3 break-words text-sm font-medium text-dark-200">
          {t('appLink.account', { account: accountName(user) })}
        </p>
      )}
      {noContact ? (
        <Link
          to="/profile/accounts"
          className="btn-primary mt-5 w-full py-3.5 text-base font-semibold"
        >
          {t('appLink.addContact')}
        </Link>
      ) : (
        <a
          href={appAccountLink(data?.code ?? '')}
          onClick={() => {
            opening.current = true;
          }}
          className="btn-primary mt-5 w-full py-3.5 text-base font-semibold"
        >
          {t('appLink.link')}
        </a>
      )}
      <button
        type="button"
        onClick={() => {
          clearAppEntry();
          onDone();
        }}
        className="mt-3 w-full py-2 text-sm font-medium text-dark-300 transition-colors hover:text-dark-100"
      >
        {t('appLink.notNow')}
      </button>
    </section>
  );
}
