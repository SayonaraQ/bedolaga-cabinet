/** Весь снег страницы и рука над ним: что происходит, когда указатель идёт по снегу. */
import {
  type Ball,
  type BallLimits,
  type Point,
  radiusOf,
  type Shelf,
  SnowBalls,
  type Target,
} from './snowBalls';
import { clamp, type SnowField } from './snowField';
import { Crumbs } from './snowFlakes';
import { type Spray, SnowRidge } from './snowRidge';
import { DOWN_SECONDS } from './snowTarget';

/** Столько снега в валу хватает на ком. */
const CURL_FROM = 300;
/** В глубоком снегу ком лепится уже после такого пути, сколько бы ни набралось. */
const CURL_AFTER = 44;
const DEEP = 14;
/** Быстрый взмах снег сметает, а не скатывает. */
const CURL_SPEED = 600;
const STEP = 2;
/** Медленно подведённая рука ком не толкает: его хотят взять. */
const PUSH_SPEED = 140;
/** Горсть, которую зачерпывают сразу. */
const SCOOP = 45;
/** Вал тяжелее этого можно поднять целиком. */
const LIFTABLE = 40;
/** Дальше за одно событие рука не двигается. */
const LEAP = 260;

/** Ком берётся и чуть мимо него. */
export const GRAB_MARGIN = 14;

/** Кучка от разбитой цели: насыпалась, полежала, ушла обратно в снеговика. */
interface Rubble {
  shelf: Shelf;
  x: number;
  before: Float32Array;
  seconds: number;
  poured: number;
}
const POUR_SECONDS = 0.35;
const GATHER_SECONDS = 1;
const RUBBLE_REACH = 36;
const RUBBLE_AMOUNT = 620;

export interface WorldOptions extends BallLimits {
  crumbs: number;
  onHit?: (element: object, way: 1 | -1) => void;
}

export class SnowWorld {
  readonly balls: SnowBalls;
  readonly crumbs: Crumbs;
  private shelves: readonly Shelf[] = [];
  private ridge: SnowRidge | null = null;
  private pointer: Point | null = null;
  private hand: Point = { x: 0, y: -1e4 };
  private speed = 0;
  private last: Point = { x: 0, y: -1e4 };
  /** Горсть, которую взяли этим нажатием. */
  private handful: Ball | null = null;
  private rubble: Rubble[] = [];

  constructor(options: WorldOptions) {
    this.crumbs = new Crumbs(options.crumbs);
    this.balls = new SnowBalls(
      options,
      (burst) => this.crumbs.throw(burst),
      (bits) => this.crumbs.scatter(bits),
      (target, way) => {
        this.shatter(target, way);
        options.onHit?.(target.element, way);
      },
    );
  }

  setShelves(shelves: readonly Shelf[], isGone: (element: object) => boolean): void {
    this.shelves = shelves;
    this.balls.follow(shelves, isGone);
    if (this.ridge && !shelves.some(({ field }) => field === this.ridge?.field)) this.ridge = null;
  }

  setTargets(targets: readonly Target[]): void {
    this.balls.targets = targets;
  }

  /** Есть чему двигаться, кроме снежинок. */
  get moving(): boolean {
    return (
      this.balls.all.length > 0 ||
      this.crumbs.all.length > 0 ||
      this.ridge !== null ||
      this.rubble.length > 0 ||
      this.shelves.some(({ field }) => field.crumbling || field.sinking)
    );
  }

  // ── Указатель ─────────────────────────────────────────────────────────

  /** Указатель здесь; `fresh` — появился заново, а не пришёл сюда. */
  point(at: Point, fresh = false): void {
    const last = this.pointer;
    // Курсор вернулся из другого окна: по снегу между точками он не проходил.
    const leapt =
      last !== null && !this.balls.busy && Math.hypot(at.x - last.x, at.y - last.y) > LEAP;
    if (fresh || leapt || !last) {
      this.leaveRidge();
      this.balls.pushed = null;
      this.hand = at;
      this.last = at;
    }
    this.pointer = at;
  }

