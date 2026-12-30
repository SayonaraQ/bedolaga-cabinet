// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

const { guide, openAppScheme } = vi.hoisted(() => ({
  guide: { open: undefined as ((link: string) => void) | undefined },
  openAppScheme: vi.fn(),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ru' } }),
}));
vi.mock('@/components/connection/InstallationGuide', () => ({
  default: (props: { onOpenDeepLink: (link: string) => void }) => {
    guide.open = props.onOpenDeepLink;
    return null;
  },
}));
vi.mock('@/platform', () => ({ useHaptic: () => ({ impact: vi.fn(), notification: vi.fn() }) }));
vi.mock('@/utils/openAppScheme', () => ({ openAppScheme }));

import { subscriptionApi } from '@/api/subscription';
import Connection from './Connection';

afterEach(cleanup);

it('our app learns that the subscription comes from the cabinet, others get their link as it is', async () => {
  vi.spyOn(subscriptionApi, 'getConnectionLink').mockResolvedValue(null as never);
  vi.spyOn(subscriptionApi, 'getAppConfig').mockResolvedValue({
    subscriptionUrl: 'https://speed.example.com/AbC',
    hasSubscription: true,
    hideLink: false,
    platformNames: {},
    platforms: { android: { apps: [{ name: 'Null Core', blocks: [] }] } },
  } as never);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/connection']}>
        <Connection />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(guide.open).toBeTruthy());
  act(() => guide.open?.('nullcore://add?url={{SUBSCRIPTION_LINK}}'));
  act(() => guide.open?.('incy://import/{{SUBSCRIPTION_LINK}}'));
  expect(openAppScheme.mock.calls).toEqual([
    ['nullcore://add?url=https://speed.example.com/AbC&from=cabinet'],
    ['incy://import/https://speed.example.com/AbC'],
  ]);
});
