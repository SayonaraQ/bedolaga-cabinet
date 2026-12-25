import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PiTicket } from 'react-icons/pi';
import { balanceApi } from '@/api/balance';
import { type SnowmanPrize as Prize, type SnowmanStatus, snowmanApi } from '@/api/snowman';
import { Button } from '@/components/primitives/Button';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { rebuildAt, rebuildSnowman, rebuildSoon, useSnowman } from './snowmanState';

const STATUS_KEY = ['snowman'] as const;
/** Окно открывается, когда снеговик уже рассыпался и промокод показался. */
const OPEN_AFTER_MS = 1100;

/**
 * Промокод из снеговика: розыгрыш, когда он рассыпался, срок до новой попытки над
 * кучкой и билет рядом, пока выигрыш не активирован. Жребий бросает бот; без него
 * (розыгрыш выключен, уже выиграно, нет связи) снеговик просто скоро собирается.
 */
export function SnowmanPrize() {
  const queryClient = useQueryClient();
  const { phase, nextAt } = useSnowman();
  const [won, setWon] = useState<Prize | null>(null);
  const { data: status } = useQuery({
    queryKey: STATUS_KEY,
    queryFn: snowmanApi.getStatus,
    staleTime: 60_000,
    retry: false,
  });
  const { mutate: smash } = useMutation({
    mutationFn: snowmanApi.smash,
    onSuccess: (result: SnowmanStatus) => {
      queryClient.setQueryData(STATUS_KEY, result);
      if (result.next_at) return;
      rebuildSoon();
      if (result.won) setTimeout(() => setWon(result.prize), OPEN_AFTER_MS);
    },
    onError: rebuildSoon,
  });

  const waitsUntil = status?.active && status.next_at ? Date.parse(status.next_at) : null;
  useEffect(() => {
    if (waitsUntil !== null && waitsUntil > Date.now()) rebuildAt(waitsUntil);
    // Срок сняли или вошёл другой человек.
    else if (status && useSnowman.getState().nextAt !== null) rebuildSnowman();
  }, [waitsUntil, status]);

  const onFall = useEffectEvent(() => {
    if (useSnowman.getState().nextAt !== null) return;
    if (status?.active) smash();
    else rebuildSoon();
  });
  useEffect(() => {
    if (phase === 'down') onFall();
  }, [phase]);

  const prize = status?.prize;
  return (
    <>
      {phase === 'down' && nextAt !== null && <Countdown until={nextAt} />}
      {prize && <Ticket percent={prize.discount_percent} onOpen={() => setWon(prize)} />}
      {won && <PrizeWindow prize={won} onClose={() => setWon(null)} />}
    </>
  );
}

function Countdown({ until }: { until: number }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
      // Телефон спал, и таймер снеговика проспал вместе с ним.
      if (Date.now() > until) rebuildSnowman();
    }, 10_000);
    return () => clearInterval(tick);
  }, [until]);

  const minutes = Math.max(1, Math.floor((until - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  const time = t(hours > 0 ? 'snowman.hours' : 'snowman.minutes', {
    hours,
    minutes: minutes % 60,
  });
  return (
    <p className="pointer-events-none absolute right-1 bottom-full z-[6] mb-4 text-right text-xs leading-4 text-dark-400">
      {t('snowman.empty')}
      <br />
      {t('snowman.rebuildIn', { time })}
    </p>
  );
}

function Ticket({ percent, onOpen }: { percent: number; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('snowman.ticket', { percent })}
      className="snowman-ticket absolute right-[min(84px,24cqw)] bottom-full z-[7] mb-3 flex min-h-9 items-center gap-1.5 rounded-xl bg-accent-500 px-3 text-sm font-semibold text-on-accent shadow-lg"
    >
      <PiTicket className="h-4 w-4" aria-hidden />−{percent}%
    </button>
  );
}

function PrizeWindow({ prize, onClose }: { prize: Prize; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const activate = useMutation({
    mutationFn: async () => {
      const result = await balanceApi.activatePromocode(prize.code);
      if (!result.success) throw new Error(result.error);
    },
    // Скидка меняет цены на всех страницах. Окно их обновления не ждёт.
    onSuccess: () => void queryClient.invalidateQueries(),
  });
  const date = new Date(prize.last_day).toLocaleDateString(i18n.language, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  return (
    <ResponsiveSheet isOpen onClose={onClose} title={t('snowman.title')}>
      <div className="flex flex-col gap-4 px-5 pt-4 pb-5 text-center">
        <p className="text-5xl font-bold text-accent-400">−{prize.discount_percent}%</p>
        <p className="text-sm text-dark-300" role="status">
          {activate.isSuccess ? t('snowman.activated', { date }) : t('snowman.text', { date })}
        </p>
        {!activate.isSuccess && (
          <p className="rounded-xl border border-dashed border-dark-600 p-3 font-mono text-dark-100 select-all">
            {prize.code}
          </p>
        )}
        {activate.isError && (
          <p className="text-sm text-error-400" role="alert">
            {t('snowman.failed')}
          </p>
        )}
        {activate.isSuccess ? (
          <Button onClick={onClose}>{t('snowman.done')}</Button>
        ) : (
          <>
            <Button onClick={() => activate.mutate()} loading={activate.isPending}>
              {t('balance.promocode.activate')}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {t('snowman.later')}
            </Button>
          </>
        )}
      </div>
    </ResponsiveSheet>
  );
}
