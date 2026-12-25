import { lazy, Suspense, useEffect } from 'react';

import { useBackgroundActive } from '@/components/backgrounds/BackgroundHost';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { useSnowEnabled } from '@/hooks/useSnowEnabled';
import { setSnowPresence } from './snowPresence';

// Не lazyWithRetry: украшение не стоит ни перезагрузки страницы, ни экрана ошибки.
const SnowLayer = lazy(() => import('./SnowLayer').catch(() => ({ default: NoSnow })));

/** Слой не загрузился: снега не будет, об этом надо сказать зимней теме. */
function NoSnow() {
  useEffect(() => setSnowPresence('absent'), []);
  return null;
}

/**
 * Снег поверх любого фона. Как и BackgroundHost, живёт в App над <Routes>:
 * AppShell перемонтируется на каждом переходе, и снег начинался бы заново.
 */
export function SnowHost() {
  const active = useBackgroundActive();
  const reducedMotion = usePrefersReducedMotion();
  const enabled = useSnowEnabled({ enabled: active && !reducedMotion });

  const refused = active && (reducedMotion || enabled === false);
  useEffect(() => {
    if (refused) setSnowPresence('absent');
  }, [refused]);

  if (!active || reducedMotion || !enabled) return null;
  return (
    <Suspense fallback={null}>
      <SnowLayer />
    </Suspense>
  );
}
