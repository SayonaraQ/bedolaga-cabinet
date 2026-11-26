import { useQuery } from '@tanstack/react-query';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { pollsApi } from '@/api/polls';
import { pollRewardDecimals } from '@/utils/pollReward';
import { Card } from '@/components/data-display/Card';
import { CheckIcon, ClipboardIcon } from '@/components/icons';
import { NavUnreadDot } from '@/components/layout/AppShell/NavUnreadDot';
import { staggerItem } from '@/components/motion/transitions';
import { useCurrency } from '@/hooks/useCurrency';
import { cn } from '@/lib/utils';

export function PollsCard(): JSX.Element | null {
  const { t } = useTranslation();
  const { formatWithCurrency } = useCurrency();
  const { data: polls, isSuccess } = useQuery({
    queryKey: ['polls'],
    queryFn: pollsApi.getPolls,
  });

  if (!isSuccess || polls.length === 0) return null;

  const unfinished = polls.filter((poll) => !poll.is_completed);
  // API возвращает опросы в порядке от новых к старым.
  const latest = unfinished[0];
  const reward = latest?.reward_amount;

  return (
    <Card
      variants={staggerItem}
      className={cn(
        'flex flex-wrap items-center gap-4',
        latest &&
          'border-accent-500/50 shadow-[0_0_24px_rgba(var(--color-accent-500),0.16)] dark:border-accent-500/50',
      )}
    >
      <div className="flex min-w-0 flex-1 basis-52 items-start gap-3">
        <div
          className={cn(
            'relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl',
            latest ? 'bg-accent-500/15 text-accent-400' : 'bg-dark-800 text-dark-400',
          )}
        >
          {latest ? (
            <>
              <ClipboardIcon className="h-6 w-6" />
              <NavUnreadDot className="right-1 top-1" label={t('nav.pollsUnread')} />
            </>
          ) : (
            <CheckIcon className="h-6 w-6" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="text-lg font-semibold text-dark-100">{t('profile.polls.title')}</h2>
            {latest && (
              <span className="rounded-full bg-error-500/15 px-2 py-0.5 text-xs font-medium text-error-300">
                {t('profile.polls.new', { count: unfinished.length })}
              </span>
            )}
          </div>
          {latest ? (
            <>
              <p className="mt-1 break-words text-sm font-medium text-dark-100">«{latest.title}»</p>
              <p className="mt-1 text-xs text-dark-400">
                {t('polls.questions', { count: latest.total_questions })}
                {reward != null && reward > 0 && (
                  <>
                    {' · '}
                    {t('profile.polls.reward', {
                      amount: formatWithCurrency(reward, pollRewardDecimals(reward)),
                    })}
                  </>
                )}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-dark-400">
              {t('profile.polls.noNew', { count: polls.length })}
            </p>
          )}
        </div>
      </div>
      {latest ? (
        <Link to={`/polls?open=${latest.response_id}`} className="btn-primary min-h-[44px]">
          {t('profile.polls.take')}
        </Link>
      ) : (
        <Link to="/polls" className="btn-secondary min-h-[44px]">
          {t('profile.polls.history')}
        </Link>
      )}
    </Card>
  );
}
