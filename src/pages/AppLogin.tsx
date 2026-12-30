import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

import { appLinkApi } from '@/api/appLink';
import { useAuthStore } from '@/store/auth';
import type { AuthResponse } from '@/types';
import { accountName } from '@/utils/accountName';
import { tokenStorage } from '@/utils/token';

/** Only pages of the cabinet itself. */
const PAGE = /^\/(?:[\w-]+(?:\/[\w-]+)*)?$/;

/**
 * The app opens `/app-login?to=/support#<code>`. The code comes after `#`, so it is in no log and
 * in no referrer, works once and lives for a minute.
 */
export default function AppLogin() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const [other, setOther] = useState<AuthResponse | null>(null);
  const started = useRef(false);
  const to = params.get('to') ?? '/';
  const page = PAGE.test(to) ? to : '/';

  const signIn = useCallback(
    async ({ access_token, refresh_token, user }: AuthResponse) => {
      const { setTokens, setUser, checkAdminStatus } = useAuthStore.getState();
      queryClient.clear();
      setTokens(access_token, refresh_token);
      setUser(user);
      await checkAdminStatus();
      navigate(page, { replace: true });
    },
    [navigate, page, queryClient],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const come = async () => {
      // The browser may still be finding out who is signed in here.
      await useAuthStore.getState().initialize();
      const code = hash.slice(1);
      const entered = code ? await appLinkApi.enter(code).catch(() => null) : null;
      const { isAuthenticated, user } = useAuthStore.getState();
      // With a session kept, the server just could not say whose it is.
      const isTaken = isAuthenticated || tokenStorage.getRefreshToken() !== null;
      if (!entered || (isAuthenticated && user?.id === entered.user.id)) {
        // An old code changes nothing for a person who is signed in anyway, nor does a good one:
        // the session it opens ends with the link and cannot link another phone.
        navigate(isAuthenticated ? page : '/login', { replace: true });
      } else if (isTaken && user?.id !== entered.user.id) {
        // Somebody else's link must not quietly put another account in the place of one's own.
        setOther(entered);
      } else {
        await signIn(entered);
      }
    };
    void come();
  }, [hash, navigate, page, signIn]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-dark-950 px-4">
      {other ? (
        <section className="card w-full max-w-sm text-center">
          <h1 className="break-words text-lg font-semibold text-dark-50">
            {t('appLink.another', { account: accountName(other.user) })}
          </h1>
          <p className="mt-1.5 text-sm text-dark-400">{t('appLink.anotherHint')}</p>
          <button
            type="button"
            onClick={() => signIn(other)}
            className="btn-primary mt-5 w-full py-3"
          >
            {t('appLink.switch')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/', { replace: true })}
            className="mt-3 w-full py-2 text-sm font-medium text-dark-300 transition-colors hover:text-dark-100"
          >
            {t('appLink.stay')}
          </button>
        </section>
      ) : (
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-dark-600 border-t-accent-500" />
      )}
    </div>
  );
}
