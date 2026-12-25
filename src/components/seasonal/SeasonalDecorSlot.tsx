import type { ComponentType, CSSProperties, ReactNode } from 'react';
import type { DriftKind } from '@/components/snow/seasonalDrift';
import { useSnowPresence } from '@/components/snow/snowPresence';
import { useTheme } from '@/hooks/useTheme';
import type { Season } from '@/theme/appearance';
import { LeafDrift, LeafRow, MapleCluster } from './art/autumn';
import { GardenBed, GardenDaffodil, GardenTulip } from './art/spring';
import { Beach, Palm, Shell, Wave } from './art/summer';
import { SnowCap, SnowFull, Snowman } from './art/winter';
import { BreakableDecor } from './BreakableDecor';
import './seasonalDecor.css';

type Slot = 'corner' | 'connect' | 'renew';
interface DecorPiece {
  Art: ComponentType;
  style: CSSProperties;
  /** Нарисованный сугроб: уступает место живому снегу. */
  snow?: true;
  /** Рассыпается от снежка. */
  breakable?: true;
}

// Positions and sizes from the reference mockup's DECOR table.
const DECOR: Record<Season, Record<Slot, DecorPiece[]>> = {
  winter: {
    corner: [
      {
        Art: SnowCap,
        snow: true,
        style: { left: 10, top: -17, width: 'min(171px,48cqw)', height: 28 },
      },
      {
        Art: Snowman,
        breakable: true,
        style: { right: -2, top: -66, width: 'min(76px,22cqw)', height: 82 },
      },
    ],
    connect: [],
    renew: [{ Art: SnowFull, snow: true, style: { left: 4, right: 4, top: -18, height: 25 } }],
  },
  spring: {
    corner: [
      { Art: GardenBed, style: { right: 0, top: -83, width: 'min(100px,29cqw)', height: 96 } },
    ],
    connect: [{ Art: GardenTulip, style: { right: 3, top: -16, width: 34, height: 42 } }],
    renew: [{ Art: GardenDaffodil, style: { left: -8, top: -20, width: 41, height: 42 } }],
  },
  summer: {
    corner: [
      { Art: Beach, style: { left: 9, top: -17, width: 'min(142px,40cqw)', height: 27 } },
      { Art: Palm, style: { right: -10, top: -47, width: 'min(81px,24cqw)', height: 62 } },
    ],
    connect: [{ Art: Shell, style: { right: 5, top: -24, width: 46, height: 32 } }],
    renew: [{ Art: Wave, style: { left: 4, right: 4, top: -19, height: 29 } }],
  },
  autumn: {
    corner: [
      { Art: MapleCluster, style: { right: -4, top: -44, width: 'min(84px,25cqw)', height: 64 } },
    ],
    connect: [
      { Art: LeafDrift, style: { right: 6, top: -17, width: 'min(198px,56cqw)', height: 30 } },
    ],
    renew: [{ Art: LeafRow, style: { left: 6, top: -13, width: 64, height: 24 } }],
  },
};

/** Where the falling snow piles up instead of the drawn caps above. */
const DRIFT: Partial<Record<Slot, DriftKind>> = { corner: 'left', renew: 'full' };

/** Keep this outside overflow-hidden cards/buttons. The layer never takes up space. */
export function SeasonalDecorSlot({
  slot,
  children,
  off,
}: {
  slot: Slot;
  children: ReactNode;
  off?: boolean;
}) {
  const { season, seasonalActive, isLight } = useTheme();
  const presence = useSnowPresence();
  if (off || !seasonalActive || !season) return children;

  return (
    <div
      className="seasonal-decor-slot"
      data-seasonal-slot={slot}
      data-snow-drift={season === 'winter' ? DRIFT[slot] : undefined}
    >
      {children}
      <div
        aria-hidden="true"
        className={`seasonal-decor-layer pointer-events-none absolute inset-0 z-[6]${isLight ? ' seasonal-decor-day' : ''}`}
      >
        {DECOR[season][slot].map(({ Art, style, snow, breakable }, index) => {
          // The drawn cap waits until it is known that no real snow is coming.
          if (snow && presence !== 'absent') return null;
          // Static list per season/slot; function names are not stable after minification.
          return breakable ? (
            <BreakableDecor key={index} style={style}>
              <Art />
            </BreakableDecor>
          ) : (
            <div key={index} className="absolute" style={style}>
              <Art />
            </div>
          );
        })}
      </div>
    </div>
  );
}
