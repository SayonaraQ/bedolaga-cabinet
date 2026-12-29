// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/**
 * A person from the app needs one button here. The tour of the cabinet and the hint about the
 * snowman lie on top of the page, so they wait until the person comes for the cabinet itself.
 */

const { snowman } = vi.hoisted(() => ({ snowman: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ru' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../store/auth', () => ({
  useAuthStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({ user: null, refreshUser: () => {} }),
}));
vi.mock('../store/blocking', () => ({
  useBlockingStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({ blockingType: null }),
}));
vi.mock('../api/subscription', () => ({
  subscriptionApi: {
    getSubscriptions: async () => ({ subscriptions: [], multi_tariff_enabled: false }),
    getSubscription: async () => ({
      has_subscription: true,
      subscription: { id: 1, status: 'active', is_expired: false },
    }),
    getTrialInfo: async () => ({ is_available: false }),
    getDevices: async () => ({ devices: [], total: 0 }),
    refreshTraffic: async () => ({}),
  },
}));
vi.mock('../api/referral', () => ({ referralApi: { getReferralInfo: async () => ({}) } }));
vi.mock('../api/balance', () => ({ balanceApi: { getBalance: async () => ({}) } }));
vi.mock('../api/wheel', () => ({ wheelApi: { getConfig: async () => ({}) } }));
vi.mock('../api/gift', () => ({ giftApi: { getPendingGifts: async () => [] } }));
vi.mock('../api/promo', () => ({ promoApi: { getGroupDiscounts: async () => ({}) } }));
vi.mock('../components/Onboarding', () => ({
  default: () => <p>tour</p>,
  useOnboarding: () => ({ isCompleted: false, complete: () => {} }),
}));
vi.mock('../components/seasonal/SnowmanTour', () => ({
  SnowmanTour: ({ ready }: { ready: boolean }) => {
    snowman(ready);
    return null;
  },
}));
const nothing = vi.hoisted(() => ({ default: () => null }));
vi.mock('../components/PromoOffersSection', () => nothing);
vi.mock('../components/news/NewsSection', () => nothing);
vi.mock('../components/dashboard/SubscriptionCardActive', () => ({ default: () => <p>card</p> }));
vi.mock('../components/dashboard/ReminderCards', () => nothing);
vi.mock('../components/dashboard/StatsGrid', () => nothing);

import { captureAppEntryFromUrl } from '../utils/appEntry';
import Dashboard from './Dashboard';

async function show(address: string) {
  window.history.replaceState(null, '', address);
  captureAppEntryFromUrl();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('card');
  await act(async () => void (await new Promise((done) => setTimeout(done, 700))));
}

beforeEach(() => {
  localStorage.clear();
  snowman.mockReset();
});
afterEach(cleanup);

it('shows the tour to a new visitor as before', async () => {
  await show('/');
  expect(screen.getByText('tour')).toBeTruthy();
  await waitFor(() => expect(snowman).toHaveBeenLastCalledWith(true));
});

it('keeps both away from a person who came from the app', async () => {
  await show('/?from=app-new');
  expect(screen.queryByText('tour')).toBeNull();
  expect(snowman).not.toHaveBeenCalledWith(true);
});
