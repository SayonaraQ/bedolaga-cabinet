import { describe, expect, it } from 'vitest';
import type { PaymentMethod, RenewalOption, Subscription } from '../../types';
import {
  buildQuickTopUps,
  buildRenewalPlan,
  pickAutopayOption,
  simulateAutopayCoverage,
} from './renewalPlan';

function option(periodDays: number, priceKopeks: number): RenewalOption {
  return {
    period_days: periodDays,
    price_kopeks: priceKopeks,
    price_rubles: priceKopeks / 100,
    discount_percent: 0,
    original_price_kopeks: null,
  };
}

const options = [option(30, 30000), option(60, 58000), option(90, 85000)];
const now = new Date('2026-11-05T12:00:00Z');
const method: Pick<PaymentMethod, 'min_amount_kopeks' | 'max_amount_kopeks' | 'quick_amounts'> = {
  min_amount_kopeks: 1000,
  max_amount_kopeks: 1000000,
};

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 42,
    status: 'active',
    is_trial: false,
    is_daily: false,
    start_date: '2026-10-29T00:00:00Z',
    end_date: '2026-11-28T00:00:00Z',
    days_left: 22,
    hours_left: 12,
    minutes_left: 0,
    time_left_display: '22 дня',
    traffic_limit_gb: 100,
    traffic_used_gb: 0,
    traffic_used_percent: 0,
    device_limit: 3,
    connected_squads: [],
    servers: [],
    autopay_enabled: true,
    autopay_days_before: 3,
    subscription_url: null,
    hide_subscription_link: false,
    is_active: true,
    is_expired: false,
    is_limited: false,
    tariff_name: 'Уверенный стандарт',
    ...overrides,
  };
}

function plan(balanceKopeks: number, overrides: Partial<Subscription> = {}) {
  return buildRenewalPlan({ subscription: subscription(overrides), options, balanceKopeks, now });
}

describe('pickAutopayOption', () => {
  it.each([undefined, null, 45])('выбирает минимальный период при настройке %s', (periodDays) => {
    expect(pickAutopayOption(options, periodDays)).toBe(options[0]);
  });

  it('выбирает настроенный период из опций', () => {
    expect(pickAutopayOption(options, 60)).toBe(options[1]);
  });

  it('находит минимальный период независимо от порядка, не меняя опции', () => {
    const unsorted = [options[2], options[0], options[1]];

    expect(pickAutopayOption(unsorted)).toBe(options[0]);
    expect(unsorted).toEqual([options[2], options[0], options[1]]);
  });

  it('возвращает null для пустых опций', () => {
    expect(pickAutopayOption([])).toBeNull();
  });

  it.each([0, -100])('возвращает null при выбранной цене %i', (priceKopeks) => {
    expect(pickAutopayOption([option(30, priceKopeks), options[1]])).toBeNull();
    expect(pickAutopayOption([options[0], option(60, priceKopeks)], 60)).toBeNull();
  });

  it('не отбрасывает выбранный период из-за нулевой цены другой опции', () => {
    expect(pickAutopayOption([option(30, 0), options[1]], 60)).toBe(options[1]);
  });
});

describe('simulateAutopayCoverage', () => {
  it.each([
    [0, 102904, 90, options[0]],
    [2, 85000, 90, options[2]],
    [2, 115000, 120, options[2]],
    [2, 60000, 60, options[1]],
    [2, 29999, 0, null],
    [1, 200000, 180, options[1]],
  ])(
    'считает покрытие для варианта %i и баланса %i',
    (chosenIndex, balanceKopeks, coveredDays, firstCharge) => {
      expect(simulateAutopayCoverage(options, options[chosenIndex], balanceKopeks)).toEqual({
        coveredDays,
        firstCharge,
        minimumKopeks: 30000,
      });
    },
  );

  it('выбирает самый длинный доступный срок независимо от порядка опций', () => {
    const cheaper60Days = option(60, 20000);
    const unsorted = [option(120, 5000), options[0], option(90, 10000), cheaper60Days];

    expect(simulateAutopayCoverage(unsorted, options[2], 50000)).toEqual({
      coveredDays: 120,
      firstCharge: cheaper60Days,
      minimumKopeks: 20000,
    });
    expect(unsorted.map((option) => option.period_days)).toEqual([120, 30, 90, 60]);
  });

  it('игнорирует бесплатные и отрицательные цены коротких сроков', () => {
    expect(
      simulateAutopayCoverage([option(60, 0), option(45, -100), ...options], options[2], 40000),
    ).toEqual({ coveredDays: 30, firstCharge: options[0], minimumKopeks: 30000 });
  });

  it('останавливается после 1000 продлений', () => {
    expect(simulateAutopayCoverage(options, options[0], 30000 * 1001)).toEqual({
      coveredDays: 30000,
      firstCharge: options[0],
      minimumKopeks: 30000,
    });
  });
});

