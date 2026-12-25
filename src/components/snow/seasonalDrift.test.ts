// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { DRIFT_SECONDS, driftKindOf, driftProfile, driftShare } from './seasonalDrift';
import { SnowField } from './snowField';
import { takesSnow } from './surfaceTracker';

const WIDTH = 380;
const make = (share = 0.25, previous?: SnowField, width = WIDTH, deep = true) => {
  const field = new SnowField(width, 16, () => 0.5, previous, {
    profile: driftProfile('left', width),
    share,
    seconds: DRIFT_SECONDS,
    deep,
  });
  if (!previous) field.setRoom(24);
  return field;
};
const wait = (field: SnowField, seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) {
    field.grow(0.1);
    field.markDrawn();
  }
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('сугроб зимней темы', () => {
  it('лежит на своём месте карточки', () => {
    const highest = (profile: Float32Array) => profile.indexOf(Math.max(...profile));
    expect(highest(driftProfile('left', WIDTH))).toBeLessThan(WIDTH / 3);
    expect(highest(driftProfile('right', WIDTH))).toBeGreaterThan(WIDTH / 2);
    const full = driftProfile('full', WIDTH);
    expect(full.filter((height) => height > 5).length).toBeGreaterThan(WIDTH * 0.9);
  });

  it('виден сразу и за минуту вырастает почти целиком', () => {
    const field = make();
    const start = field.peak(0, 170);
    expect(start).toBeGreaterThan(3);
    expect(start).toBeLessThan(7);
    wait(field, 60);
    expect(field.peak(0, 170)).toBeGreaterThan(17);
    // Рядом — обычный слой, сугроб на нём заметен.
    expect(field.peak(230, 330)).toBeLessThan(field.peak(0, 170) - 5);
  });

  it('не выше свободного места над карточкой', () => {
    const field = make();
    field.setRoom(10);
    wait(field, 300);
    expect(field.peak()).toBeLessThan(10.1);
    field.fill();
    expect(field.peak()).toBeLessThanOrEqual(10);
  });

  it('на кнопке большой сугроб поверх не растёт', () => {
    const button = make(0.25, undefined, WIDTH, false);
    const card = make();
    button.fill();
    card.fill();
    expect(button.peak(230, 330)).toBeLessThan(10);
    expect(card.peak(230, 330)).toBeGreaterThan(15);
  });

  it('срытый снег не возвращается от смены ширины', () => {
    const field = make(1);
    for (let x = 0; x < WIDTH; x++) field.cut(x, 0);
    expect(make(1, field, WIDTH + 20).peak()).toBe(0);
  });

  it('на следующей странице снег уже намело', () => {
    expect(driftShare(0)).toBeCloseTo(0.25);
    expect(driftShare(60)).toBeGreaterThan(0.9);
    expect(driftShare(3600)).toBeLessThanOrEqual(1);
  });
});

describe('куда ложится снег', () => {
  const page = (html: string) => {
    document.body.innerHTML = html;
    return document.querySelector('#it') as Element;
  };

  it('на кнопку с сугробом внутри карточки — да, на простую карточку в карточке — нет', () => {
    const button = page(
      '<div class="card"><div data-snow-drift="right"><button id="it"></button><i></i></div></div>',
    );
    expect(takesSnow(button)).toBe(true);
    expect(driftKindOf(button)).toBe('right');

    const nested = page('<div class="card"><div class="card" id="it"></div></div>');
    expect(takesSnow(nested)).toBe(false);
    expect(driftKindOf(nested)).toBeNull();
  });

  it('в окнах и там, где снег отключён, его нет', () => {
    const inDialog = page(
      '<div role="dialog"><div data-snow-drift="left"><div id="it"></div></div></div>',
    );
    expect(takesSnow(inDialog)).toBe(false);
    expect(takesSnow(page('<div class="card" id="it" data-snow-surface="off"></div>'))).toBe(false);
  });
});
