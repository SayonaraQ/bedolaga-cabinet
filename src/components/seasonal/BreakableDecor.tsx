import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import {
  DOWN_SECONDS,
  RISE_SECONDS,
  SNOW_HIT,
  type SnowHitDetail,
} from '@/components/snow/snowTarget';

type State = 'up' | 'down' | 'rising';

/** Украшение, которое рассыпается от снежка и потом собирается обратно. */
export function BreakableDecor({ style, children }: { style: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>('up');
  const [way, setWay] = useState<SnowHitDetail['way']>(1);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const onHit = (event: Event) => {
      setWay((event as CustomEvent<SnowHitDetail>).detail.way);
      setState('down');
    };
    box.addEventListener(SNOW_HIT, onHit);
    return () => box.removeEventListener(SNOW_HIT, onHit);
  }, []);

  useEffect(() => {
    if (state === 'up') return;
    const [next, seconds]: [State, number] =
      state === 'down' ? ['rising', DOWN_SECONDS] : ['up', RISE_SECONDS];
    const timer = setTimeout(() => setState(next), seconds * 1000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <div
      ref={ref}
      data-snow-target={state}
      className="absolute"
      style={state === 'up' ? style : ({ ...style, '--hit-way': way } as CSSProperties)}
    >
      {children}
    </div>
  );
}