describe('buildRenewalPlan', () => {
  it('считает доступные продления и дату списания при достаточном балансе', () => {
    expect(plan(102904)).toEqual({
      kind: 'enough',
      tariffName: 'Уверенный стандарт',
      extraDevices: 0,
      periodDays: 30,
      priceKopeks: 30000,
      coveredDays: 90,
      nextChargeKopeks: 30000,
      shortfallKopeks: 0,
      autopayEnabled: true,
      endDate: new Date('2026-11-28T00:00:00Z'),
      chargeDate: new Date('2026-11-25T00:00:00Z'),
      chargeDatePassed: false,
      subscriptionId: 42,
    });
  });

  it('берёт дополнительные устройства и полную цену из выбранной опции', () => {
    expect(
      buildRenewalPlan({
        subscription: subscription(),
        options: [
          { ...option(30, 45000), extra_devices: 1 },
          { ...option(60, 88000), extra_devices: 2 },
        ],
        balanceKopeks: 102904,
        now,
      }),
    ).toMatchObject({ extraDevices: 1, priceKopeks: 45000 });
  });

  it('считает дополнительные устройства отсутствующими у старого бота', () => {
    expect(plan(102904)).toMatchObject({ extraDevices: 0 });
  });

  it.each([-1, 1.5])('сбрасывает недопустимое число дополнительных устройств %s', (count) => {
    expect(
      buildRenewalPlan({
        subscription: subscription(),
        options: [{ ...option(30, 45000), extra_devices: count }],
        balanceKopeks: 102904,
        now,
      }),
    ).toMatchObject({ extraDevices: 0, priceKopeks: 45000 });
  });

  it('округляет нехватку 179,50 рубля вверх до 180 рублей', () => {
    expect(plan(12050)).toMatchObject({
      kind: 'short',
      coveredDays: 0,
      shortfallKopeks: 18000,
    });
  });

  it('при балансе ровно в цену продления считает средства достаточными', () => {
    expect(plan(30000)).toMatchObject({
      kind: 'enough',
      coveredDays: 30,
      shortfallKopeks: 0,
    });
  });

  it('сохраняет нехватку в целых рублях без дополнительного округления', () => {
    expect(plan(29500)).toMatchObject({ kind: 'short', shortfallKopeks: 500 });
  });

  it('использует цену и период выбранного автопродления', () => {
    expect(plan(102904, { autopay_period_days: 60 })).toMatchObject({
      periodDays: 60,
      priceKopeks: 58000,
      coveredDays: 90,
      nextChargeKopeks: 58000,
    });
  });

  it('показывает ближайшее списание и покрытие при доступном коротком сроке', () => {
    expect(plan(40000, { autopay_period_days: 90 })).toMatchObject({
      kind: 'enough',
      periodDays: 90,
      priceKopeks: 85000,
      coveredDays: 30,
      nextChargeKopeks: 30000,
      shortfallKopeks: 0,
    });
  });

  it('при нехватке округляет доплату до самого дешёвого доступного периода', () => {
    expect(plan(5004, { autopay_period_days: 90 })).toMatchObject({
      kind: 'short',
      coveredDays: 0,
      nextChargeKopeks: 85000,
      shortfallKopeks: 25000,
    });
  });

  it.each([
    ['2026-11-24T23:59:59.999Z', false],
    ['2026-11-25T00:00:00Z', true],
    ['2026-11-26T00:00:00Z', true],
  ])('сравнивает дату списания с %s включительно', (currentTime, chargeDatePassed) => {
    expect(
      buildRenewalPlan({
        subscription: subscription(),
        options,
        balanceKopeks: 102904,
        now: new Date(currentTime),
      }),
    ).toMatchObject({ chargeDatePassed });
  });

  it.each([{ is_expired: true }, { status: 'expired' }])(
    'отдаёт приоритет истечению подписки %j при любом балансе',
    (overrides) => {
      expect(plan(102904, overrides)).toMatchObject({ kind: 'expired', shortfallKopeks: 0 });
      expect(plan(12050, overrides)).toMatchObject({ kind: 'expired', shortfallKopeks: 18000 });
      expect(plan(40000, { ...overrides, autopay_period_days: 90 })).toMatchObject({
        kind: 'expired',
        coveredDays: 30,
        shortfallKopeks: 45000,
      });
    },
  );

  it('сохраняет выключенное автопродление и отсутствие названия тарифа', () => {
    expect(plan(102904, { tariff_name: undefined, autopay_enabled: false })).toMatchObject({
      kind: 'enough',
      tariffName: null,
      autopayEnabled: false,
    });
  });

  it.each([null, subscription({ is_trial: true }), subscription({ is_daily: true })])(
    'скрывает план без подходящей подписки %j',
    (currentSubscription) => {
      expect(
        buildRenewalPlan({
          subscription: currentSubscription,
          options,
          balanceKopeks: 102904,
          now,
        }),
      ).toBeNull();
    },
  );

  it.each([undefined, [], [option(30, 0)]])(
    'скрывает план без положительной цены продления %j',
    (currentOptions) => {
      expect(
        buildRenewalPlan({
          subscription: subscription(),
          options: currentOptions,
          balanceKopeks: 102904,
          now,
        }),
      ).toBeNull();
    },
  );
});

