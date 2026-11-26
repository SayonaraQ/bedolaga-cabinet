// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PollInfo, PollStartResponse } from '../api/polls';
import Polls from './Polls';

const mocks = vi.hoisted(() => ({
  getPolls: vi.fn(),
  startPoll: vi.fn(),
  answerQuestion: vi.fn(),
}));
vi.mock('../api/polls', () => ({ pollsApi: mocks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../hooks/useCurrency', () => ({
  useCurrency: () => ({ formatPositive: (rubles: number) => `+${rubles} RUB` }),
}));

const poll: PollInfo = {
  id: 1,
  response_id: 11,
  title: 'Example poll',
  description: null,
  total_questions: 1,
  answered_questions: 0,
  is_completed: false,
  reward_amount: null,
};
const startResponse: PollStartResponse = {
  response_id: 11,
  total_questions: 3,
  // Сервер нумерует вопросы с 1 (enumerate(start=1) в poll_service).
  current_question_index: 1,
  question: {
    id: 8,
    order: 1,
    text: 'Example question',
    options: [{ id: 9, text: 'Example answer', order: 1 }],
  },
};

let client: QueryClient;

function LocationProbe() {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  return <output data-testid="polls-location">{`${navigationType} ${pathname}${search}`}</output>;
}

function renderPolls(entry: string) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidateQueries = vi.spyOn(client, 'invalidateQueries');
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[entry]}>
          <Polls />
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
  return invalidateQueries;
}

beforeEach(() => {
  mocks.getPolls.mockResolvedValue([poll]);
  mocks.startPoll.mockResolvedValue(startResponse);
});

afterEach(() => {
  cleanup();
  client.clear();
  vi.resetAllMocks();
});

it('starts the unfinished response once and removes only open from the URL', async () => {
  renderPolls('/polls?open=11&from=profile');
  expect(await screen.findByRole('dialog', { name: poll.title })).toBeTruthy();
  expect(await screen.findByText('Example question')).toBeTruthy();
  expect(screen.getByText(/polls\.question\s+1\s+polls\.of\s+3/)).toBeTruthy();
  expect(mocks.startPoll).toHaveBeenCalledOnce();
  expect(mocks.startPoll.mock.calls[0]?.[0]).toBe(11);
  expect(screen.getByTestId('polls-location').textContent).toBe('REPLACE /polls?from=profile');
});

it('cleans up the deep link to a completed poll without starting it', async () => {
  mocks.getPolls.mockResolvedValue([{ ...poll, answered_questions: 1, is_completed: true }]);
  renderPolls('/polls?open=11');
  expect(await screen.findByText('polls.completed')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByTestId('polls-location').textContent).toBe('REPLACE /polls'),
  );
  expect(mocks.startPoll).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each(['abc', '999', '0xB', ''])('cleans up an unavailable response ID %j', async (open) => {
  renderPolls(`/polls?open=${open}`);
  expect(await screen.findByText(poll.title)).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByTestId('polls-location').textContent).toBe('REPLACE /polls'),
  );
  expect(mocks.startPoll).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('refreshes both the poll list and unread count on the last answer', async () => {
  mocks.answerQuestion.mockResolvedValue({
    success: true,
    is_completed: true,
    next_question: null,
    current_question_index: null,
    total_questions: 1,
    reward_granted: null,
    message: null,
  });
  const invalidateQueries = renderPolls('/polls');
  fireEvent.click(await screen.findByRole('button', { name: 'polls.start' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Example answer' }));
  expect(await screen.findByText('polls.completedThanks')).toBeTruthy();
  expect(mocks.answerQuestion).toHaveBeenCalledExactlyOnceWith(11, 8, 9);
  expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['polls'] });
  expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['polls-count'] });
});
