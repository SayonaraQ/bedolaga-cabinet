import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { subscriptionApi } from '@/api/subscription';
import { Card } from '@/components/data-display/Card';
import { Button } from '@/components/primitives/Button';
import { useCurrency } from '@/hooks/useCurrency';
import { useTopUpPayment } from '@/hooks/useTopUpPayment';
import type { PaymentMethod, RenewalOption, Subscription } from '@/types';
import {
  buildQuickTopUps,
  buildRenewalPlan,
  type QuickTopUp,
  type RenewalPlan,
} from '@/utils/balance/renewalPlan';
import { getPreferredOptionId } from '@/utils/paymentOptions';
import { methodDisplayName, PaymentChoice } from './PaymentChoice';
import { PaymentReadyPanel } from './PaymentReadyPanel';
import { RenewalStatus } from './RenewalStatus';

export function WalletCard({
  balanceKopeks,
  subscription,
  renewalOptions,
  methods,
}: {
  balanceKopeks: number;
  subscription: Subscription | null;
  renewalOptions: RenewalOption[] | undefined;
  methods: PaymentMethod[];
}) {
  const { t } = useTranslation();
  const { formatAmount, currencySymbol } = useCurrency();
  const [methodId, setMethodId] = useState<string | null>(null);
  const method =
    methods.find((item) => item.id === methodId && item.is_available) ??
    methods.find((item) => item.is_available);
  const plan = buildRenewalPlan({
    subscription,
    options: renewalOptions,
    balanceKopeks,
    now: new Date(),
  });

  return (
    <Card>
      <div className="mb-2 text-sm text-dark-400">{t('balance.wallet.onBalance')}</div>
      <div className="text-4xl font-bold text-dark-50 sm:text-5xl">
        {formatAmount(balanceKopeks / 100)}
        <span className="ml-2 text-2xl text-dark-400">{currencySymbol}</span>
      </div>
      {plan && <RenewalStatus plan={plan} />}
      {method && (
        <WalletTopUp
          key={method.id}
          plan={plan}
          renewalOptions={renewalOptions}
          method={method}
          methods={methods}
          onMethodChange={setMethodId}
        />
      )}
    </Card>
  );
}

function quickTopUpKey(item: QuickTopUp): string {
  return item.periodDays === null ? `amount-${item.amountKopeks}` : `period-${item.periodDays}`;
}