describe('buildQuickTopUps', () => {
  it.each([
    ['enough', 102904],
    ['enough', 40000],
    ['short', 5004],
    ['short', 0],
    ['expired', 40000],
    ['expired', 0],
  ])('предлагает полные цены и выбирает настроенный срок для %s с балансом %i', (kind, balance) => {
    const currentPlan = plan(balance, { autopay_period_days: 90, is_expired: kind === 'expired' });
    expect(currentPlan?.kind).toBe(kind);
    expect(buildQuickTopUps(currentPlan, options, method)).toEqual({
      items: [
        { amountKopeks: 30000, periodDays: 30, labelKey: 'months', count: 1 },
        { amountKopeks: 58000, periodDays: 60, labelKey: 'months', count: 2 },
        { amountKopeks: 85000, periodDays: 90, labelKey: 'months', count: 3 },
      ],
      defaultIndex: 2,
    });
  });

  it('сохраняет копейки в цене срока и сумме пополнения', () => {
    const pricedOptions = [option(90, 120049)];
    const currentPlan = buildRenewalPlan({
      subscription: subscription(),
      options: pricedOptions,
      balanceKopeks: 5004,
      now,
    });
    expect(buildQuickTopUps(currentPlan, pricedOptions, method)).toEqual({
      items: [{ amountKopeks: 120049, periodDays: 90, labelKey: 'months', count: 3 }],
      defaultIndex: 0,
    });
  });

  it('выбирает до четырёх платных сроков по возрастанию и показывает некратные 30 сроки в днях', () => {
    const pricedOptions = [option(180, 120000), option(14, 0), ...options, option(7, 9000)];
    const currentPlan = buildRenewalPlan({
      subscription: subscription({ autopay_period_days: 180 }),
      options: pricedOptions,
      balanceKopeks: 120000,
      now,
    });
    expect(buildQuickTopUps(currentPlan, pricedOptions, method)).toEqual({
      items: [
        { amountKopeks: 9000, periodDays: 7, labelKey: 'days', count: 7 },
        { amountKopeks: 30000, periodDays: 30, labelKey: 'months', count: 1 },
        { amountKopeks: 58000, periodDays: 60, labelKey: 'months', count: 2 },
        { amountKopeks: 85000, periodDays: 90, labelKey: 'months', count: 3 },
      ],
      defaultIndex: 0,
    });
  });

  it('выбирает первый оставшийся элемент, если цена настроенного срока ниже минимума', () => {
    const limitedMethod = { ...method, min_amount_kopeks: 31000 };
    expect(buildQuickTopUps(plan(29500), options, limitedMethod)).toEqual({
      items: [
        { amountKopeks: 58000, periodDays: 60, labelKey: 'months', count: 2 },
        { amountKopeks: 85000, periodDays: 90, labelKey: 'months', count: 3 },
      ],
      defaultIndex: 0,
    });
  });

  it('переносит индекс выбранного срока после фильтрации и включает обе границы', () => {
    expect(
      buildQuickTopUps(plan(102904, { autopay_period_days: 90 }), options, {
        min_amount_kopeks: 58000,
        max_amount_kopeks: 85000,
      }),
    ).toEqual({
      items: [
        { amountKopeks: 58000, periodDays: 60, labelKey: 'months', count: 2 },
        { amountKopeks: 85000, periodDays: 90, labelKey: 'months', count: 3 },
      ],
      defaultIndex: 1,
    });
  });

  it('без плана предлагает стандартные суммы', () => {
    expect(buildQuickTopUps(null, options, method)).toEqual({
      items: [
        { amountKopeks: 10000, periodDays: null, labelKey: 'plain', count: 0 },
        { amountKopeks: 30000, periodDays: null, labelKey: 'plain', count: 0 },
        { amountKopeks: 50000, periodDays: null, labelKey: 'plain', count: 0 },
        { amountKopeks: 100000, periodDays: null, labelKey: 'plain', count: 0 },
      ],
      defaultIndex: 1,
    });
  });

  it('при отсутствии платных сроков предлагает быстрые суммы способа оплаты', () => {
    expect(
      buildQuickTopUps(plan(102904), [option(30, 0)], {
        ...method,
        quick_amounts: [2000, 4000],
      }),
    ).toEqual({
      items: [
        { amountKopeks: 2000, periodDays: null, labelKey: 'plain', count: 0 },
        { amountKopeks: 4000, periodDays: null, labelKey: 'plain', count: 0 },
      ],
      defaultIndex: 1,
    });
  });

  it('использует суммы способа и сбрасывает выбор, если выбранная сумма выше максимума', () => {
    expect(
      buildQuickTopUps(null, undefined, {
        ...method,
        quick_amounts: [5000, 200000],
        max_amount_kopeks: 100000,
      }),
    ).toEqual({
      items: [{ amountKopeks: 5000, periodDays: null, labelKey: 'plain', count: 0 }],
      defaultIndex: 0,
    });
  });

  it('сохраняет выбор исходного элемента среди одинаковых сумм', () => {
    expect(
      buildQuickTopUps(null, undefined, { ...method, quick_amounts: [5000, 5000, 2000000] }),
    ).toEqual({
      items: [
        { amountKopeks: 5000, periodDays: null, labelKey: 'plain', count: 0 },
        { amountKopeks: 5000, periodDays: null, labelKey: 'plain', count: 0 },
      ],
      defaultIndex: 1,
    });
  });

  it('возвращает индекс -1, когда все суммы исключены', () => {
    expect(
      buildQuickTopUps(plan(102904), options, { ...method, max_amount_kopeks: 20000 }),
    ).toEqual({
      items: [],
      defaultIndex: -1,
    });
  });

  it('сохраняет явно пустые быстрые суммы способа', () => {
    expect(buildQuickTopUps(null, undefined, { ...method, quick_amounts: [] })).toEqual({
      items: [],
      defaultIndex: -1,
    });
  });
});