  leave(): void {
    this.leaveRidge();
    this.balls.pushed = null;
    this.pointer = null;
  }

  /** Есть ли под указателем снег, за который можно взяться. */
  graspable(at: Point, margin = GRAB_MARGIN): boolean {
    return this.balls.near(at, margin) !== undefined || this.snowAt(at) !== null;
  }

  /** Высота, на которой рука сгребает снег карточки под этой точкой. */
  snowLine(at: Point): number | null {
    const shelf = this.shelves.find(
      ({ field, left, top }) =>
        field.has(at.x - left) && field.room > 0 && Math.abs(at.y - top) < field.peak() + 30,
    );
    if (!shelf) return null;
    return shelf.top - Math.min(12, Math.max(3, shelf.field.depthAt(at.x - shelf.left) * 0.6));
  }

  private snowAt(at: Point): Shelf | null {
    for (const shelf of this.shelves) {
      const x = at.x - shelf.left;
      if (!shelf.field.has(x)) continue;
      const height = shelf.top + shelf.field.drop[Math.floor(x)] - at.y;
      const deep = [-14, 0, 14].some(
        (dx) => shelf.field.depthAt(x + dx) > Math.max(1.5, height - 12),
      );
      if (height > -6 && deep) return shelf;
    }
    return null;
  }

  /** Нажали: берём ком под рукой, нагребённый вал или горсть снега. */
  grab(at: Point, ball: Ball | undefined = this.balls.near(at, GRAB_MARGIN)): boolean {
    this.pointer = at;
    const target = ball ?? this.balls.pushed ?? this.liftRidge(at) ?? this.scoop(at);
    if (!target) return false;
    this.leaveRidge();
    this.balls.hold(target, at);
    return true;
  }

  private liftRidge(at: Point): Ball | null {
    const { ridge } = this;
    if (!ridge || ridge.amount < LIFTABLE) return null;
    const mass = ridge.amount + SCOOP;
    ridge.clear();
    this.ridge = null;
    return this.balls.make(at, mass);
  }

  private scoop(at: Point): Ball | null {
    this.handful = this.snowAt(at) ? this.balls.make(at, SCOOP) : null;
    return this.handful;
  }

  /** Отпустили. `tapped` — просто нажали: слепленная за миг горсть рассыпается. */
  release(tapped = false): void {
    const { held } = this.balls;
    this.balls.drop();
    if (tapped && held === this.handful && held && this.balls.all.includes(held)) {
      this.balls.burst(held, 0);
    }
    this.handful = null;
  }

  // ── Шаг ───────────────────────────────────────────────────────────────

  step(seconds: number, width: number, bottom: number): void {
    const { balls, hand, last } = this;
    const at = this.pointer ?? hand;
    // Полный вал тяжёлый: он догоняет руку, а не приклеен к ней.
    const load = this.ridge && (at.x - hand.x) * this.ridge.way > 0 ? this.ridge.amount : 0;
    const share = load > 0 ? 1 - Math.exp(-seconds / (0.008 + load / 16000)) : 1;
    const to = { x: hand.x + (at.x - hand.x) * share, y: at.y };
    const move = { x: to.x - hand.x, y: to.y - hand.y };
    const now = Math.min(1500, Math.hypot(at.x - last.x, at.y - last.y) / seconds);
    this.last = at;
    this.speed += (now - this.speed) * Math.min(1, 20 * seconds);

    if (this.pointer) this.sweep(hand, to, move);
    this.hand = to;
    this.curl();
    balls.step(seconds, at, this.shelves, width, bottom);
    this.crumbs.step(seconds, this.shelves, {
      ...to,
      vx: clamp(move.x / seconds, -900, 900),
      vy: clamp(move.y / seconds, -900, 900),
    });
    this.ridge?.shape(seconds);
    this.stepRubble(seconds);
    const pull = clamp(move.x / seconds, -900, 900);
    const lift = Math.min(0, clamp(move.y / seconds, -900, 900));
    for (const { field, left, top } of this.shelves) {
      // Обваливаясь, глубокий снег летит следом за рукой.
      field.cave(seconds, (x, amount) => {
        this.crumbs.throw({
          ...{ x: left + x, y: top - field.depth[x], amount: amount * 0.55 },
          ...{ vx: pull * 0.7, vy: lift * 0.6 - 60 - this.speed * 0.2, spread: 5, scatter: 55 },
        });
      });
      field.crumble(seconds);
    }
  }