function WalletTopUp({
  plan,
  renewalOptions,
  method,
  methods,
  onMethodChange,
}: {
  plan: RenewalPlan | null;
  renewalOptions: RenewalOption[] | undefined;
  method: PaymentMethod;
  methods: PaymentMethod[];
  onMethodChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { formatAmount, currencySymbol, targetCurrency, convertToRub } = useCurrency();
  const { pay, isPending, error, setError, paymentUrl, qrPayload } = useTopUpPayment(method);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const selectedOption =
    method.options?.find((option) => option.id === selectedOptionId)?.id ??
    getPreferredOptionId(method.options);
  const quickTopUps = buildQuickTopUps(plan, renewalOptions, method);
  const [selectedKey, setSelectedKey] = useState<string | null>();
  const [customAmount, setCustomAmount] = useState('');
  const [isUpdatingPeriod, setIsUpdatingPeriod] = useState(false);
  const submitting = useRef(false);
  const busy = isPending || isUpdatingPeriod;
  const selected =
    selectedKey === null
      ? null
      : (quickTopUps.items.find((item) => quickTopUpKey(item) === selectedKey) ??
        quickTopUps.items[quickTopUps.defaultIndex] ??
        null);
  const selectedPeriod = selected?.periodDays;
  const needsPeriodChange =
    plan !== null &&
    plan.kind !== 'expired' &&
    plan.autopayEnabled &&
    selectedPeriod != null &&
    selectedPeriod !== plan.periodDays;
  const newPeriodOption = needsPeriodChange
    ? renewalOptions?.find(
        (option) => option.period_days === selectedPeriod && option.price_kopeks > 0,
      )
    : undefined;
  const inputAmount = /^\d+(?:[.,]\d{0,2})?$/.test(customAmount.trim())
    ? Number(customAmount.trim().replace(',', '.'))
    : Number.NaN;
  const customKopeks = Number.isFinite(inputAmount)
    ? Math.round((targetCurrency === 'RUB' ? inputAmount : convertToRub(inputAmount)) * 100)
    : Number.NaN;
  const amountKopeks = selectedKey === null ? customKopeks : selected?.amountKopeks;
  const validAmount =
    amountKopeks !== undefined &&
    Number.isSafeInteger(amountKopeks) &&
    amountKopeks > 0 &&
    amountKopeks >= method.min_amount_kopeks &&
    amountKopeks <= method.max_amount_kopeks;
  const money = (kopeks: number) =>
    `${formatAmount(kopeks / 100, kopeks % 100 === 0 ? 0 : 2)}\u00A0${currencySymbol}`;
  const quickLabel = ({ labelKey, count }: QuickTopUp) =>
    labelKey === 'plain' ? null : t(`balance.wallet.quick.${labelKey}`, { count });
  const handleTopUp = async () => {
    if (!validAmount || busy || submitting.current || amountKopeks === undefined) return;
    // Два события в одном цикле могут прийти до обновления isPending из React Query.
    submitting.current = true;
    let paymentStarted = false;
    try {
      if (needsPeriodChange) {
        setIsUpdatingPeriod(true);
        setError(null);
        try {
          await subscriptionApi.updateAutopayPeriod(selectedPeriod, plan.subscriptionId);
        } catch {
          setError(t('balance.wallet.periodChangeFailed'));
          return;
        }
        void queryClient.invalidateQueries({ queryKey: ['subscription'] });
        void queryClient.invalidateQueries({ queryKey: ['subscriptions-list'] });
        void queryClient.invalidateQueries({ queryKey: ['renewal-options'] });
      }

      if (method.id === 'stars' || method.id === 'antilopay' || targetCurrency !== 'RUB') {
        navigate(`/balance/top-up/${method.id}?amount=${amountKopeks / 100}`);
      } else {
        pay(amountKopeks, selectedOption);
      }
      paymentStarted = true;
    } finally {
      if (needsPeriodChange) setIsUpdatingPeriod(false);
      if (paymentStarted) {
        queueMicrotask(() => {
          submitting.current = false;
        });
      } else {
        submitting.current = false;
      }
    }
  };

  return (
    <div className="mt-6 space-y-4 border-t border-dark-700/50 pt-5">
      <h2 className="font-semibold text-dark-100">{t('balance.wallet.topUpHeading')}</h2>
      <PaymentChoice
        methods={methods}
        method={method}
        onMethodChange={onMethodChange}
        selectedOptionId={selectedOption ?? undefined}
        onOptionChange={setSelectedOptionId}
        disabled={busy}
      />
      <div className="space-y-1">
        <div
          className={`grid gap-2 ${quickTopUps.items.length === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}
          role="group"
          aria-label={t('balance.wallet.quickAmounts')}
        >
          {quickTopUps.items.map((item, index) => {
            const isSelected = selected === item;
            const label = quickLabel(item);
            return (
              <button
                key={item.periodDays ?? `amount-${index}`}
                type="button"
                aria-label={
                  label ? `${label} ${money(item.amountKopeks)}` : money(item.amountKopeks)
                }
                aria-pressed={isSelected}
                disabled={busy}
                onClick={() => {
                  setSelectedKey(quickTopUpKey(item));
                  setCustomAmount('');
                }}
                className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-linear border px-1 py-2 transition-colors disabled:opacity-50 ${isSelected ? 'border-accent-500 bg-accent-500/10 text-accent-400' : 'border-dark-700 bg-dark-800/50 text-dark-100 hover:border-accent-500/50'}`}
              >
                {label && <span className="text-xs text-dark-400">{label}</span>}
                <span className="text-sm font-semibold sm:text-base">
                  {money(item.amountKopeks)}
                </span>
              </button>
            );
          })}
        </div>
        {selected && newPeriodOption && (
          <p className="text-xs text-dark-400">
            {t('balance.wallet.periodChangeHint', {
              period: quickLabel(selected),
              price: money(newPeriodOption.price_kopeks),
            })}
          </p>
        )}
      </div>
      <label className="block text-sm text-dark-400">
        {t('balance.wallet.otherAmount')}
        <div className="relative mt-2">
          <input
            type="text"
            inputMode="decimal"
            aria-label={t('balance.wallet.otherAmount')}
            value={customAmount}
            disabled={busy}
            onChange={(event) => {
              setCustomAmount(event.target.value);
              setSelectedKey(null);
            }}
            className="input w-full min-w-0 pr-12"
          />
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-dark-400">
            {currencySymbol}
          </span>
        </div>
      </label>
      <Button
        variant="primary"
        fullWidth
        className="h-14"
        disabled={!validAmount || busy}
        onClick={handleTopUp}
      >
        {validAmount
          ? t('balance.wallet.topUpAmount', { amount: money(amountKopeks) })
          : t('balance.wallet.topUpHeading')}
      </Button>
      {error && (
        <div
          role="alert"
          className="rounded-linear border border-error-500/30 bg-error-500/10 p-3 text-sm text-error-400"
        >
          {error}
        </div>
      )}
      {paymentUrl && <PaymentReadyPanel paymentUrl={paymentUrl} qrPayload={qrPayload} />}
      <p className="text-center text-xs text-dark-400">
        {t('balance.wallet.paymentThrough', { name: methodDisplayName(method, t) })}
        {' · '}
        <span>
          {t('balance.wallet.paymentRange', {
            min: formatAmount(method.min_amount_kopeks / 100, 0),
            max: formatAmount(method.max_amount_kopeks / 100, 0),
          })}{' '}
          {currencySymbol}
        </span>
      </p>
    </div>
  );
}
