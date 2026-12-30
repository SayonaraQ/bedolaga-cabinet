// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** The page the app opens: a code that lives for a minute turns into an ordinary session. */

const { enter, translation } = vi.hoisted(() => ({
  enter: vi.fn(),
  translation: {
    t: (key: string, options?: { account?: string }) =>
      options?.account ? `${key}:${options.account}` : key,
    i18n: { language: 'ru' },
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => translation }));
vi.mock('@/api/appLink', () => ({ appLinkApi: { enter } }));

import { useAuthStore } from '@/store/auth';
import type { User } from '@/types';
import AppLogin from './AppLogin';

const CODE = 'c'.repeat(43);
const setTokens = vi.fn();
const setUser = vi.fn();
const initialize = vi.fn();
const client = new QueryClient();

function Place() {
  const { pathname, hash } = useLocation();
  return <p data-testid="place">{pathname + hash}</p>;
}

function open(address: string, signedInAs: number | null = null) {
  useAuthStore.setState({
    isAuthenticated: signedInAs !== null,
    user: signedInAs === null ? null : ({ id: signedInAs, first_name: 'Old' } as unknown as User),
    setTokens,
    setUser,
    checkAdminStatus: vi.fn().mockResolvedValue(undefined),
    initialize,
  });
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[address]}>
          <Place />
          <Routes>
            <Route path="/app-login" element={<AppLogin />} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
}

const place = () => screen.getByTestId('place').textContent;

beforeEach(() => {
  localStorage.clear();
  // This browser has opened the account of the app before.
  localStorage.setItem('app_login_account', '2');
  client.setQueryData(['subscriptions-list', 1], 'of the old account');
  setTokens.mockReset();
  setUser.mockReset();
  initialize.mockReset().mockResolvedValue(undefined);
  enter.mockReset().mockResolvedValue({
    access_token: 'a',
    refresh_token: 'r',
    user: { id: 2, first_name: 'New' },
  });
});
afterEach(cleanup);

it('signs in with one request and leads on', async () => {
  open(`/app-login#${CODE}`);
  await waitFor(() => expect(place()).toBe('/'));
  expect(enter.mock.calls).toEqual([[CODE]]);
  expect(setTokens).toHaveBeenCalledWith('a', 'r');
  expect(setUser).toHaveBeenCalledWith({ id: 2, first_name: 'New' });
});

it('leads to the page the app has asked for', async () => {
  open(`/app-login?to=/support#${CODE}`);
  await waitFor(() => expect(place()).toBe('/support'));
});

it.each(['//evil.example', 'https://evil.example', '/\\evil.example', '/a?b=1', 'support'])(
  'does not follow %s',
  async (to) => {
    open(`/app-login?to=${encodeURIComponent(to)}#${CODE}`);
    await waitFor(() => expect(place()).toBe('/'));
  },
);

it('an old code is no trouble for a person who is signed in anyway', async () => {
  enter.mockRejectedValue(new Error('401'));
  open(`/app-login?to=/support#${CODE}`, 1);
  await waitFor(() => expect(place()).toBe('/support'));
  expect(setTokens).not.toHaveBeenCalled();
});

it('otherwise the person signs in the ordinary way', async () => {
  enter.mockRejectedValue(new Error('401'));
  open(`/app-login#${CODE}`);
  await waitFor(() => expect(place()).toBe('/login'));
});

it('without a code it asks for nothing', async () => {
  open('/app-login');
  await waitFor(() => expect(place()).toBe('/login'));
  expect(enter).not.toHaveBeenCalled();
});

it('does not take the place of another account without asking', async () => {
  open(`/app-login#${CODE}`, 1);
  await screen.findByText('appLink.another:New');
  expect(setTokens).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'appLink.stay' }));
  await waitFor(() => expect(place()).toBe('/'));
  expect(setTokens).not.toHaveBeenCalled();
  expect(client.getQueryData(['subscriptions-list', 1])).toBeDefined();
});

it('waits until the browser remembers who is signed in', async () => {
  initialize.mockImplementation(async () => {
    await new Promise((done) => setTimeout(done, 30));
    const user = { id: 1, first_name: 'Old' } as unknown as User;
    useAuthStore.setState({ isAuthenticated: true, user });
  });
  open(`/app-login#${CODE}`);
  await screen.findByText('appLink.another:New');
  expect(setTokens).not.toHaveBeenCalled();
});

it('asks as well if it could not find out who is signed in here', async () => {
  localStorage.setItem('refresh_token', 'of somebody');
  open(`/app-login#${CODE}`);
  await screen.findByText('appLink.another:New');
  expect(setTokens).not.toHaveBeenCalled();
});

it('forgets what it has loaded for the other account', async () => {
  open(`/app-login#${CODE}`, 1);
  fireEvent.click(await screen.findByRole('button', { name: 'appLink.switch' }));
  await waitFor(() => expect(place()).toBe('/'));
  expect(setTokens).toHaveBeenCalledWith('a', 'r');
  expect(client.getQueryData(['subscriptions-list', 1])).toBeUndefined();
});

it('leaves the session a person has opened themselves in their own account', async () => {
  // One opened by the phone ends with the link and cannot link anything.
  open(`/app-login?to=/support#${CODE}`, 2);
  await waitFor(() => expect(place()).toBe('/support'));
  expect(setTokens).not.toHaveBeenCalled();
  await act(async () => {});
});

it('shows whose account it is before a browser without a session opens it for the first time', async () => {
  // Anybody may send a link that leads into their own account.
  localStorage.clear();
  open(`/app-login?to=/support#${CODE}`);
  await screen.findByText('appLink.another:New');
  screen.getByText('appLink.firstHint');
  expect(setTokens).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'appLink.switch' }));
  await waitFor(() => expect(place()).toBe('/support'));
  expect(setTokens).toHaveBeenCalledWith('a', 'r');
  expect(localStorage.getItem('app_login_account')).toBe('2');
});

it('a refused account is not remembered', async () => {
  localStorage.setItem('app_login_account', '7');
  open(`/app-login#${CODE}`);
  fireEvent.click(await screen.findByRole('button', { name: 'appLink.notNow' }));
  await waitFor(() => expect(place()).toBe('/'));
  expect(setTokens).not.toHaveBeenCalled();
  expect(localStorage.getItem('app_login_account')).toBe('7');
});

it('an account the person has signed in to here is known', async () => {
  localStorage.clear();
  open(`/app-login#${CODE}`, 2);
  await waitFor(() => expect(place()).toBe('/'));
  expect(localStorage.getItem('app_login_account')).toBe('2');
});
