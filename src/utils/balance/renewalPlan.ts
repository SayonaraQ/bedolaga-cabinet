import type { PaymentMethod, RenewalOption, Subscription } from '../../types';
import { periodLabel, renewalShortfallKopeks, sortRenewalOptions } from '../renew/renewPlan';

export function pickAutopayOption(
  options: RenewalOption[],
  autopayPeriodDays?: number | null,
): RenewalOption | null {
  if (options.length === 0) return null;

  // Как и бот, при отсутствии настроенного периода выбираем самый короткий.
  const selected =
    options.find((option) => option.period_days === autopayPeriodDays) ??
    options.reduce((shortest, option) =>
      option.period_days < shortest.period_days ? option : shortest,
    );

  return selected.price_kopeks > 0 ? selected : null;
}

export function simulateAutopayCoverage(
  options: RenewalOption[],
  chosen: RenewalOption,
  balanceKopeks: number,
): { coveredDays: number; firstCharge: RenewalOption | null; minimumKopeks: number } {
  const candidates = [
    chosen,
    ...options.filter((option) => option.period_days < chosen.period_days),
  ]
    .filter((option) => option.price_kopeks > 0)
    .sort((left, right) => right.period_days - left.period_days);
  const minimumKopeks = candidates.reduce(
    (minimum, option) => Math.min(minimum, option.price_kopeks),
    Infinity,
  );

  let remainingKopeks = balanceKopeks;
  let coveredDays = 0;
  let firstCharge: RenewalOption | null = null;
  for (let renewal = 0; renewal < 1000; renewal++) {
    const charge = candidates.find((option) => option.price_kopeks <= remainingKopeks);
    if (!charge) break;

    firstCharge ??= charge;
    coveredDays += charge.period_days;
    remainingKopeks -= charge.price_kopeks;
  }

  return { coveredDays, firstCharge, minimumKopeks };
}

export type RenewalPlan = {
  kind: 'enough' | 'short' | 'expired';
  tariffName: string | null;
  extraDevices: number;
  periodDays: number;
  priceKopeks: number;
  coveredDays: number;
  nextChargeKopeks: number;
  shortfallKopeks: number;
  autopayEnabled: boolean;
  endDate: Date;
  chargeDate: Date;
  chargeDatePassed: boolean;
  subscriptionId: number;
};

export function buildRenewalPlan(input: {
  subscription: Subscription | null;
  options: RenewalOption[] | undefined;
  balanceKopeks: number;
  now: Date;
}): RenewalPlan | null {
  const { subscription, options, balanceKopeks, now } = input;
  if (!subscription || subscription.is_trial || subscription.is_daily || !options?.length) {
    return null;
  }

  const option = pickAutopayOption(options, subscription.autopay_period_days);
  if (!option) return null;

  const extraDevices = option.extra_devices ?? 0;
  const priceKopeks = option.price_kopeks;
  const expired = subscription.is_expired || subscription.status === 'expired';
  const { coveredDays, firstCharge, minimumKopeks } = simulateAutopayCoverage(
    options,
    option,
    balanceKopeks,
  );
  const endDate = new Date(subscription.end_date);
  const chargeDate = new Date(endDate.getTime() - 86400000 * subscription.autopay_days_before);

  return {
    kind: expired ? 'expired' : coveredDays > 0 ? 'enough' : 'short',
    tariffName: subscription.tariff_name ?? null,
    extraDevices: Number.isInteger(extraDevices) && extraDevices >= 0 ? extraDevices : 0,
    periodDays: option.period_days,
    priceKopeks,
    coveredDays,
    nextChargeKopeks: firstCharge?.price_kopeks ?? priceKopeks,
    shortfallKopeks: expired
      ? renewalShortfallKopeks(priceKopeks, balanceKopeks)
      : coveredDays > 0
        ? 0
        : renewalShortfallKopeks(minimumKopeks, balanceKopeks),
    autopayEnabled: subscription.autopay_enabled,
    endDate,
    chargeDate,
    chargeDatePassed: chargeDate.getTime() <= now.getTime(),
    subscriptionId: subscription.id,
  };
}

export type QuickTopUp = {
  amountKopeks: number;
  periodDays: number | null;
  labelKey: 'months' | 'days' | 'plain';
  count: number;
};

export function buildQuickTopUps(
  plan: RenewalPlan | null,
  options: RenewalOption[] | undefined,
  method: Pick<PaymentMethod, 'min_amount_kopeks' | 'max_amount_kopeks' | 'quick_amounts'>,
): { items: QuickTopUp[]; defaultIndex: number } {
  let items: QuickTopUp[];
  let defaultIndex: number;
  const pricedOptions = options?.filter((option) => option.price_kopeks > 0) ?? [];

  if (plan && pricedOptions.length > 0) {
    items = sortRenewalOptions(pricedOptions)
      .slice(0, 4)
      .map(({ period_days, price_kopeks }) => {
        const { unit, count } = periodLabel(period_days);
        return { amountKopeks: price_kopeks, periodDays: period_days, labelKey: unit, count };
      });
    defaultIndex = Math.max(
      0,
      items.findIndex((item) => item.periodDays === plan.periodDays),
    );
  } else {
    items = (method.quick_amounts ?? [10000, 30000, 50000, 100000]).map((amountKopeks) => ({
      amountKopeks,
      periodDays: null,
      labelKey: 'plain',
      count: 0,
    }));
    defaultIndex = 1;
  }

  const defaultItem = items[defaultIndex];
  const filteredItems = items.filter(
    ({ amountKopeks }) =>
      amountKopeks >= method.min_amount_kopeks && amountKopeks <= method.max_amount_kopeks,
  );

  return {
    items: filteredItems,
    defaultIndex: filteredItems.length === 0 ? -1 : Math.max(0, filteredItems.indexOf(defaultItem)),
  };
}
