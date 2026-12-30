import { useQuery } from '@tanstack/react-query';

import { appLinkApi } from '@/api/appLink';
import { useAuthStore } from '@/store/auth';

/** A code lives for five minutes. */
const RENEW_MS = 4 * 60 * 1000;

/**
 * The code that links the app to this account. It is on the page before the tap, because a browser
 * opens an app only from a tap on a link. It is the tap that gives the code to the app.
 */
export function useAppCode(request: string | null, isNeeded = true) {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ['app-link-code', userId, request],
    queryFn: () => appLinkApi.giveCode(request ?? ''),
    enabled: isNeeded && request !== null && userId !== undefined,
    gcTime: 0,
    refetchInterval: RENEW_MS,
    // Nothing is renewed while the page is hidden.
    refetchOnWindowFocus: 'always',
    retry: false,
  });
}
