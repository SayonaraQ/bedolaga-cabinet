// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setSnowPlayable, setSnowPresence } from '@/components/snow/snowPresence';
import { SNOW_HIT } from '@/components/snow/snowTarget';
import { SnowmanTour } from './SnowmanTour';

const mocks = vi.hoisted(() => ({ getStatus: vi.fn(), toggle: vi.fn(), winter: false }));
vi.mock('@/api/snowman', () => ({ snowmanApi: { getStatus: mocks.getStatus } }));
vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({
    seasonalAvailable: true,
    seasonalActive: mocks.winter,
    toggleSeasonal: mocks.toggle,
  }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const active = { active: true, next_at: null, prize: null, won: false };
const box = (left: number, top: number, width: number, height: number) => () =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

/** Страница вокруг подсказки: палитра, карточка со снеговиком и снег на ней. */
function page() {
  document.body.innerHTML = `<button data-tour="winter"></button>
    <div data-seasonal-slot="corner"><i data-snow-target="up"></i></div>`;
  const at = (selector: string, rect: () => DOMRect) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(selector);
    el.getBoundingClientRect = rect;
    el.getClientRects = () => [rect()] as unknown as DOMRectList;
    return el;
  };
  at('[data-tour]', box(170, 10, 38, 38));
  at('[data-seasonal-slot]', box(16, 200, 358, 400));
  return at('[data-snow-target]', box(300, 134, 76, 82));
}

const tree = (ready = true) => (
  <QueryClientProvider client={new QueryClient()}>
    <SnowmanTour ready={ready} />
  </QueryClientProvider>
);
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const title = (step: string) => screen.queryByText(`snowman.tour.${step}Title`);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') });
  localStorage.clear();
  localStorage.setItem('onboarding_completed', 'true');
  mocks.winter = false;
  mocks.toggle.mockReset();
  mocks.getStatus.mockReset().mockResolvedValue(active);
  setSnowPresence('drawn');
  setSnowPlayable(true);
  window.scrollBy = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('leads from the palette to the first hit and does not come back', async () => {
  const snowman = page();
  const view = render(tree());
  await pass(1500);
  expect(title('winter')).not.toBeNull();
  fireEvent.click(screen.getByText('snowman.tour.turnOn'));
  expect(mocks.toggle).toHaveBeenCalledTimes(1);

  mocks.winter = true;
  view.rerender(tree());
  await pass(300);
  expect(title('winter')).toBeNull();
  expect(title('play')).not.toBeNull();

  act(() => void snowman.dispatchEvent(new CustomEvent(SNOW_HIT)));
  await pass(400);
  expect(title('play')).toBeNull();

  view.unmount();
  render(tree());
  await pass(1500);
  expect(title('play')).toBeNull();
});

it('starts with the snowballs when winter is already on', async () => {
  mocks.winter = true;
  page();
  render(tree());
  await pass(1500);
  expect(title('play')).not.toBeNull();
  fireEvent.click(screen.getByText('snowman.tour.gotIt'));
  await pass(400);
  expect(title('play')).toBeNull();
});

it('is skipped for good', async () => {
  page();
  render(tree());
  await pass(1500);
  fireEvent.click(screen.getByText('onboarding.skip'));
  await pass(400);
  expect(title('winter')).toBeNull();
  expect(localStorage.getItem('cabinet-snowman-tour')).toBe('seen');
});

it('leaves without being counted when the snowman never appears', async () => {
  page();
  const view = render(tree());
  await pass(1500);
  document.querySelector('[data-snow-target]')?.remove();
  mocks.winter = true;
  view.rerender(tree());
  await pass(5000);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(localStorage.getItem('cabinet-snowman-tour')).toBeNull();
});

it('leaves for good when the device cannot keep the snow moving', async () => {
  page();
  render(tree());
  await pass(1500);
  expect(title('winter')).not.toBeNull();
  act(() => setSnowPlayable(false));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(localStorage.getItem('cabinet-snowman-tour')).toBe('seen');
});

it.each([
  ['the draw is over', () => mocks.getStatus.mockResolvedValue({ ...active, active: false })],
  [
    'the snowman is broken',
    () => mocks.getStatus.mockResolvedValue({ ...active, next_at: '2026-12-26T18:00:00Z' }),
  ],
  ['the snow is absent', () => setSnowPresence('absent')],
  ['the snow only lies there', () => setSnowPlayable(false)],
  ['the person is new', () => localStorage.removeItem('onboarding_completed')],
  ['winter is over', () => vi.setSystemTime(new Date('2027-04-10T12:00:00Z'))],
])('is not shown when %s', async (_name, change) => {
  page();
  change();
  render(tree());
  await pass(2000);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('is not shown on a page without the card', async () => {
  page();
  render(tree(false));
  await pass(2000);
  expect(mocks.getStatus).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});
