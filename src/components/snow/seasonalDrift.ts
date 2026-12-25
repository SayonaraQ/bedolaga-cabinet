import { smoothstep } from './snowField';

/**
 * Сугробы зимней темы: где на карточке они лежат и какой формы. Очертания сняты с
 * рисунков `seasonal/art/winter.tsx`, чтобы живой снег наметал на то же место.
 */
export type DriftKind = 'left' | 'right' | 'full';

/** За столько секунд сугроб набирает две трети высоты. */
export const DRIFT_SECONDS = 24;
/** Сугроб начинается не с голой карточки, а с такой доли высоты. */
const FIRST_SHARE = 0.25;

interface Shape {
  /** Ширина рисунка, в которой заданы точки. */
  size: number;
  place: (width: number) => { start: number; span: number };
  /** Место по ширине рисунка и высота снега над краем карточки. */
  points: ReadonlyArray<readonly [number, number]>;
}

const SHAPES: Record<DriftKind, Shape> = {
  left: {
    size: 188,
    place: (width) => ({ start: 8, span: Math.min(171, width * 0.5) }),
    // biome-ignore format: пары читаются строкой
    points: [
      [0, 0], [9, 7], [23, 9], [33, 17], [45, 19], [56, 19], [66, 17], [76, 17],
      [86, 12], [98, 14], [111, 9], [124, 9], [136, 4], [148, 5], [162, 0],
    ],
  },
  right: {
    size: 188,
    place: (width) => {
      const span = Math.min(158, width * 0.55);
      return { start: width - span - 6, span };
    },
    // biome-ignore format: пары читаются строкой
    points: [
      [0, 0], [8, 8], [17, 9], [26, 15], [36, 14], [46, 21], [60, 17], [71, 20], [82, 13],
      [94, 15], [107, 9], [119, 11], [132, 6], [144, 7], [155, 3], [170, 4], [186, 0],
    ],
  },
  full: {
    size: 360,
    place: (width) => ({ start: 0, span: width }),
    // biome-ignore format: пары читаются строкой
    points: [
      [0, 0], [8, 7], [20, 9], [36, 14], [54, 12], [75, 17], [95, 13], [118, 18], [141, 13],
      [165, 17], [188, 12], [211, 17], [233, 13], [254, 16], [274, 11], [295, 14], [315, 9],
      [334, 11], [349, 6], [360, 0],
    ],
  },
};

const isDriftKind = (value: string | null | undefined): value is DriftKind =>
  value === 'left' || value === 'right' || value === 'full';

/** Обёртка украшений ставит вид сугроба на себя, снег ложится на её первый элемент. */
export function driftKindOf(element: Element): DriftKind | null {
  const kind = element.parentElement?.getAttribute('data-snow-drift');
  return isDriftKind(kind) ? kind : null;
}

/** Высота сугроба в каждом пикселе ширины карточки. */
export function driftProfile(kind: DriftKind, width: number): Float32Array {
  const { size, place, points } = SHAPES[kind];
  const { start, span } = place(width);
  return new Float32Array(width).map((_, x) => {
    const at = ((x - start) / span) * size;
    const next = points.findIndex(([edge]) => edge >= at);
    if (next <= 0) return 0;
    const [fromX, fromY] = points[next - 1];
    const [toX, toY] = points[next];
    return fromY + (toY - fromY) * smoothstep(fromX, toX, at);
  });
}

/** Какую долю сугроба уже намело, если снег идёт столько секунд. */
export function driftShare(seconds: number): number {
  return 1 - (1 - FIRST_SHARE) * Math.exp(-Math.max(0, seconds) / DRIFT_SECONDS);
}
