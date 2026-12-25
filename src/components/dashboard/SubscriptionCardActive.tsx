import { SeasonalDecorSlot } from '@/components/seasonal/SeasonalDecorSlot';
import { hasUnknownManagedTraffic } from '@/utils/trafficAccounting';
import ManagedTrafficSummary from '@/components/subscription/ManagedTrafficSummary';
import { uiLocale } from '@/utils/uiLocale';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { UseMutationResult } from '@tanstack/react-query';
import TrafficProgressBar from './TrafficProgressBar';
import Sparkline from './Sparkline';
import DeviceSlots from './DeviceSlots';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { useTheme } from '../../hooks/useTheme';
import { useTrafficZone } from '../../hooks/useTrafficZone';
import { formatTraffic } from '../../utils/formatTraffic';
import { getGlassColors } from '../../utils/glassTheme';
import {
  ArrowsLeftRightIcon,
  CalendarIcon,
  ChatIcon,
  ChevronRightIcon,
  PackageIcon,
  RefreshIcon,
  SparklesIcon,
  SubscriptionIcon,
  WarningIcon,
} from '@/components/icons';
import { needsTariff, planTitle } from '../../utils/legacySubscription';
import {
  CARD_CTA_LABEL,
  subscriptionCardCta,
  tariffSwitchLink,
  type CardCtaAction,
} from '../../utils/subscriptionCta';
import type { Subscription } from '../../types';
import type { SlotDevice } from '../../utils/deviceSlots';

interface SubscriptionCardActiveProps {
  subscription: Subscription;
  trafficData: {
    traffic_used_gb: number;
    traffic_used_percent: number;
    is_unlimited: boolean;
    traffic_accounting_mode?: 'legacy' | 'managed';
    traffic_remaining_gb?: number | null;
    base_traffic_remaining_gb?: number | null;
    next_traffic_refresh_at?: string | null;
  } | null;
  refreshTrafficMutation: UseMutationResult<unknown, unknown, void, unknown>;
  trafficRefreshCooldown: number;
  /** Устройства подписки из панели — каждое занимает слот (приложение на устройстве). */
  devices: SlotDevice[];
}

