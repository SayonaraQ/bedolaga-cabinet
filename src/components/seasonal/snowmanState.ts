import { create } from 'zustand';

/**
 * Снеговик один на весь кабинет: разбитый на главной разбит и на «Балансе».
 *
 * up — стоит, возможно уже побитый; down — лежит кучкой; rising — собирается.
 */
export interface SnowmanState {
  phase: 'up' | 'down' | 'rising';
  damage: number;
  /** Куда летел последний снежок. */
  way: 1 | -1;
  /** Когда соберётся, если ждать долго. */
  nextAt: number | null;
}

/** Держит пять маленьких снежков или два больших. */
export const STRENGTH = 10;
const SMALL = { mass: 450, damage: 2 };
const BIG = { mass: 750, damage: 5 };
/** Без розыгрыша он лежит недолго. */
export const DOWN_SECONDS = 4.5;
/** Столько собирается (seasonalDecor.css). */
export const RISE_SECONDS = 1.8;
const LONGEST_TIMER = 2 ** 31 - 1;

/** Что отваливается первым, вторым… Последний удар рассыпает остальное. */
const LOSSES = ['arm-left', 'hat', 'arm-right nose', 'head scarf'];

export function damageOf(mass: number): number {
  const share = (mass - SMALL.mass) / (BIG.mass - SMALL.mass);
  return SMALL.damage + (BIG.damage - SMALL.damage) * Math.min(1, Math.max(0, share));
}

export const lostParts = (damage: number) =>
  LOSSES.slice(0, Math.floor((damage / STRENGTH) * (LOSSES.length + 1))).join(' ');

export const useSnowman = create<SnowmanState>(() => ({
  phase: 'up',
  damage: 0,
  way: 1,
  nextAt: null,
}));

let timer: ReturnType<typeof setTimeout> | undefined;
function later(ms: number, run: () => void): void {
  clearTimeout(timer);
  timer = setTimeout(run, Math.min(Math.max(0, ms), LONGEST_TIMER));
}

/** Снежок попал. true — снеговик рассыпался. */
export function hitSnowman(mass: number, way: 1 | -1): boolean {
  const { phase, damage } = useSnowman.getState();
  if (phase !== 'up') return false;
  const total = Math.min(STRENGTH, damage + damageOf(mass));
  const fell = total >= STRENGTH;
  useSnowman.setState({ damage: total, way, phase: fell ? 'down' : 'up' });
  return fell;
}

export function rebuildSnowman(): void {
  useSnowman.setState({ phase: 'rising', damage: 0, nextAt: null });
  later(RISE_SECONDS * 1000, () => useSnowman.setState({ phase: 'up' }));
}

export const rebuildSoon = () => later(DOWN_SECONDS * 1000, rebuildSnowman);

/** Лежит кучкой до `at`, миллисекунды эпохи. */
export function rebuildAt(at: number): void {
  useSnowman.setState({ phase: 'down', damage: STRENGTH, nextAt: at });
  later(at - Date.now(), rebuildSnowman);
}
