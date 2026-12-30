import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { appLinkApi } from '@/api/appLink';
import { useAuthStore } from '@/store/auth';

const RENEW_MS = 4 * 60 * 1000;
/** For the way to the app and from there to the server. */
const SPARE_MS = 10 * 1000;

/**
 * The code that links the app to this account. It is on the page before the tap, because a browser
 * opens an app only from a tap on a link. It is the tap that gives the code to the app.
 */
export function useAppCode(request: string | null, isNeeded = true) {
  const userId = useAuthStore((state) => state.user?.id);
  const [ended, setEnded] = useState<string | null>(null);
  const { data, error, isLoading } = useQuery({
    queryKey: ['app-link-code', userId, request],
    queryFn: async () => {
      const { code, expires_in } = await appLinkApi.giveCode(request ?? '', userId ?? 0);
      return { code, until: Date.now() + expires_in * 1000 - SPARE_MS };
    },
    enabled: isNeeded && request !== null && userId !== undefined,
    gcTime: 0,
    refetchInterval: RENEW_MS,
    // Nothing is renewed while the page is hidden.
    refetchOnWindowFocus: 'always',
    retry: false,
  });

  // The last code stays in the cache while the next one is on its way, and if it never comes.
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => setEnded(data.code), data.until - Date.now());
    return () => clearTimeout(timer);
  }, [data]);

  const isAlive = data && data.code !== ended && Date.now() < data.until;
  return { code: isAlive ? data.code : null, error, isLoading };
}
