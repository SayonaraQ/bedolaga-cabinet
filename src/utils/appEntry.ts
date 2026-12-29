import { safeLocal } from './safeStorage';

/**
 * A person who came from the Null Core app wants one thing here: a subscription, and the way back.
 * The app opens the cabinet with `?from=app` (they have a subscription) or `?from=app-new` (they
 * have no account yet). The mark is kept for a day in localStorage, because signing in may leave
 * the page and come back in another tab: a provider's page, the bot, a letter with a confirmation.
 */
export type AppEntry = 'member' | 'newcomer';

const KEY = 'app_entry';
const TTL_MS = 24 * 60 * 60 * 1000;
const KINDS: Record<string, AppEntry> = { app: 'member', 'app-new': 'newcomer' };

export function captureAppEntryFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const kind = KINDS[url.searchParams.get('from') ?? ''];
  if (!kind) return;
  safeLocal.setItem(KEY, JSON.stringify({ kind, until: Date.now() + TTL_MS }));
  url.searchParams.delete('from');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

export function appEntry(): AppEntry | null {
  try {
    const saved = JSON.parse(safeLocal.getItem(KEY) ?? 'null') as {
      kind?: unknown;
      until?: unknown;
    } | null;
    if (typeof saved?.until !== 'number' || saved.until <= Date.now()) return null;
    return Object.values(KINDS).find((kind) => kind === saved.kind) ?? null;
  } catch {
    return null;
  }
}

export function clearAppEntry(): void {
  safeLocal.removeItem(KEY);
}

/** What the app understands: it takes the whole address of a subscription from one parameter. */
export function openInAppLink(subscriptionUrl: string): string {
  return `nullcore://add?url=${encodeURIComponent(subscriptionUrl)}`;
}
