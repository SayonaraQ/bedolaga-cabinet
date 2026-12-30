// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/**
 * The card that takes a person back to the app they came from. The rest of the visitors must not
 * see it, nor pay for it with a request.
 */

const { getSubscriptions, giveCode, copy, translation } = vi.hoisted(() => ({
  getSubscriptions: vi.fn(),
  giveCode: vi.fn(),
  copy: vi.fn(),
  translation: {
    t: (key: string, options?: { count?: number; account?: string }) =>
      [key, options?.account ?? options?.count].filter((part) => part !== undefined).join(':'),
    i18n: { language: 'ru' },
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => translation }));
vi.mock('@/api/subscription', () => ({ subscriptionApi: { getSubscriptions } }));
vi.mock('@/api/appLink', () => ({ appLinkApi: { giveCode } }));
vi.mock('@/utils/clipboard', () => ({ copyToClipboard: copy }));

import { useAuthStore } from '@/store/auth';
import type { User } from '@/types';
import { appEntry, captureAppEntryFromUrl } from '@/utils/appEntry';
import { OpenInApp } from './OpenInApp';

const DAY = 24 * 60 * 60 * 1000;
const LINK = 'https://speed.example.com/AbC';
const HREF = 'nullcore://add?url=https%3A%2F%2Fspeed.example.com%2FAbC';

function subscription(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    status: 'active',
    tariff_name: 'Null Core',
    is_trial: true,
    end_date: new Date(Date.now() + 3 * DAY - 5000).toISOString(),
    subscription_url: LINK,
    ...over,
  };
}

function show(path = '/', subscriptions = [subscription()]) {
  getSubscriptions.mockResolvedValue({ subscriptions, multi_tariff_enabled: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <OpenInApp />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const REQUEST = 'r'.repeat(43);
const both = (href: string) =>
  `${href.replace('nullcore:', 'intent:')}&code=c0de#Intent;scheme=nullcore;package=com.nullcore.app;end`;

function comeFromApp(query = 'from=app') {
  window.history.replaceState(null, '', `/?${query}`);
  captureAppEntryFromUrl();
}

const openButton = () => screen.queryByRole('link', { name: 'appEntry.open' });
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

const signIn = (id: number | null) =>
  useAuthStore.setState({ user: id === null ? null : ({ id, first_name: 'Anna' } as User) });

beforeEach(() => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 16; K)');
  localStorage.clear();
  signIn(1);
  getSubscriptions.mockReset();
  giveCode.mockReset().mockResolvedValue({ code: 'c0de', expires_in: 300 });
  copy.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

it('is not there for a person who opened the site themselves, and asks for nothing', async () => {
  show();
  await settle();
  expect(openButton()).toBeNull();
  expect(getSubscriptions).not.toHaveBeenCalled();
});

it('gives the app the subscription and says how long it lasts', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(openButton()).not.toBeNull());
  expect(openButton()?.getAttribute('href')).toBe(HREF);
  expect(screen.getByRole('heading').textContent).toBe('appEntry.ready');
  expect(screen.getByText(/appEntry\.lasts:3/)).toBeTruthy();
});

it.each(['/subscriptions', '/subscriptions/12', '/connection'])('is on %s', async (path) => {
  comeFromApp();
  show(path);
  await waitFor(() => expect(openButton()).not.toBeNull());
});

it.each(['/balance', '/subscriptions/12/renew', '/subscription/purchase', '/admin', '/support'])(
  'does not get in the way on %s',
  async (path) => {
    comeFromApp();
    show(path);
    await settle();
    expect(openButton()).toBeNull();
  },
);

it.each([
  ['expired', subscription({ status: 'expired' })],
  ['turned off', subscription({ status: 'disabled' })],
  ['without an address', subscription({ subscription_url: null })],
])('offers nothing when the subscription is %s', async (_, item) => {
  comeFromApp();
  show('/', [item]);
  await waitFor(() => expect(getSubscriptions).toHaveBeenCalled());
  await settle();
  expect(openButton()).toBeNull();
});

it('does not count the days of a plan that renews itself every day', async () => {
  comeFromApp();
  show('/', [subscription({ is_daily: true })]);
  await waitFor(() => expect(openButton()).not.toBeNull());
  expect(screen.queryByText(/appEntry\.lasts/)).toBeNull();
});

it('lets a person with several subscriptions choose', async () => {
  comeFromApp();
  show('/', [
    subscription(),
    subscription({ id: 2, tariff_name: 'Family', subscription_url: `${LINK}2` }),
    subscription({ id: 3, tariff_name: 'Old', status: 'expired' }),
  ]);
  const links = await screen.findAllByRole('link');
  expect(links.map((it) => [it.textContent, it.getAttribute('href')])).toEqual([
    ['Null Core', HREF],
    ['Family', `${HREF}2`],
  ]);
  expect(screen.getByRole('heading').textContent).toBe('appEntry.choose');
});

it('copies the address when the app has not opened', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(openButton()).not.toBeNull());
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'appEntry.copy' }));
  });
  expect(copy).toHaveBeenCalledWith(LINK);
  expect(screen.getByRole('button', { name: 'appEntry.copied' })).toBeTruthy();
});

