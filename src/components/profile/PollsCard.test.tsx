// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { PollInfo } from '@/api/polls';
import { PlatformProvider } from '@/platform/PlatformProvider';
import { PollsCard } from './PollsCard';

const getPolls = vi.hoisted(() => vi.fn<() => Promise<PollInfo[]>>());
vi.mock('@/api/polls', () => ({ pollsApi: { getPolls } }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${JSON.stringify(options)}` : key,
  }),
}));
vi.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({
    formatWithCurrency: (rubles: number, decimals = 2) => `${rubles.toFixed(decimals)} RUB`,
  }),
}));

const newestPoll: PollInfo = {
  id: 1,
  response_id: 11,
  title: 'Новый',
  description: null,
  total_questions: 3,
  answered_questions: 0,
  is_completed: false,
  reward_amount: 50,
};
const olderPoll = { ...newestPoll, id: 2, response_id: 7, title: 'Старый', reward_amount: 10 };
const completedPoll = { ...olderPoll, id: 3, response_id: 5, is_completed: true };

let client: QueryClient;

function renderCard() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PlatformProvider>
        <MemoryRouter>
          <PollsCard />
        </MemoryRouter>
      </PlatformProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  client.clear();
  getPolls.mockReset();
});

it('leaves no wrapper while the poll list is loading', () => {
  getPolls.mockReturnValue(new Promise(() => {}));
  const { container } = renderCard();
  expect(getPolls).toHaveBeenCalledOnce();
  expect(container.childElementCount).toBe(0);
});

it('leaves no wrapper when the poll list is empty', async () => {
  getPolls.mockResolvedValue([]);
  const { container } = renderCard();
  await waitFor(() => expect(client.getQueryState(['polls'])?.status).toBe('success'));
  expect(container.childElementCount).toBe(0);
});

it('leaves no wrapper when the poll list fails to load', async () => {
  getPolls.mockRejectedValue(new Error('Unavailable'));
  const { container } = renderCard();
  await waitFor(() => expect(client.getQueryState(['polls'])?.status).toBe('error'));
  expect(container.childElementCount).toBe(0);
});

it('shows the first unfinished poll and the total number of unfinished polls', async () => {
  getPolls.mockResolvedValue([completedPoll, newestPoll, olderPoll]);
  renderCard();
  expect(await screen.findByText('«Новый»')).toBeTruthy();
  expect(screen.queryByText('«Старый»')).toBeNull();
  expect(screen.getByText('profile.polls.new:{"count":2}')).toBeTruthy();
  expect(screen.getByText('nav.pollsUnread')).toBeTruthy();
  expect(screen.getByText(/polls\.questions:\{"count":3\}/)).toBeTruthy();
  expect(screen.getByText(/profile\.polls\.reward:\{"amount":"50 RUB"\}/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'profile.polls.take' }).getAttribute('href')).toBe(
    '/polls?open=11',
  );
});

it.each([null, 0])('omits the reward line for a reward of %s', async (reward) => {
  getPolls.mockResolvedValue([{ ...newestPoll, reward_amount: reward }]);
  renderCard();
  expect(await screen.findByText('«Новый»')).toBeTruthy();
  expect(screen.queryByText(/profile\.polls\.reward/)).toBeNull();
});

it('shows poll history when all polls are finished', async () => {
  getPolls.mockResolvedValue([completedPoll, { ...newestPoll, is_completed: true }]);
  renderCard();
  expect(await screen.findByText('profile.polls.noNew:{"count":2}')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'profile.polls.history' }).getAttribute('href')).toBe(
    '/polls',
  );
  expect(screen.queryByRole('link', { name: 'profile.polls.take' })).toBeNull();
  expect(screen.queryByText('nav.pollsUnread')).toBeNull();
});