  private sweep(from: Point, to: Point, move: Point): void {
    const { balls } = this;
    if (balls.busy) {
      this.leaveRidge();
      return;
    }
    this.followBall(from, to, move);
    if (balls.pushed) {
      this.leaveRidge();
      return;
    }
    if (balls.near(to, 8)) return;
    const steps = Math.ceil(Math.hypot(move.x, move.y) / STEP);
    for (let i = 1; i <= steps; i++) {
      const x = from.x + (move.x * i) / steps;
      const y = from.y + (move.y * i) / steps;
      this.touch({ x, y }, { x: move.x / steps, y: move.y / steps });
    }
  }

  /** Ком на пути указателя катится перед ним, пока тот идёт следом. */
  private followBall(from: Point, to: Point, move: Point): void {
    const { balls } = this;
    const { pushed } = balls;
    if (pushed) {
      const r = radiusOf(pushed);
      const level = to.y > pushed.y - r - 40 && to.y < pushed.y + r + 20;
      const close = Math.abs((pushed.x - to.x) * balls.pushWay + 10) < r + 32;
      if (level && close) return;
      balls.pushed = null;
    }
    if (Math.abs(move.x) <= Math.abs(move.y) || this.speed < PUSH_SPEED) return;
    const way = move.x < 0 ? -1 : 1;
    const next = balls.all.find((ball) => {
      const r = radiusOf(ball);
      const ahead = (ball.x - from.x) * way;
      if (ball.on || ball.melt > 0 || !ball.grounded || balls.carried(ball)) return false;
      if (to.y < ball.y - r || to.y > ball.y + r + 20) return false;
      return ahead > 0 && ahead < r + 3 + Math.abs(move.x);
    });
    if (next) balls.push(next, way);
  }

  /** Указатель сдвинулся на пару пикселей: вдоль снега — сгребает, поперёк — мнёт. */
  private touch(at: Point, move: Point): void {
    const gathering = this.ridge !== null && this.ridge.amount > 40;
    const shelf = this.shelves.find((one) => {
      if (gathering && one.field !== this.ridge?.field) return false;
      const x = at.x - one.left;
      if (!one.field.has(x) || one.field.room === 0) return false;
      const height = one.top + one.field.drop[Math.floor(x)] - at.y;
      const peak = one.field.peak(x - 8, x + 8);
      // С полной горстью рука может дрогнуть: вал её не теряет.
      if (gathering) return height > -20 && height < Math.max(38, peak + 12);
      return height > -9 && height < peak + 7;
    });
    if (!shelf) {
      this.leaveRidge();
      return;
    }
    const { field, left, top } = shelf;
    const x = at.x - left;
    const height = top + field.drop[Math.floor(x)] - at.y;
    if (this.ridge && this.ridge.field !== field) this.leaveRidge();
    const across = Math.abs(move.y) > Math.abs(move.x) * 1.5;
    if (across && (this.ridge?.amount ?? 0) < 40) {
      this.dent(shelf, x, height);
      return;
    }
    if (move.x === 0) return;
    this.ridge ??= new SnowRidge(field);
    for (const spray of this.ridge.plow(x, move.x, height, this.speed)) this.fling(shelf, spray);
  }

  private dent({ field, left, top }: Shelf, x: number, height: number): void {
    let pressed = 0;
    field.around(x, 11, (i) => {
      pressed += field.press(i, height + ((i - x) / 5.6) ** 4);
    });
    if (pressed < 14) return;
    this.crumbs.throw({
      ...{ x: left + x, y: top - height - 7, amount: 14 },
      ...{ vx: 0, vy: -70, spread: 6, scatter: 40 },
    });
  }

