// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/**
 * A person who came from the app holds the very phone that the QR code asks to point a camera with.
 * And the bot signs in only those whom it already knows, so a newcomer is not sent there first.
 */

const { requestDeepLinkToken, getTelegramWidgetConfig, translation } = vi.hoisted(() => ({
  requestDeepLinkToken: vi.fn(),
  getTelegramWidgetConfig: vi.fn(),
  translation: { t: (key: string) => key, i18n: { language: 'ru' } },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => translation }));
vi.mock('qrcode.react', () => ({ QRCodeSVG: () => <i data-testid="qr" /> }));
vi.mock('../store/auth', () => ({
  useAuthStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      loginWithTelegramOIDC: vi.fn(),
      loginWithTelegramWidget: vi.fn(),
      loginWithDeepLink: () => new Promise(() => {}),
    }),
}));
vi.mock('../api/branding', () => ({ brandingApi: { getTelegramWidgetConfig } }));
vi.mock('../api/auth', () => ({ authApi: { requestDeepLinkToken } }));

import { captureAppEntryFromUrl } from '../utils/appEntry';
import TelegramLoginButton from './TelegramLoginButton';

const CONFIG = {
  bot_username: 'bot',
  oidc_enabled: false,
  oidc_client_id: '',
  request_access: false,
  size: 'large',
  radius: 8,
  userpic: true,
};
const BOT_LINK = 'https://t.me/bot?start=webauth_token';

function show(search = '/') {
  window.history.replaceState(null, '', search);
  captureAppEntryFromUrl();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TelegramLoginButton />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const widget = () => document.querySelector('script[src*="telegram-widget"]');
const botLink = () => screen.queryByRole('link', { name: 'auth.openBotToLogin' });

/** telegram.org is closed for many: the script of the button does not load. */
async function widgetFails() {
  await waitFor(() => expect(widget()).not.toBeNull());
  await act(async () => {
    widget()?.dispatchEvent(new Event('error'));
  });
}

beforeEach(() => {
  localStorage.clear();
  getTelegramWidgetConfig.mockReset().mockResolvedValue(CONFIG);
  requestDeepLinkToken
    .mockReset()
    .mockResolvedValue({ token: 'token', bot_username: 'bot', expires_in: 300 });
});
afterEach(cleanup);

it('an ordinary visitor still gets the button of Telegram, then the QR code', async () => {
  show();
  await widgetFails();
  await waitFor(() => expect(botLink()).not.toBeNull());
  expect(screen.getByTestId('qr')).toBeTruthy();
  expect(screen.getByText('auth.scanQrToLogin')).toBeTruthy();
});

it('a person with an account goes from the app straight to the bot, without a QR code', async () => {
  show('/?from=app');
  await waitFor(() => expect(botLink()?.getAttribute('href')).toBe(BOT_LINK));
  expect(widget()).toBeNull();
  expect(screen.queryByTestId('qr')).toBeNull();
  expect(screen.queryByText('auth.scanQrToLogin')).toBeNull();
  // Whoever has no Telegram on this phone can still sign in with a number.
  expect(screen.getByRole('button', { name: 'auth.backToWidget' })).toBeTruthy();
});

it('a newcomer gets the button of Telegram first', async () => {
  show('/?from=app-new');
  await waitFor(() => expect(widget()).not.toBeNull());
  expect(requestDeepLinkToken).not.toHaveBeenCalled();
});

it('a newcomer is told whom the bot suits, and is not sent there unasked', async () => {
  show('/?from=app-new');
  await widgetFails();
  expect(screen.getByText('appEntry.botForMembers')).toBeTruthy();
  expect(requestDeepLinkToken).not.toHaveBeenCalled();

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'auth.loginWithBot' }));
  });
  await waitFor(() => expect(botLink()?.getAttribute('href')).toBe(BOT_LINK));
  expect(screen.queryByTestId('qr')).toBeNull();
});

it('asks for one pass to the bot, however late the settings of the button come', async () => {
  let configure: (config: typeof CONFIG) => void = () => {};
  getTelegramWidgetConfig.mockReturnValue(new Promise((resolve) => (configure = resolve)));
  const passes: Array<(token: string) => void> = [];
  requestDeepLinkToken.mockImplementation(
    () =>
      new Promise((resolve) =>
        passes.push((token) => resolve({ token, bot_username: 'bot', expires_in: 300 })),
      ),
  );
  show('/?from=app');
  await act(async () => {});
  await act(async () => configure(CONFIG));
  await waitFor(() => expect(passes.length).toBeGreaterThan(0));
  await act(async () => {
    for (const [i, give] of passes.entries()) give(`token${i}`);
  });
  expect(botLink()?.getAttribute('href')).toBe(`${BOT_LINK}0`);
  expect(requestDeepLinkToken).toHaveBeenCalledTimes(1);
});
