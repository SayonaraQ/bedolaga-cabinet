import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOWN_SECONDS,
  hitSnowman,
  lostParts,
  RISE_SECONDS,
  rebuildAt,
  rebuildSoon,
  useSnowman,
} from './snowmanState';

const SMALL = 300;
const BIG = 850;
const throwAll = (...masses: number[]) => masses.map((mass) => hitSnowman(mass, 1));

describe('прочность снеговика', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useSnowman.setState({ phase: 'up', damage: 0, way: 1, nextAt: null });
  });
  afterEach(() => vi.useRealTimers());

  it('держит четыре маленьких снежка и рассыпается от пятого', () => {
    expect(throwAll(SMALL, SMALL, SMALL, SMALL)).toEqual([false, false, false, false]);
    expect(useSnowman.getState().phase).toBe('up');
    expect(hitSnowman(SMALL, -1)).toBe(true);
    expect(useSnowman.getState()).toMatchObject({ phase: 'down', way: -1 });
  });

  it('два больших валят его, большой с двумя маленькими — ещё нет', () => {
    expect(throwAll(BIG, BIG)).toEqual([false, true]);
    useSnowman.setState({ phase: 'up', damage: 0 });
    expect(throwAll(BIG, SMALL, SMALL)).toEqual([false, false, false]);
  });

  it('с каждым маленьким снежком чего-то лишается', () => {
    const left = [0, 1, 2, 3, 4].map((hits) => lostParts(hits * 2));
    expect(left).toEqual([
      '',
      'arm-left',
      'arm-left hat',
      'arm-left hat arm-right nose',
      'arm-left hat arm-right nose head scarf',
    ]);
  });

  it('по лежащему и по собирающемуся попадания не считаются', () => {
    throwAll(BIG, BIG);
    expect(hitSnowman(BIG, 1)).toBe(false);
    rebuildSoon();
    vi.advanceTimersByTime(DOWN_SECONDS * 1000);
    expect(useSnowman.getState()).toMatchObject({ phase: 'rising', damage: 0 });
    expect(hitSnowman(BIG, 1)).toBe(false);
    vi.advanceTimersByTime(RISE_SECONDS * 1000);
    expect(useSnowman.getState().phase).toBe('up');
  });

  it('лежит ровно до названного срока', () => {
    rebuildAt(Date.now() + 6 * 3600_000);
    vi.advanceTimersByTime(6 * 3600_000 - 1);
    expect(useSnowman.getState().phase).toBe('down');
    vi.advanceTimersByTime(1);
    expect(useSnowman.getState()).toMatchObject({ phase: 'rising', nextAt: null });
  });
});
