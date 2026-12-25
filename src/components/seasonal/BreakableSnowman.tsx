import { type CSSProperties, useEffect, useRef } from 'react';
import { SNOW_HIT, type SnowHitDetail } from '@/components/snow/snowTarget';
import { Snowman } from './art/winter';
import { hitSnowman, lostParts, useSnowman } from './snowmanState';

/** Снеговик, который от снежков разваливается по частям, а потом собирается обратно. */
export function BreakableSnowman({ style }: { style: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const { phase, damage, way } = useSnowman();

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const onHit = (event: Event) => {
      const { detail } = event as CustomEvent<SnowHitDetail>;
      detail.fell = hitSnowman(detail.mass, detail.way);
      if (detail.fell) return;
      const lean = (degrees: number) => ({ rotate: `${degrees * detail.way}deg` });
      box.animate?.([lean(0), lean(9), lean(-5), lean(2), lean(0)], 420);
    };
    box.addEventListener(SNOW_HIT, onHit);
    return () => box.removeEventListener(SNOW_HIT, onHit);
  }, []);

  return (
    <div
      ref={ref}
      data-snow-target={phase}
      data-lost={lostParts(damage)}
      className="absolute origin-bottom"
      style={damage > 0 ? ({ ...style, '--hit-way': way } as CSSProperties) : style}
    >
      <Snowman />
    </div>
  );
}