  private fling({ left, top }: Shelf, spray: Spray): void {
    this.crumbs.throw({ ...spray, x: left + spray.x, y: top - spray.height });
  }

  private leaveRidge(): void {
    this.ridge?.letGo();
    this.ridge = null;
  }

  /** Нагребли достаточно — вал сворачивается в ком и катится дальше. */
  private curl(): void {
    const { ridge, balls } = this;
    if (!ridge || this.speed > CURL_SPEED || ridge.travelled < CURL_AFTER) return;
    const ahead = ridge.field.depthAt(ridge.front + ridge.way * 12);
    if (ridge.amount < CURL_FROM && ahead < DEEP) return;
    const shelf = this.shelves.find(({ field }) => field === ridge.field);
    if (!shelf) return;
    const { field, left, top } = shelf;
    const { front, way, amount } = ridge;
    ridge.clear();
    this.ridge = null;
    if (!field.has(front)) return;
    const mass = Math.max(amount + 90, 90 + Math.min(110, ahead * 10));
    const y = top + field.drop[Math.floor(front)] - radiusOf({ mass }) - 1;
    const ball = balls.make({ x: left + front, y }, mass, way * this.speed * 0.8);
    ball.fresh = 1;
    balls.push(ball, way);
  }

  // ── Разбитый снеговик ─────────────────────────────────────────────────

  private shatter({ x, top, bottom, radius }: Target, way: 1 | -1): void {
    const height = bottom - top;
    for (const [share, amount] of [
      [0.3, 260],
      [0.55, 380],
      [0.8, 460],
    ]) {
      this.crumbs.throw({
        ...{ x, y: top + height * share, amount, spread: radius },
        ...{ vx: way * 260, vy: -190, scatter: 260 },
      });
    }
    const face = top + height * 0.27;
    this.crumbs.scatter([
      { x: x - 4, y: face, kind: 'coal', size: 1.6 },
      { x: x + 4, y: face, kind: 'coal', size: 1.6 },
      { x: x + 6, y: face + 4, kind: 'carrot', size: 9 },
      { x: x - radius, y: top + height * 0.45, kind: 'twig', size: 20 },
      { x: x + radius, y: top + height * 0.45, kind: 'twig', size: 20 },
    ]);
    const shelf = this.shelves.find(
      ({ field, left, top: edge }) => field.has(x - left) && Math.abs(edge - bottom) < radius * 2,
    );
    if (!shelf) return;
    const before = shelf.field.depth.slice();
    this.rubble.push({ shelf, x: x - shelf.left, before, seconds: 0, poured: 0 });
  }

  private stepRubble(seconds: number): void {
    this.rubble = this.rubble.filter((one) => {
      const { field } = one.shelf;
      // Карточка ушла или сменила ширину — собирать уже нечего.
      if (!this.shelves.some((shelf) => shelf.field === field)) return false;
      one.seconds += seconds;
      const poured = Math.min(1, one.seconds / POUR_SECONDS);
      if (poured > one.poured) {
        field.heap(RUBBLE_AMOUNT * (poured - one.poured), one.x, RUBBLE_REACH);
        one.poured = poured;
      }
      if (one.seconds < DOWN_SECONDS) return true;
      const share = 1 - Math.exp(-6 * seconds);
      field.around(one.x, RUBBLE_REACH * 1.6, (i) => {
        const extra = field.depth[i] - one.before[i];
        if (extra > 0) field.cut(i, field.depth[i] - extra * share);
      });
      return one.seconds < DOWN_SECONDS + GATHER_SECONDS;
    });
  }

  // ── Снегопад ──────────────────────────────────────────────────────────

  grow(seconds: number): void {
    for (const { field } of this.shelves) {
      if (!field.settled) field.grow(seconds, this.balls.hollows(field));
    }
  }

  get grown(): boolean {
    return this.shelves.every(({ field }) => field.settled || field.room === 0);
  }

  fields(): SnowField[] {
    return this.shelves.map(({ field }) => field);
  }
}
