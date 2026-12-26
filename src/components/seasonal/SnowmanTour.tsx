import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { PiHandPointingFill } from 'react-icons/pi';
import { useOnboarding } from '@/components/Onboarding';
import { useSnowPlayable, useSnowPresence } from '@/components/snow/snowPresence';
import { SNOW_HIT } from '@/components/snow/snowTarget';
import { STORAGE_KEYS } from '@/config/constants';
import { useSnowmanStatus } from '@/hooks/useSnowmanStatus';
import { useTheme } from '@/hooks/useTheme';
import { seasonFor } from '@/theme/appearance';
import { safeLocal } from '@/utils/safeStorage';
import './snowmanTour.css';

/** Страница успевает показаться, снег — лечь. */
const OPEN_AFTER_MS = 900;
const MEASURE_EVERY_MS = 200;
/** Столько ждём снеговика после включения зимы. */
const LOST_AFTER_MS = 4000;
const LEAVE_MS = 300;
/** Палец отпустил снег — нарисованный через столько показывает снова. */
const SHOW_AGAIN_MS = 2500;
const WIDTH = 320;
const EDGE = 16;

/**
 * Подсказка к снеговику: включить зиму, скатать снежок, бросить. Показывается на
 * устройстве один раз и только тому, кому за снеговика сейчас может выпасть промокод.
 *
 * `ready` — на странице есть карточка, на которой стоит снеговик.
 */
