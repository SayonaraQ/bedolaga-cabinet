// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  isAuthenticated: false,
  isLoading: false,
  t: (key: string) => key,
}));
vi.mock('../store/auth', () => ({
  useAuthStore: (selector: (state: typeof auth) => unknown) => selector(auth),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: auth.t, i18n: { language: 'ru' } }),
}));
vi.mock('../hooks/useTelegramSDK', () => ({
  isInTelegramWebApp: () => false,
  getTelegramInitData: () => '',
  useTelegramSDK: () => ({
    safeAreaInset: { top: 0, bottom: 0 },
    contentSafeAreaInset: { top: 0, bottom: 0 },
  }),
}));
vi.mock('../components/LanguageSwitcher', () => ({ default: () => null }));
vi.mock('../components/TelegramLoginButton', () => ({ default: () => null }));
vi.mock('../components/LegalFooter', () => ({ default: () => null }));
vi.mock('../api/branding', () => ({
  getCachedBranding: () => null,
  setCachedBranding: vi.fn(),
  preloadLogo: async () => undefined,
  isLogoPreloaded: () => false,
  brandingApi: {
    getLogoUrl: () => null,
    getBranding: async () => ({ name: 'T', has_custom_logo: false, logo_letter: 'T' }),
    getEmailAuthEnabled: async () => ({ enabled: true }),
    getFooterEnabled: async () => false,
  },
}));
vi.mock('../api/auth', () => ({ authApi: { getOAuthProviders: async () => ({ providers: [] }) } }));
vi.mock('../api/info', () => ({
  infoApi: { getLegalConsentConfig: async () => ({ documents: [] }) },
}));

import { captureAppEntryFromUrl } from '../utils/appEntry';
import Login from './Login';

async function show(address: string) {
  window.history.replaceState(null, '', address);
  captureAppEntryFromUrl();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('button', { name: 'auth.loginWithEmail' });
}

const hint = () => screen.queryByText('appEntry.loginHint');
const emailForm = () => document.querySelector('.grid-rows-\\[1fr\\]');
const nameField = () => screen.queryByLabelText('auth.firstName');

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('is the same as before for everybody else', async () => {
  await show('/login');
  expect(hint()).toBeNull();
  expect(emailForm()).not.toBeNull();
  expect(nameField()).toBeNull();
});

it('tells a person from the app that they will be taken back, with the e-mail folded', async () => {
  await show('/login?from=app');
  expect(hint()).not.toBeNull();
  expect(emailForm()).toBeNull();
  expect(nameField()).toBeNull();
});

it('offers a newcomer to register, not to sign in', async () => {
  await show('/login?from=app-new');
  expect(hint()).not.toBeNull();
  expect(nameField()).not.toBeNull();
});

it('keeps the keyboard and screen readers out of the folded e-mail form', async () => {
  await show('/login?from=app');
  const field = () => screen.getByLabelText('auth.email').closest('[inert]');
  expect(field()).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'auth.loginWithEmail' }));
  expect(field()).toBeNull();
});
