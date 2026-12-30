// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Linking the app to the account: only for a person who asked for it in the app and is signed in. */

const { giveCode, getSubscriptions, translation } = vi.hoisted(() => ({
  giveCode: vi.fn(),
  getSubscriptions: vi.fn(),
  translation: {
    t: (key: string, options?: { account?: string }) =>
      options?.account ? `${key}:${options.account}` : key,
    i18n: { language: 'ru' },
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => translation }));
vi.mock('@/api/appLink', () => ({ appLinkApi: { giveCode } }));
vi.mock('@/api/subscription', () => ({ subscriptionApi: { getSubscriptions } }));

import { useAuthStore } from '@/store/auth';
import type { User } from '@/types';
import { appEntry, captureAppEntryFromUrl } from '@/utils/appEntry';
import { OpenInApp } from './OpenInApp';

const REQUEST = 'r'.repeat(43);

function show(path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <OpenInApp />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function comeFromApp(link = `&link=${REQUEST}`) {
  window.history.replaceState(null, '', `/?from=app-link${link}`);
  captureAppEntryFromUrl();
}

const refuse = (status: number) => giveCode.mockRejectedValue({ response: { status } });
const linkButton = () => screen.queryByRole('link', { name: 'appLink.link' });
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

beforeEach(() => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 16; K)');
  localStorage.clear();
  useAuthStore.setState({
    user: { id: 1, first_name: 'Anna', username: 'anna', email: null } as unknown as User,
  });
  giveCode.mockReset().mockResolvedValue({ code: 'c0de', expires_in: 300 });
  getSubscriptions.mockReset().mockResolvedValue({
    subscriptions: [{ id: 1, status: 'active', subscription_url: 'https://speed.example.com/AbC' }],
  });
});
afterEach(cleanup);

it('asks before linking and says which account it is', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(linkButton()).not.toBeNull());
  // For the account whose name is on the page.
  expect(giveCode).toHaveBeenCalledWith(REQUEST, 1);
  expect(linkButton()?.getAttribute('href')).toBe(
    'intent://account?code=c0de#Intent;scheme=nullcore;package=com.nullcore.app;end',
  );
  expect(screen.getByText('appLink.account:@anna')).toBeTruthy();
  // One question at a time: the card with the subscription is not there.
  expect(getSubscriptions).not.toHaveBeenCalled();
});

it('without a request from the app there is no question', async () => {
  comeFromApp('');
  show();
  await settle();
  expect(giveCode).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'appEntry.open' })).toBeTruthy();
});

it('"not now" takes the card away for good', async () => {
  comeFromApp();
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'appLink.notNow' }));
  expect(linkButton()).toBeNull();
  expect(appEntry()).toBeNull();
});

it('forgets the request once the app has opened', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(linkButton()).not.toBeNull());
  fireEvent.click(linkButton() as HTMLElement);
  expect(appEntry()).toBe('member');
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  expect(appEntry()).toBeNull();
});

it('an account that is neither in Telegram nor has a confirmed e-mail is sent to add one', async () => {
  refuse(403);
  comeFromApp();
  show();
  const link = await screen.findByRole('link', { name: 'appLink.addContact' });
  expect(link.getAttribute('href')).toBe('/profile/accounts');
  expect(linkButton()).toBeNull();
});

it.each([404, 429, 500])('shows nothing if the server says %i', async (status) => {
  refuse(status);
  comeFromApp();
  show();
  await waitFor(() => expect(giveCode).toHaveBeenCalled());
  await settle();
  expect(linkButton()).toBeNull();
  expect(screen.queryByText('appLink.title')).toBeNull();
});

it('does not disturb a payment', async () => {
  comeFromApp();
  show('/balance/top-up');
  await settle();
  expect(giveCode).not.toHaveBeenCalled();
});

it('comes back to a page with a fresh code: the old one may have run out meanwhile', async () => {
  comeFromApp();
  show();
  await waitFor(() => expect(linkButton()).not.toBeNull());
  giveCode.mockResolvedValue({ code: 'fresh', expires_in: 300 });
  act(() => void window.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() =>
    expect(linkButton()?.getAttribute('href')).toBe(
      'intent://account?code=fresh#Intent;scheme=nullcore;package=com.nullcore.app;end',
    ),
  );
});

it('a code that has run out is not on the page while a new one is on its way', async () => {
  giveCode.mockResolvedValueOnce({ code: 'c0de', expires_in: 10.3 });
  giveCode.mockReturnValue(new Promise(() => {}));
  comeFromApp();
  show();
  await waitFor(() => expect(linkButton()).not.toBeNull());
  await waitFor(() => expect(linkButton()).toBeNull());
});

it('a person who came in from a linked phone, or whose tab is out of date, signs in again', async () => {
  const logout = vi.fn();
  useAuthStore.setState({ logout });
  refuse(409);
  comeFromApp();
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'appLink.signIn' }));
  expect(logout).toHaveBeenCalledTimes(1);
  // The question comes back after they have signed in.
  expect(appEntry()).toBe('member');
  expect(linkButton()).toBeNull();
});
