import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { appLinkApi } from '@/api/appLink';
import { useAuthStore } from '@/store/auth';
import { accountName } from '@/utils/accountName';
import { appAccountLink, clearAppEntry } from '@/utils/appEntry';

/** A code lives for five minutes. */
const RENEW_MS = 4 * 60 * 1000;

/**
 * Asks a person who has come from the app whether to link it to this account. The code is on the
 * page before the answer, because a browser opens an app only from a tap on a link. It is the tap
 * that gives the code to the app.
 */
export function LinkApp({ request, onDone }: { request: string; onDone: () => void }) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const opening = useRef(false);
  const { data, error } = useQuery({
    queryKey: ['app-link-code', user?.id, request],
    queryFn: () => appLinkApi.giveCode(request),
    enabled: user !== null,
    gcTime: 0,
    refetchInterval: RENEW_MS,
    retry: false,
  });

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