export function SnowmanTour({ ready }: { ready: boolean }) {
  const { seasonalAvailable } = useTheme();
  const presence = useSnowPresence();
  const playable = useSnowPlayable();
  const { isCompleted } = useOnboarding();
  // Новичок сначала проходит обучение кабинету, а эту подсказку видит в следующий заход.
  const [greeted] = useState(isCompleted);
  const [seen, setSeen] = useState(() => safeLocal.getItem(STORAGE_KEYS.SNOWMAN_TOUR) === 'seen');
  const [open, setOpen] = useState(false);

  const fits =
    ready &&
    greeted &&
    !seen &&
    seasonalAvailable &&
    presence === 'drawn' &&
    playable &&
    seasonFor(new Date()) === 'winter';
  const status = useSnowmanStatus({ enabled: fits });
  const canWin = fits && !!status?.active && !status.next_at && !status.prize;

  useEffect(() => {
    if (!canWin || open) return;
    const timer = setTimeout(() => setOpen(true), OPEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [canWin, open]);

  const finish = useCallback((done: boolean) => {
    if (done) safeLocal.setItem(STORAGE_KEYS.SNOWMAN_TOUR, 'seen');
    setSeen(true);
  }, []);

  // Устройство не потянуло снег уже при открытой подсказке: играть не во что,
  // и в следующий заход она мелькнула бы так же.
  useEffect(() => {
    if (open && !playable) finish(true);
  }, [open, playable, finish]);

  if (!open || seen) return null;
  return <Tour onClose={finish} />;
}

interface Hole {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Верх карточки, на котором лежит снег. */
  line: number;
}

const visible = (selector: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.getClientRects().length);

function measure(winter: boolean): Hole | null {
  if (!winter) {
    const button = visible('[data-tour="winter"]')?.getBoundingClientRect();
    if (!button) return null;
    const { left, top, width, height } = button;
    return { left: left - 8, top: top - 8, width: width + 16, height: height + 16, line: top };
  }
  const card = visible('[data-seasonal-slot="corner"]');
  const snowman = card?.querySelector('[data-snow-target]')?.getBoundingClientRect();
  if (!card || !snowman) return null;
  const { left, top, width } = card.getBoundingClientRect();
  const above = snowman.top - 56;
  return { left: left - 6, top: above, width: width + 12, height: top + 24 - above, line: top };
}

const sameHole = (a: Hole | null, b: Hole | null) =>
  a === b || (!!a && !!b && (Object.keys(a) as Array<keyof Hole>).every((k) => a[k] === b[k]));

/** Где сейчас то, что подсвечиваем: шапка и карточка двигаются, пока страница догружается. */
function useHole(winter: boolean, onLost: () => void): Hole | null {
  const [hole, setHole] = useState<Hole | null>(null);
  const lost = useRef(onLost);
  lost.current = onLost;
  useEffect(() => {
    let missingSince = Date.now();
    const update = () => {
      const next = measure(winter);
      if (next) missingSince = Date.now();
      else if (Date.now() - missingSince > LOST_AFTER_MS) lost.current();
      if (next) setHole((old) => (sameHole(old, next) ? old : next));
    };
    update();
    const timer = setInterval(update, MEASURE_EVERY_MS);
    window.addEventListener('scroll', update, { capture: true, passive: true });
    window.addEventListener('resize', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('resize', update);
    };
  }, [winter]);
  return hole;
}

function Tour({ onClose }: { onClose: (done: boolean) => void }) {
  const { t } = useTranslation();
  const { seasonalActive: winter, toggleSeasonal } = useTheme();
  const [steps] = useState(winter ? 1 : 2);
  const [leaving, setLeaving] = useState(false);
  const [mouse] = useState(() => !window.matchMedia?.('(pointer: coarse)').matches);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Карточка пропала: подсказка уходит, но не считается показанной.
  const hole = useHole(winter, () => close.current(false));

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => close.current(true), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setLeaving(true);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shown = hole !== null;
  useEffect(() => {
    if (shown) box.current?.focus({ preventScroll: true });
  }, [shown]);

  useEffect(() => {
    if (!winter) return;
    // Попал — понял. Событие не всплывает, поэтому ловим его на спуске.
    const onHit = () => setLeaving(true);
    document.addEventListener(SNOW_HIT, onHit, true);
    const snowman = visible('[data-snow-target]')?.getBoundingClientRect();
    if (snowman && (snowman.top < 90 || snowman.bottom > window.innerHeight * 0.55)) {
      window.scrollBy({ top: snowman.top - window.innerHeight * 0.25, behavior: 'smooth' });
    }
    return () => document.removeEventListener(SNOW_HIT, onHit, true);
  }, [winter]);

  if (!hole) return null;

  const right = hole.left + hole.width;
  const bottom = hole.top + hole.height;
  const center = hole.left + hole.width / 2;
  const width = Math.min(WIDTH, window.innerWidth - EDGE * 2);
  const left = Math.max(EDGE, Math.min(center - width / 2, window.innerWidth - width - EDGE));
  const step = winter ? 'play' : 'winter';

  return createPortal(
    <div className={`snowman-tour${leaving ? ' snowman-tour-leaves' : ''}`}>
      {/* Страница под затемнением не нажимается, а в вырезе работает по-настоящему. */}
      <div
        className="snowman-tour-guard"
        style={{
          clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${hole.left}px ${hole.top}px, ${hole.left}px ${bottom}px, ${right}px ${bottom}px, ${right}px ${hole.top}px, ${hole.left}px ${hole.top}px)`,
        }}
      />
      <div
        className="snowman-tour-hole"
        data-step={step}
        style={{ left: hole.left, top: hole.top, width: hole.width, height: hole.height }}
      />
      {winter && <Gesture hole={hole} />}
      <div
        ref={box}
        role="dialog"
        tabIndex={-1}
        aria-labelledby="snowman-tour-title"
        aria-describedby="snowman-tour-text"
        className="onboarding-tooltip tooltip-bottom outline-none"
        style={
          {
            left,
            width,
            top: `min(${bottom + 16}px, calc(100dvh - 220px))`,
            '--arrow-x': `${Math.max(20, Math.min(center - left, width - 20))}px`,
          } as CSSProperties
        }
      >
        {steps > 1 && (
          <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
            <i
              className={`h-1 rounded-full ${winter ? 'w-2 bg-accent-500/50' : 'w-6 bg-accent-500'}`}
            />
            <i className={`h-1 rounded-full ${winter ? 'w-6 bg-accent-500' : 'w-2 bg-dark-700'}`} />
          </div>
        )}
        <h3 id="snowman-tour-title" className="mb-2 text-lg font-semibold text-dark-50">
          {t(`snowman.tour.${step}Title`)}
        </h3>
        <p id="snowman-tour-text" className="mb-5 text-sm text-dark-400">
          {winter
            ? t(mouse ? 'snowman.tour.playMouse' : 'snowman.tour.playTouch')
            : t('snowman.tour.winterText')}
        </p>
        <div className="flex items-center justify-between gap-2">
          {winter ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={() => setLeaving(true)}
              className="min-h-9 text-sm text-dark-500 transition-colors hover:text-dark-300"
            >
              {t('onboarding.skip')}
            </button>
          )}
          <button
            type="button"
            onClick={() => (winter ? setLeaving(true) : toggleSeasonal())}
            className="btn-primary px-4 py-1.5 text-sm"
          >
            {t(winter ? 'snowman.tour.gotIt' : 'snowman.tour.turnOn')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Нарисованная рука показывает бросок, пока человек не взялся за снег сам. */
function Gesture({ hole }: { hole: Hole }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const press = () => {
      clearTimeout(timer);
      setBusy(true);
    };
    const release = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setBusy(false), SHOW_AGAIN_MS);
    };
    // pointercancel приходит, как только браузер отдал касание странице; touchend — всегда.
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('touchend', release, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('touchend', release, true);
    };
  }, []);
  if (busy) return null;

  // На широком экране показываем у снеговика, а не через всю карточку.
  const run = Math.min(hole.width * 0.38, 190);
  const from = Math.max(hole.width * 0.14, hole.width - 100 - run * 2.1);
  return (
    <div
      aria-hidden="true"
      className="snowman-tour-gesture"
      style={
        {
          left: hole.left + from,
          top: hole.line - 6,
          '--run': `${run}px`,
          '--fly': `${hole.width - 48 - from}px`,
        } as CSSProperties
      }
    >
      <i className="snowman-tour-ball" />
      <PiHandPointingFill className="snowman-tour-hand" />
    </div>
  );
}
