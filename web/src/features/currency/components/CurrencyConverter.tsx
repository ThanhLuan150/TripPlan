import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoSwapVertical} from 'react-icons/io5';
import FieldError from '@/components/ui/FieldError';
import {currencyErrorKey, formatMoney, parseMoney, roundMoney} from '../format';
import {useExchangeRate} from '../hooks';
import {MAX_CONVERT_AMOUNT} from '../types';
import CurrencySelect from './CurrencySelect';
import RateNote from './RateNote';

// Currency converter: an amount, two currencies, the converted amount and the rate with its time. The rate comes from the
// backend (provider, cached); the result is the amount x that rate rounded to the smallest unit of the target currency
// (the same rule as the server). Nothing is saved: it is a calculator.
export default function CurrencyConverter({initialFrom = 'USD', initialTo = 'VND'}: {initialFrom?: string; initialTo?: string}) {
  const {t} = useTranslation();
  const [amount, setAmount] = useState('1');
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [touched, setTouched] = useState(false);

  const value = parseMoney(amount, from);
  const invalid = !Number.isFinite(value) || value < 0 || value > MAX_CONVERT_AMOUNT;
  const rate = useExchangeRate(from, to);
  const same = from === to;
  const factor = same ? 1 : rate.data?.rate;
  const result = !invalid && factor !== undefined ? roundMoney(value * factor, to) : null;

  return (
    <section className="space-y-3" aria-label={t('currency.converter.title')} data-testid="currency-converter">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div className="space-y-2 text-sm text-slate-700">
          <label htmlFor="convert-amount">{t('currency.converter.amount')}</label>
          <input
            id="convert-amount"
            inputMode="decimal"
            value={amount}
            aria-invalid={touched && invalid ? true : undefined}
            onChange={event => {
              setAmount(event.target.value);
              setTouched(true);
            }}
            className="field block w-full"
          />
          <CurrencySelect label={t('currency.converter.from')} value={from} onChange={setFrom} />
        </div>
        <button
          type="button"
          aria-label={t('currency.converter.swap')}
          title={t('currency.converter.swap')}
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
          className="mx-auto grid size-10 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 sm:mb-0.5">
          <IoSwapVertical size={18} />
        </button>
        <div className="space-y-2 text-sm text-slate-700">
          <span>{t('currency.converter.result')}</span>
          <output
            aria-live="polite"
            data-testid="convert-result"
            className="field flex h-[42px] w-full items-center font-semibold text-slate-900">
            {result !== null ? formatMoney(result, to) : rate.isLoading ? t('currency.loading') : '—'}
          </output>
          <CurrencySelect label={t('currency.converter.to')} value={to} onChange={setTo} />
        </div>
      </div>
      <FieldError role="alert">{touched && invalid ? t('currency.converter.invalidAmount') : undefined}</FieldError>

      {rate.isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          <span>{t(currencyErrorKey(rate.error))}</span>
          <button type="button" className="font-semibold underline" onClick={() => rate.refetch()}>
            {t('currency.retry')}
          </button>
        </div>
      )}
      {rate.data && !same && <RateNote rate={rate.data} />}
      {same && <p className="text-xs text-slate-500">{t('currency.converter.sameCurrency')}</p>}
    </section>
  );
}
