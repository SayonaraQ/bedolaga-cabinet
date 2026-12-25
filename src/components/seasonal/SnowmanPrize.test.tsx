// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SNOW_HIT, type SnowHitDetail } from '@/components/snow/snowTarget';
import { SeasonalDecorSlot } from './SeasonalDecorSlot';
import { useSnowman } from './snowmanState';

const api = vi.hoisted(() => ({ getStatus: vi.fn(), smash: vi.fn(), activate: vi.fn() }));
vi.mock('@/api/snowman', () => ({ snowmanApi: api }));
vi.mock('@/api/balance', () => ({ balanceApi: { activatePromocode: api.activate } }));
vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ season: 'winter', seasonalActive: true, isLight: false }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: object) => (values ? `${key} ${JSON.stringify(values)}` : key),
    i18n: { language: 'ru' },
  }),
}));
vi.mock('@/components/primitives/Button', () => ({
  Button: ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));
vi.mock('@/components/ui/ResponsiveSheet', () => ({
  ResponsiveSheet: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div role="dialog" aria-label={title}>
      {children}
    </div>
  ),
}));

const nothing = { active: false, next_at: null, prize: null, won: false };
const ready = { ...nothing, active: true };
const prize = { code: 'SNOW27-7-ABCDEF', discount_percent: 20, last_day: '2027-01-10' };

beforeEach(() => {
  vi.resetAllMocks();
  useSnowman.setState({ phase: 'up', damage: 0, way: 1, nextAt: null });
});
afterEach(cleanup);

async function show(status: object) {
  api.getStatus.mockResolvedValue(status);
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <SeasonalDecorSlot slot="corner">
        <div />
      </SeasonalDecorSlot>
    </QueryClientProvider>,
  );
  await act(async () => {
    await Promise.resolve();
  });
  await waitFor(() => expect(api.getStatus).toHaveBeenCalled());
  const snowman = container.querySelector<HTMLElement>('[data-snow-target]');
  if (!snowman) throw new Error('no snowman');
  return snowman;
}

/** Два больших снежка, как их присылает слой снега. */
async function smash(snowman: HTMLElement) {
  const falls: boolean[] = [];
  await act(async () => {
    for (let i = 0; i < 2; i++) {
      const detail: SnowHitDetail = { way: 1, mass: 900, fell: false };
      snowman.dispatchEvent(new CustomEvent(SNOW_HIT, { detail }));
      falls.push(detail.fell);
    }
  });
  expect(falls).toEqual([false, true]);
}

it('пусто: лежит кучкой и показывает, когда соберётся', async () => {
  const snowman = await show(ready);
  const next_at = new Date(Date.now() + 6 * 3600_000).toISOString();
  api.smash.mockResolvedValue({ ...ready, next_at });
  await smash(snowman);

  expect(await screen.findByText(/snowman\.empty/)).toBeTruthy();
  expect(screen.getByText(/rebuildIn/).textContent).toContain('hours');
  expect(api.smash).toHaveBeenCalledTimes(1);
  expect(snowman.dataset.snowTarget).toBe('down');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('разбитый раньше лежит с самого начала, второй раз не разыгрывается', async () => {
  const next_at = new Date(Date.now() + 25 * 60_000).toISOString();
  const snowman = await show({ ...ready, next_at });
  expect((await screen.findByText(/rebuildIn/)).textContent).toContain('minutes');
  expect(snowman.dataset.snowTarget).toBe('down');
  expect(api.smash).not.toHaveBeenCalled();
});

it('выигрыш: окно с промокодом, активация, и билет больше не висит', async () => {
  const snowman = await show(ready);
  api.smash.mockResolvedValue({ ...nothing, prize, won: true });
  await smash(snowman);

  expect(await screen.findByRole('dialog', {}, { timeout: 2000 })).toBeTruthy();
  expect(screen.getByText(prize.code)).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('10 января');

  api.getStatus.mockResolvedValue(nothing);
  api.activate.mockResolvedValue({ success: true });
  fireEvent.click(screen.getByText('balance.promocode.activate'));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('activated'));
  expect(api.activate).toHaveBeenCalledWith(prize.code);
  fireEvent.click(screen.getByText('snowman.done'));
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(screen.queryByLabelText(/snowman\.ticket/)).toBeNull());
});

it('неактивированный промокод открывается с билета, ошибка активации видна', async () => {
  await show({ ...nothing, prize });
  fireEvent.click(await screen.findByLabelText(/snowman\.ticket/));
  api.activate.mockRejectedValue(new Error('active_discount_exists'));
  fireEvent.click(screen.getByText('balance.promocode.activate'));
  expect((await screen.findByRole('alert')).textContent).toBe('snowman.failed');
  expect(screen.getByText(prize.code)).toBeTruthy();
});

it.each([
  ['розыгрыш выключен', nothing],
  ['бот старый', null],
])('%s: просто рассыпается, ничего не запрашивая', async (_, status) => {
  const snowman = await show(status ?? {});
  await smash(snowman);
  expect(api.smash).not.toHaveBeenCalled();
  expect(screen.queryByText(/snowman\.empty/)).toBeNull();
});