export default function SubscriptionCardActive({
  subscription,
  trafficData,
  refreshTrafficMutation,
  trafficRefreshCooldown,
  devices,
}: SubscriptionCardActiveProps) {
  const { t } = useTranslation();
  const { isDark } = useTheme();
  const g = getGlassColors(isDark);

  const unknownTraffic = hasUnknownManagedTraffic(subscription, trafficData);
  const usedPercent = trafficData?.traffic_used_percent ?? subscription.traffic_used_percent;
  const usedGb = trafficData?.traffic_used_gb ?? subscription.traffic_used_gb;
  const isUnlimited = trafficData?.is_unlimited ?? subscription.traffic_limit_gb === 0;
  const zone = useTrafficZone(usedPercent);
  const animatedPercent = useAnimatedNumber(usedPercent);

  const formattedDate = new Date(subscription.end_date).toLocaleDateString(uiLocale());
  const daysLeft = subscription.days_left;

  // Главная кнопка — по тому же правилу, что в карточке срока на странице подписки.
  // У активной подписки «Продлить» появляется, только когда до конца ≤ 3 дней:
  // пока далеко, главное действие главной — подключать устройства.
  const cta = subscriptionCardCta(subscription);
  const showCta =
    cta !== null && (cta.action !== 'renew' || subscription.is_limited || daysLeft <= 3);
  // Плитка «Тариф» ведёт туда же, куда «Сменить тариф» на странице подписки.
  const switchLink = tariffSwitchLink(subscription);

  // Sparkline placeholder data (hidden until API provides daily usage)
  const dailyUsage: number[] = [];

  return (
    <SeasonalDecorSlot slot="corner">
      <div
        data-snow-surface=""
        className="glass-card relative overflow-hidden rounded-3xl lg:backdrop-blur-xl"
        style={{
          background: g.cardBg,
          border: subscription.is_trial
            ? '1px solid rgba(var(--color-accent-400), 0.15)'
            : isDark
              ? `1px solid ${g.cardBorder}`
              : `1px solid rgba(${zone.mainVarRaw}, 0.14)`,
          padding: '28px 28px 24px',
          boxShadow: isDark
            ? g.shadow
            : `0 2px 16px rgba(${zone.mainVarRaw}, 0.07), 0 0 0 1px rgba(${zone.mainVarRaw}, 0.03)`,
        }}
      >
        {/* Decorative trial-shimmer border + ambient background glow removed.
          Trial state is conveyed by the badge in the header; ambient glow
          carried no information and ate visual attention. */}

        {/* ─── Header ─── */}
        <div className="mb-7 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {/* Zone indicator */}
            <div className="mb-1 flex items-center gap-2">
              <div
                className="h-2 w-2 rounded-full"
                style={{
                  background: zone.mainVar,
                  transition: 'background 0.6s ease',
                }}
                aria-hidden="true"
              />
              <span
                className="font-mono text-[11px] font-semibold uppercase tracking-widest"
                style={{ color: zone.mainVar, transition: 'color 0.6s ease' }}
              >
                {isUnlimited ? t('dashboard.unlimited') : t(zone.labelKey)}
              </span>
              {subscription.is_trial && (
                <span className="inline-flex items-center gap-1 rounded-md border border-accent-400/25 bg-accent-400/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-accent-400">
                  <SparklesIcon className="h-2.5 w-2.5" />
                  {t('subscription.trialStatus')}
                </span>
              )}
            </div>

            {/* Title */}
            <h2 className="text-lg font-bold tracking-tight text-dark-50">
              {t('dashboard.trafficUsageTitle')}
            </h2>
          </div>

          {/* Big percentage / infinity */}
          <div className="text-right">
            {unknownTraffic ? (
              <span className="text-dark-400">—</span>
            ) : isUnlimited ? (
              <>
                <div
                  className="font-display text-[28px] font-extrabold leading-none tracking-tight"
                  style={{ color: zone.mainVar }}
                >
                  &#8734;
                </div>
                <div className="mt-1 font-mono text-[11px] text-dark-400">
                  {formatTraffic(usedGb)} {t('dashboard.usedSuffix')}
                </div>
              </>
            ) : (
              <>
                <div className="font-display text-[38px] font-extrabold leading-none tracking-tight text-dark-50">
                  {animatedPercent.toFixed(0)}
                  <span className="ml-px text-lg font-medium text-dark-400">%</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-dark-400">
                  {formatTraffic(usedGb)} / {formatTraffic(subscription.traffic_limit_gb)}
                </div>
              </>
            )}
          </div>
        </div>

        {/* ─── Кончился трафик белых списков: VPN работает, поэтому карточка обычная,
          а предупреждение и «Докупить трафик» — сверху (как на странице подписки). ─── */}
        {subscription.is_limited && (
          <div
            data-testid="traffic-limited"
            className="mb-6 rounded-[14px] p-4"
            style={{
              background: 'linear-gradient(135deg, rgba(255,184,0,0.08), rgba(255,184,0,0.03))',
              border: '1px solid rgba(255,184,0,0.2)',
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px]"
                style={{ background: 'rgba(255,184,0,0.12)' }}
              >
                <WarningIcon className="h-4 w-4 text-urgent-400" />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm font-semibold"
                  style={{ color: 'rgb(var(--color-urgent-400))' }}
                >
                  {t('subscription.trafficLimitedTitle')}
                </p>
                <p className="mt-1 text-xs text-dark-400">
                  {t('subscription.trafficLimitedDescription')}
                </p>
              </div>
            </div>
            {!needsTariff(subscription) && (
              <Link
                to={`/subscriptions/${subscription.id}`}
                className="cta-shine cta-shine-late mt-3 inline-flex h-9 w-full items-center justify-center whitespace-nowrap rounded-[10px] border border-accent-500/35 bg-accent-500/10 px-3 text-[13px] font-bold text-accent-400 transition-colors hover:bg-accent-500/15"
              >
                {t('subscription.buyTrafficButton')}
              </Link>
            )}
          </div>
        )}

        {/* ─── Progress Bar ─── */}
        <div className="mb-6">
          {unknownTraffic ? (
            <div className="h-8" aria-hidden="true" />
          ) : (
            <TrafficProgressBar
              usedGb={usedGb}
              limitGb={subscription.traffic_limit_gb}
              percent={usedPercent}
              isUnlimited={isUnlimited}
            />
          )}
          <ManagedTrafficSummary subscription={subscription} refreshed={trafficData} />
        </div>

        {/* ─── Слоты устройств: приложение на устройстве ─── */}
        <DeviceSlots subscription={subscription} devices={devices} />

        {/* ─── Stats row: Tariff + Days Left ─── */}
        {/* Обеим плиткам нужен `min-w-0`: без него минимальная ширина флекс-элемента
          равна ширине неразрывного имени тарифа, и длинное имя («🟡 Компания -
          10 устройств») выпихивало плитку «Осталось» за правый край карточки. */}
        {/* Обе плитки собраны по одному шаблону (макет 11.11.2026): значок с подписью,
          значение, строка снизу. Дата окончания живёт под числом дней, а в «Тарифе»
          снизу «Сменить тариф ›» — плитка ведёт прямо к смене. Где смены нет
          (пробный период, limited), плитка, как раньше, открывает подписку. */}
        <div className="mb-5 flex gap-2.5">
          {/* Tariff badge — clickable. Neutral chrome: the tariff name has
            no traffic-zone semantics, so tinting it by the traffic zone
            (DESIGN.md Status-Hue Lockout) was wrong. */}
          <Link
            to={switchLink ?? `/subscriptions/${subscription.id}`}
            className="flex min-w-0 flex-1 flex-col rounded-[14px] p-3.5 transition-colors max-[359px]:p-3"
            style={{
              background: g.innerBg,
              border: `1px solid ${g.innerBorder}`,
            }}
          >
            <TileHeader
              icon={<PackageIcon className="h-[13px] w-[13px]" />}
              iconBg={g.hoverBg}
              iconColor={g.textSecondary}
            >
              {t('dashboard.tariff')}
            </TileHeader>
            {/* Две строки вместо обрезки в одну: на телефоне плитка шириной ~145px,
              и «🟡 Компания - 10 устройств» превращалось в «🟡 Компани…» —
              пользователь переставал понимать, какой у него тариф. Переносится по
              слогам; разрыв посреди слова остаётся только для слова длиннее строки.
              На 320 px шрифт на пиксель меньше — иначе «Семейны / й комфорт». */}
            <div className="line-clamp-2 min-w-0 hyphens-auto break-words text-base font-bold leading-tight tracking-tight text-dark-50 max-[359px]:text-[15px]">
              {subscription.is_trial ? t('subscription.trialStatus') : planTitle(subscription, t)}
            </div>
            {switchLink && (
              <TileFooter className="flex items-center gap-0.5 text-[13px] font-semibold text-accent-400">
                <span className="max-[359px]:hidden">{t('subscription.switchTariff.title')}</span>
                <span className="min-[360px]:hidden">{t('dashboard.switchTariffShort')}</span>
                <ChevronRightIcon className="h-3.5 w-3.5 shrink-0" />
              </TileFooter>
            )}
          </Link>

          {/* Days remaining */}
          <div
            className="flex min-w-0 flex-1 flex-col rounded-[14px] p-3.5 transition-colors duration-300 max-[359px]:p-3"
            style={{
              background: g.innerBg,
              border:
                daysLeft <= 3
                  ? '1px solid rgba(var(--color-warning-400), 0.2)'
                  : `1px solid ${g.innerBorder}`,
            }}
          >
            <TileHeader
              icon={<CalendarIcon className="h-[13px] w-[13px]" />}
              iconBg={daysLeft <= 3 ? 'rgba(var(--color-warning-400), 0.1)' : g.hoverBg}
              iconColor={daysLeft <= 3 ? 'rgb(var(--color-warning-400))' : g.textSecondary}
            >
              {t('dashboard.remaining')}
            </TileHeader>
            <div className="flex items-baseline gap-1">
              <span
                className="text-[22px] font-bold leading-tight tracking-tight transition-colors duration-300"
                style={{ color: daysLeft <= 3 ? 'rgb(var(--color-warning-400))' : g.text }}
              >
                {daysLeft}
              </span>
              <span className="text-xs font-medium text-dark-400">
                {t('subscription.daysShort')}
              </span>
            </div>
            <TileFooter className="whitespace-nowrap font-mono text-[11px] text-dark-400 max-[359px]:text-[10px]">
              {t('dashboard.validUntil', { date: formattedDate })}
            </TileFooter>
          </div>
        </div>

        {/* ─── Главная кнопка состояния (как в карточке срока на странице подписки) ─── */}
        {showCta && cta && (
          <Link
            to={cta.to}
            className="cta-pulse mb-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-4 text-center text-base font-bold leading-tight text-on-accent transition-colors hover:bg-accent-600 max-[359px]:px-2"
          >
            <CtaIcon
              action={cta.action}
              className="h-[18px] w-[18px] shrink-0 max-[359px]:hidden"
            />
            {t(CARD_CTA_LABEL[cta.action])}
          </Link>
        )}

        {/* ─── Traffic Refresh ─── */}
        <div className="mb-5 flex items-center justify-between px-0.5">
          <button
            onClick={() => refreshTrafficMutation.mutate()}
            disabled={refreshTrafficMutation.isPending || trafficRefreshCooldown > 0}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium text-dark-400 transition-colors hover:bg-dark-50/[0.05] hover:text-dark-50/50 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t('common.refresh')}
          >
            <RefreshIcon
              className={`h-3 w-3 ${refreshTrafficMutation.isPending ? 'animate-spin' : ''}`}
            />
            {trafficRefreshCooldown > 0 ? `${trafficRefreshCooldown}s` : t('common.refresh')}
          </button>
          <Link
            to={`/subscriptions/${subscription.id}`}
            className="text-[11px] font-medium text-accent-400 transition-colors hover:text-accent-300"
          >
            {t('dashboard.viewSubscription')} &rarr;
          </Link>
        </div>

        {/* ─── Sparkline ─── */}
        {dailyUsage.length >= 2 && (
          <div
            className="rounded-[14px] p-3.5 pb-3"
            style={{ background: g.innerBg, border: `1px solid ${g.innerBorder}` }}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-dark-400">
                {t('dashboard.usageLast14Days')}
              </span>
              <span className="font-mono text-[11px] text-dark-400">
                {t('dashboard.maxUsage', { amount: formatTraffic(Math.max(...dailyUsage)) })}
              </span>
            </div>
            <Sparkline data={dailyUsage} width={440} height={44} color={zone.mainVar} />
          </div>
        )}
      </div>
    </SeasonalDecorSlot>
  );
}

/** Верх плитки: значок в плашке и подпись капсом. Значок не сжимается на 320 px. */
function TileHeader({
  icon,
  iconBg,
  iconColor,
  children,
}: {
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-1.5 flex min-w-0 items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-dark-400 max-[359px]:gap-1 max-[359px]:tracking-normal">
      <div
        data-testid="tile-icon"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] transition-colors duration-300"
        style={{ background: iconBg, color: iconColor }}
        aria-hidden="true"
      >
        {icon}
      </div>
      <span className="truncate">{children}</span>
    </div>
  );
}

/** Низ плитки прижат к низу: строки обеих плиток стоят на одной линии. */
function TileFooter({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div data-testid="tile-footer" className={`mt-auto pt-2 ${className}`}>
      {children}
    </div>
  );
}

function CtaIcon({ action, className }: { action: CardCtaAction; className: string }) {
  if (action === 'renew') return <RefreshIcon className={className} />;
  if (action === 'moveToTariff') return <ArrowsLeftRightIcon className={className} />;
  if (action === 'support') return <ChatIcon className={className} />;
  return <SubscriptionIcon className={className} />;
}
