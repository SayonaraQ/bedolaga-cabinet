import { safeLocal } from './safeStorage';

/**
 * A person who came from the Null Core app wants one thing here: a subscription, and the way back.
 * The app opens the cabinet with `?from=app` (they have a subscription) or `?from=app-new` (they
 * have no account yet). The mark is kept for a day in localStorage, because signing in may leave
 * the page and come back in another tab: a provider's page, the bot, a letter with a confirmation.
 *
 * `&link=` asks for a link of the app to the account, too. It is the SHA-256 of a secret of the
 * app: the code we give in return is worth something only to the app that asked. `?from=app-link`
 * is a person whose app has the subscription already and needs nothing but the link.
 */
export type AppEntry = 'member' | 'newcomer';

const KEY = 'app_entry';
const TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST = /^[\w-]{43}$/;
const KINDS: Record<string, AppEntry> = {
  app: 'member',
  'app-link': 'member',
  'app-new': 'newcomer',
};

export function captureAppEntryFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const from = url.searchParams.get('from') ?? '';
  const kind = KINDS[from];
  if (!kind) return;
  const link = url.searchParams.get('link') ?? '';
  safeLocal.setItem(
    KEY,
    JSON.stringify({
      kind,
      until: Date.now() + TTL_MS,
      link: REQUEST.test(link) ? link : null,
      onlyLink: from === 'app-link',
    }),
  );
  url.searchParams.delete('from');
  url.searchParams.delete('link');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

type Mark = Partial<Record<'kind' | 'link' | 'onlyLink' | 'until', unknown>>;

function mark(): Mark | null {
  try {
    const saved = JSON.parse(safeLocal.getItem(KEY) ?? 'null') as Mark | null;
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
  return typeof link === 'string' && REQUEST.test(link) && isAndroid() ? link : null;
}

export function appWantsOnlyLink(): boolean {
  return mark()?.onlyLink === true;
}

export function clearAppEntry(): void {
  safeLocal.removeItem(KEY);
}

/**
 * Any app may claim `nullcore://`, but on Android a link can name the one it is for: whoever asks
 * for a link in our name does not get the code. Nowhere else can it, so there we give no codes.
 */
function isAndroid(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  // Chrome on a tablet passes itself off as a computer.
  return /android/i.test(userAgent) || (/linux/i.test(userAgent) && maxTouchPoints > 1);
}

const toOurApp = (what: string) =>
  `intent://${what}#Intent;scheme=nullcore;package=com.nullcore.app;end`;

/**
 * What the app understands: it takes the whole address of a subscription from one parameter, and
 * a code to link itself with from another.
 */
export function openInAppLink(subscriptionUrl: string, code?: string | null): string {
  const add = `add?url=${encodeURIComponent(subscriptionUrl)}`;
  return code ? toOurApp(`${add}&code=${code}`) : `nullcore://${add}`;
}

export function appAccountLink(code: string): string {
  return toOurApp(`account?code=${code}`);
}

/**
 * Our app offers to link itself to an account only if the subscription comes from here: the page
 * behind a shared address has the same buttons, but whoever opens it may be a guest.
 */
export function fromCabinet(link: string): string {
  return /^nullcore:\/\/add\?/i.test(link) ? `${link}&from=cabinet` : link;
}
