import { safeLocal } from './safeStorage';

/**
 * A person who came from the Null Core app wants one thing here: a subscription, and the way back.
 * The app opens the cabinet with `?from=app` (they have a subscription) or `?from=app-new` (they
 * have no account yet). The mark is kept for a day in localStorage, because signing in may leave
 * the page and come back in another tab: a provider's page, the bot, a letter with a confirmation.
 *
 * `&link=` comes along when the person wants the app linked to their account. It is the SHA-256 of
 * a secret of the app: the code we give in return is worth something only to the app that asked.
 */
export type AppEntry = 'member' | 'newcomer';

const KEY = 'app_entry';
const TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST = /^[\w-]{43}$/;
const KINDS: Record<string, AppEntry> = { app: 'member', 'app-new': 'newcomer' };

export function captureAppEntryFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const kind = KINDS[url.searchParams.get('from') ?? ''];
  if (!kind) return;
  const link = url.searchParams.get('link') ?? '';
  safeLocal.setItem(
    KEY,
    JSON.stringify({ kind, until: Date.now() + TTL_MS, link: REQUEST.test(link) ? link : null }),
  );
  url.searchParams.delete('from');
  url.searchParams.delete('link');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function mark(): { kind?: unknown; link?: unknown } | null {
  try {
    const saved = JSON.parse(safeLocal.getItem(KEY) ?? 'null') as {
      kind?: unknown;
      link?: unknown;
      until?: unknown;
    } | null;
    return typeof saved?.until === 'number' && saved.until > Date.now() ? saved : null;
  } catch {
    return null;
  }
}

export function appEntry(): AppEntry | null {
  const kind = mark()?.kind;
  return Object.values(KINDS).find((known) => known === kind) ?? null;
}

export function appLinkRequest(): string | null {
  const link = mark()?.link;
  return typeof link === 'string' && REQUEST.test(link) ? link : null;
}

export function clearAppEntry(): void {
  safeLocal.removeItem(KEY);
}

/** What the app understands: it takes the whole address of a subscription from one parameter. */
export function openInAppLink(subscriptionUrl: string): string {
  return `nullcore://add?url=${encodeURIComponent(subscriptionUrl)}`;
}

/**
 * Takes the code to the app. Any app may claim `nullcore://`, but on Android a link can name the
 * one it is for: whoever asks for a link in our name does not get the code.
 */
export function appAccountLink(code: string, userAgent = navigator.userAgent): string {
  return /android/i.test(userAgent)
    ? `intent://account?code=${code}#Intent;scheme=nullcore;package=com.nullcore.app;end`
    : `nullcore://account?code=${code}`;
}
