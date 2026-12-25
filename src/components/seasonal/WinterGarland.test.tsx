// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Season } from '@/theme/appearance';
import { WinterGarland } from './WinterGarland';

const theme = vi.hoisted(() => ({
  season: 'winter' as Season | null,
  seasonalActive: true,
}));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => theme }));

const width = { value: 412 };
beforeEach(() => {
  Object.assign(theme, { season: 'winter', seasonalActive: true });
  width.value = 412;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 64, width.value, 0),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const show = () => render(<WinterGarland headerHeight="64px" />).container;
const garland = (root: Element) => root.querySelector<HTMLElement>('[data-winter-garland]');

it('висит под шапкой, не ловит нажатия и не читается вслух', () => {
  const box = garland(show());
  expect(box?.style.top).toBe('64px');
  expect(box?.className).toContain('pointer-events-none');
  expect(box?.getAttribute('aria-hidden')).toBe('true');
});

it('на широком экране ламп больше, а цвета мигают отдельными слоями', () => {
  const bulbs = (root: Element) => root.querySelectorAll('.winter-garland-lit ellipse').length;
  const phone = bulbs(show());
  expect(phone).toBeGreaterThanOrEqual(12);
  cleanup();
  width.value = 1440;
  const desktop = show();
  expect(bulbs(desktop)).toBeGreaterThan(phone * 2);
  expect(desktop.querySelectorAll('.winter-garland-lit')).toHaveLength(4);
});

it.each([
  ['обычная тема', { season: null, seasonalActive: false }],
  ['сезонная тема выключена', { season: 'winter', seasonalActive: false }],
  ['другой сезон', { season: 'spring', seasonalActive: true }],
])('не висит: %s', (_, state) => {
  Object.assign(theme, state);
  expect(garland(show())).toBeNull();
});