it('says so when the address could not be copied', async () => {
  comeFromApp();
  copy.mockRejectedValue(new Error('no clipboard'));
  show();
  await waitFor(() => expect(openButton()).not.toBeNull());
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'appEntry.copy' }));
  });
  expect(screen.getByRole('alert').textContent).toBe('appEntry.copyFailed');
});

function hide(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

it('is over for the next visit once the app has taken the screen, not before', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(openButton()).not.toBeNull());
  act(() => hide(true));
  act(() => hide(false));
  expect(appEntry()).toBe('member');

  const link = openButton() as HTMLElement;
  link.addEventListener('click', (event) => event.preventDefault());
  fireEvent.click(link);
  expect(appEntry()).toBe('member');
  act(() => hide(true));
  expect(appEntry()).toBeNull();
  act(() => hide(false));
  expect(openButton()).not.toBeNull();
});

it('never offers the subscription of the account that was open here before', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(openButton()?.getAttribute('href')).toBe(HREF));

  // The wrong account: they sign out and sign in with another one, the page is not reloaded.
  getSubscriptions.mockReturnValue(new Promise(() => {}));
  act(() => signIn(null));
  expect(openButton()).toBeNull();
  act(() => signIn(2));
  await settle();
  expect(openButton()).toBeNull();
  expect(getSubscriptions).toHaveBeenCalledTimes(2);
});

it.each(['app', 'app-new'])(
  'from=%s: one tap brings the subscription and the link',
  async (from) => {
    comeFromApp(`from=${from}&link=${REQUEST}`);
    show();
    await waitFor(() => expect(openButton()).not.toBeNull());
    expect(giveCode).toHaveBeenCalledWith(REQUEST, 1);
    expect(openButton()?.getAttribute('href')).toBe(both(HREF));
    // The tap is the consent, so the page says what it brings, and asks nothing more.
    expect(screen.getByText('appEntry.links')).toBeTruthy();
    expect(screen.getByText('appLink.account:Anna')).toBeTruthy();
    expect(screen.queryByText('appLink.title')).toBeNull();
  },
);

it('an older app that asks for no link gets the subscription only', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(openButton()).not.toBeNull());
  expect(giveCode).not.toHaveBeenCalled();
  expect(screen.queryByText('appEntry.links')).toBeNull();
});

it.each([403, 404, 429, 500])(
  'the subscription is there even if the server says %i to the link',
  async (status) => {
    giveCode.mockRejectedValue({ response: { status } });
    comeFromApp(`from=app&link=${REQUEST}`);
    show();
    await waitFor(() => expect(openButton()).not.toBeNull());
    expect(openButton()?.getAttribute('href')).toBe(HREF);
    expect(screen.queryByText('appEntry.links')).toBeNull();
  },
);

it('waits for the code: an early tap would leave the app without the link', async () => {
  let give: (value: unknown) => void = () => {};
  giveCode.mockReturnValue(new Promise((done) => (give = done)));
  comeFromApp(`from=app&link=${REQUEST}`);
  show();
  await waitFor(() => expect(giveCode).toHaveBeenCalled());
  await settle();
  expect(openButton()).toBeNull();
  await act(async () => give({ code: 'c0de', expires_in: 300 }));
  await waitFor(() => expect(openButton()).not.toBeNull());
});

it('asks for no code while there is nothing to add', async () => {
  comeFromApp(`from=app-new&link=${REQUEST}`);
  show('/', []);
  await waitFor(() => expect(getSubscriptions).toHaveBeenCalled());
  await settle();
  expect(giveCode).not.toHaveBeenCalled();
});

it('whichever of several subscriptions is taken, the link goes with it', async () => {
  comeFromApp(`from=app&link=${REQUEST}`);
  show('/', [
    subscription(),
    subscription({ id: 2, tariff_name: 'Family', subscription_url: `${LINK}2` }),
  ]);
  const links = await screen.findAllByRole('link');
  expect(links.map((it) => it.getAttribute('href'))).toEqual([both(HREF), both(`${HREF}2`)]);
});

it('never gives the code of the account that was open here before', async () => {
  comeFromApp(`from=app&link=${REQUEST}`);
  show();
  await waitFor(() => expect(openButton()).not.toBeNull());
  giveCode.mockReturnValue(new Promise(() => {}));
  act(() => signIn(2));
  await waitFor(() => expect(giveCode).toHaveBeenCalledTimes(2));
  expect(openButton()).toBeNull();
});
