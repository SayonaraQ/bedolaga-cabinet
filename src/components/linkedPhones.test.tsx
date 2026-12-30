// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { links, unlink, translation } = vi.hoisted(() => ({
  links: vi.fn(),
  unlink: vi.fn(),
  translation: { t: (key: string) => key, i18n: { language: 'ru' } },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => translation }));
vi.mock('@/api/appLink', () => ({ appLinkApi: { links, unlink } }));

import { LinkedPhones } from './LinkedPhones';

const phone = (id: number, device: string) => ({ id, device, linked_at: '2026-12-30T10:00:00Z' });

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <LinkedPhones />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  links.mockReset();
  unlink.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

it.each([
  ['nobody has linked anything', () => Promise.resolve([])],
  ['linking is switched off', () => Promise.reject({ response: { status: 404 } })],
])('is not there when %s', async (_, answer) => {
  links.mockImplementation(answer);
  show();
  await waitFor(() => expect(links).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByRole('heading')).toBeNull();
});

it('unlinks the phone that is lost, and only that one', async () => {
  links.mockResolvedValueOnce([phone(5, 'Xiaomi 15'), phone(4, '')]);
  links.mockResolvedValue([phone(4, '')]);
  show();
  await screen.findByText('Xiaomi 15');
  // A phone that has not said its name still has a line.
  expect(screen.getByText('appLink.phone')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'appLink.unlink' })[0]);
  await waitFor(() => expect(screen.queryByText('Xiaomi 15')).toBeNull());
  expect(unlink.mock.calls).toEqual([[5]]);
  expect(screen.getAllByRole('button')).toHaveLength(1);
});

it('says so when it has not worked', async () => {
  links.mockResolvedValue([phone(5, 'Xiaomi 15')]);
  unlink.mockRejectedValue(new Error('offline'));
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'appLink.unlink' }));
  expect((await screen.findByRole('alert')).textContent).toBe('appLink.unlinkFailed');
  expect(screen.getByText('Xiaomi 15')).toBeTruthy();
});
