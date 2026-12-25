import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { useTheme } from '@/hooks/useTheme';
import './winterGarland.css';

const COLORS = ['#22d3ee', '#c084fc', '#ff7ab8', '#ffd166'];
const WIRE = '#3f6f63';
const SOCKET = '#4d6d66';
/** Примерная ширина одного провисания: подгоняется, чтобы уместилось целое число. */
const SWAG = 104;
const SAG = 10;
const BULBS_PER_SWAG = 4;
/** Период мигания, как в winterGarland.css. */
const PERIOD_SECONDS = 3.6;
/** Патрон в начале координат, лампа свисает вниз. */
const BULB = 'M0 3.2C3.9 4.8 4.6 10 0 14C-4.6 10 -3.9 4.8 0 3.2Z';

function hang(width: number) {
  const count = Math.max(2, Math.round(width / SWAG));
  const step = width / count;
  const bulbs = Array.from({ length: count * BULBS_PER_SWAG }, (_, i) => {
    const t = ((i % BULBS_PER_SWAG) + 0.5) / BULBS_PER_SWAG;
    const x = (Math.floor(i / BULBS_PER_SWAG) + t) * step;
    const slope = Math.atan((4 * SAG * (1 - 2 * t)) / step) * (180 / Math.PI);
    return {
      transform: `translate(${x.toFixed(1)} ${(4 * SAG * t * (1 - t)).toFixed(1)}) rotate(${(-slope * 0.45).toFixed(1)})`,
      color: i % COLORS.length,
    };
  });
  let wire = 'M0 0';
  for (let i = 0; i < count; i++) wire += `Q${(i + 0.5) * step} ${2 * SAG} ${(i + 1) * step} 0`;
  return { bulbs, wire };
}

/**
 * Гирлянда под шапкой в зимней теме. Не внутри шапки: у той размытый фон, и каждое
 * мигание заставляло бы пересчитывать размытие. Меню шапки (z-40) её закрывает.
 */
export function WinterGarland({ headerHeight }: { headerHeight: string }) {
  const { season, seasonalActive } = useTheme();
  const shown = seasonalActive && season === 'winter';
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // AppShell перемонтируется на каждой странице: отсчёт от начала сессии не даёт миганию сбиться.
  const [startedAt] = useState(() => performance.now() / 1000);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!shown || !box) return;
    const read = () => setWidth(Math.round(box.getBoundingClientRect().width));
    read();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(read);
    observer.observe(box);
    return () => observer.disconnect();
  }, [shown]);

  if (!shown) return null;
  const { bulbs, wire } = hang(width);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-winter-garland=""
      className="winter-garland pointer-events-none fixed inset-x-0 z-[39] h-0 lg:!top-14 print:hidden"
      style={{ top: headerHeight }}
    >
      {width > 0 && (
        <>
          <svg width={width} height="1">
            <path d={wire} fill="none" stroke={WIRE} strokeWidth="1.4" />
            {bulbs.map(({ transform, color }) => (
              <g key={transform} transform={transform}>
                <path d={BULB} fill={COLORS[color]} opacity=".45" />
                <path d="M-1.9 -.4h3.8v4h-3.8z" fill={SOCKET} />
              </g>
            ))}
          </svg>
          {/* Каждый цвет — свой слой: мигает прозрачностью, без перерисовки. */}
          {COLORS.map((fill, group) => (
            <svg
              key={fill}
              width={width}
              height="1"
              className="winter-garland-lit"
              style={
                {
                  '--garland-delay': `${(-startedAt - (group * PERIOD_SECONDS) / COLORS.length).toFixed(2)}s`,
                } as CSSProperties
              }
            >
              {bulbs.map(({ transform, color }) =>
                color === group ? (
                  <g key={transform} transform={transform} fill={fill}>
                    <circle cy="9" r="15" className="winter-garland-glow" opacity=".13" />
                    <circle cy="9" r="9.5" className="winter-garland-glow" opacity=".22" />
                    <path d={BULB} />
                    <ellipse cx="-1.2" cy="7.6" rx="1" ry="2.1" fill="#fff" opacity=".85" />
                  </g>
                ) : null,
              )}
            </svg>
          ))}
        </>
      )}
    </div>
  );
}
