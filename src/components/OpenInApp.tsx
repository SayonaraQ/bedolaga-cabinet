import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { subscriptionApi } from '@/api/subscription';
import { CheckIcon } from '@/components/icons';
import { useAppCode } from '@/hooks/useAppCode';
import { useAuthStore } from '@/store/auth';
import {
  appEntry,
  appLinkRequest,
  appWantsOnlyLink,
  clearAppEntry,
  openInAppLink,
} from '@/utils/appEntry';
import { accountName } from '@/utils/accountName';
import { copyToClipboard } from '@/utils/clipboard';
import { LinkApp } from './LinkApp';

/** Where a person finds themselves after signing in, after the trial and after a payment. */
const PAGES = /^\/(?:subscriptions(?:\/\d+)?|connection)?\/?$/;
const USABLE = ['active', 'trial', 'limited'];
const DAY_MS = 24 * 60 * 60 * 1000;

/** What a person who came from the app has come for. Nobody else sees anything here. */
export function OpenInApp() {
  const { pathname } = useLocation();
  const [request] = useState(appLinkRequest);
  const [onlyLink] = useState(appWantsOnlyLink);
  const [answered, setAnswered] = useState(false);
  const done = useCallback(() => setAnswered(true), []);
  if (!request || !onlyLink) return <TakeSubscription request={request} />;
  return answered || !PAGES.test(pathname) ? null : <LinkApp request={request} onDone={done} />;
}

/**
 * The way back to the app. If it asks for a link to the account, one tap brings both.
 *
 * The button is a plain link on purpose: Chrome on Android opens another app only from a tap on
 * a link, a hidden frame (see openAppScheme) does nothing there.
 */
function TakeSubscription({ request }: { request: string | null }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  // Read once: the card stays on the page for the person who came back because nothing opened.
  const [fromApp] = useState(() => appEntry() !== null);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const opening = useRef(false);

  // The cache outlives a sign-out, so the list belongs to an account: the button must not hand
  // over the subscription of the one that was open here before.
  const user = useAuthStore((state) => state.user);
  const userId = user?.id;
  const { data } = useQuery({
    queryKey: ['subscriptions-list', userId],
    queryFn: () => subscriptionApi.getSubscriptions(),
    staleTime: 60_000,
    enabled: fromApp && userId !== undefined,
  });

  useEffect(() => {
    if (!fromApp) return;
    const onVisibility = () => {
      if (opening.current && document.visibilityState === 'hidden') clearAppEntry();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [fromApp]);

  const isHere = fromApp && PAGES.test(pathname);
  const ready = (data?.subscriptions ?? []).flatMap((item) =>
    USABLE.includes(item.status) && item.subscription_url
      ? [{ ...item, url: item.subscription_url }]
      : [],
  );
  // Without a code (the link is off, no way to restore the account) the subscription goes alone.
  const code = useAppCode(request, isHere && ready.length > 0);
  if (!isHere || ready.length === 0 || code.isLoading) return null;

  const [first] = ready;
  const single = ready.length === 1;
  const days =
    single && first.end_date && !first.is_daily
      ? Math.ceil((new Date(first.end_date).getTime() - Date.now()) / DAY_MS)
      : 0;
  const copy = () =>
    copyToClipboard(first.url).then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    );

  return (
    <section className="card mb-6 text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success-500 text-white">
        <CheckIcon className="h-7 w-7" />
      </span>
      <h2 className="text-[22px] font-bold tracking-tight text-dark-50">
        {t(single ? 'appEntry.ready' : 'appEntry.choose')}
      </h2>
      {single && (
        <p className="mt-1.5 text-sm text-dark-400">
          {days > 0 && <>{t('appEntry.lasts', { count: days })} </>}
          {t('appEntry.oneStep')}
        </p>
      )}
      <div className="mt-5 space-y-2.5">
        {ready.map((item) => (
          <a
            key={item.id}
            href={openInAppLink(item.url, code.data?.code)}
            onClick={() => {
              opening.current = true;
            }}
            className="btn-primary w-full py-3.5 text-base font-semibold"
          >
            {single ? t('appEntry.open') : item.tariff_name || t('appEntry.open')}
          </a>
        ))}
      </div>
      {user && code.data && (
        <div className="mt-3 text-sm text-dark-400">
          <p>{t('appEntry.links')}</p>
          <p className="mt-1 break-words font-medium text-dark-200">
            {t('appLink.account', { account: accountName(user) })}
          </p>
        </div>
      )}
      {single && (
        <button
          type="button"
          onClick={copy}
          className="mt-3 w-full py-2 text-sm font-medium text-dark-300 transition-colors hover:text-dark-100"
        >
          {t(copied === 'yes' ? 'appEntry.copied' : 'appEntry.copy')}
        </button>
      )}
      {copied === 'failed' && (
        <p role="alert" className="mt-1 text-sm text-error-400">
          {t('appEntry.copyFailed')}
        </p>
      )}
    </section>
  );
}
