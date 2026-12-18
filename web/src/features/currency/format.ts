import {apiBody, connectionErrorKey} from '@/lib/apiClient';
import {addCommas} from '@/lib/date';
import {LEDGER_CURRENCY, type Currency} from './types';

// TRIP-006: money helpers shared by the converter, the expense tracker and the budget. No rate lives here.

// decimals of each currency, as the backend sent them (GET /currency/currencies). Until the list is loaded the
// platform's own knowledge (Intl) answers, which agrees for the common currencies.
const known = new Map<string, number>();
export const registerCurrencies = (list: Currency[]) => list.forEach(c => known.set(c.code, c.decimals));

export const decimalsOf = (code: string | undefined): number => {
  if (!code) {
    return 0;
  }
  const registered = known.get(code);
  if (registered !== undefined) {
    return registered;
  }
  try {
    return (
      new Intl.NumberFormat('en', {
        style: 'currency',
        currency: code,
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
};

// Rounds to the smallest unit of the currency, half away from zero, without binary noise (1.005 -> 1.01):
// the same rule as the backend, so a preview shown here is the amount the server stores.
export const roundMoney = (value: number, code: string): number => {
  const factor = 10 ** decimalsOf(code);
  const scaled = Number((value * factor).toPrecision(15));
  return (Math.sign(scaled) * Math.round(Math.abs(scaled))) / factor;
};

// 1.234.567 (whole units, as the app has always shown VND) or 1.234,56 (decimals after a comma)
export const formatAmount = (amount: number, code = LEDGER_CURRENCY): string => {
  const decimals = decimalsOf(code);
  if (decimals === 0) {
    return amount < 0 ? `-${addCommas(Math.round(-amount))}` : addCommas(Math.round(amount));
  }
  const [whole, fraction = ''] = Math.abs(amount).toFixed(decimals).split('.');
  return `${amount < 0 ? '-' : ''}${addCommas(Number(whole))},${fraction}`;
};

export const formatMoney = (amount: number, code = LEDGER_CURRENCY): string => `${formatAmount(amount, code)} ${code}`;

// A rate with enough digits to be useful: from 100 up two decimals at most (26.000 · 173,33), below that 6 significant
// digits (0,0000385), never trailing zeros
export const formatRate = (rate: number): string => {
  const text = rate >= 100 ? String(Math.round(rate * 100) / 100) : Number(rate.toPrecision(6)).toFixed(10).replace(/0+$/, '');
  const [whole, fraction = ''] = text.split('.');
  return `${rate >= 100 ? addCommas(Number(whole)) : whole}${fraction ? `,${fraction}` : ''}`;
};

// "1 JPY = 173,33 VND"
export const rateLine = (from: string, to: string, rate: number): string => `1 ${from} = ${formatRate(rate)} ${to}`;

// Reads an amount typed by the user, or NaN when the text is not a number.
//  - a currency without decimals (VND, JPY, KRW): digits only, every separator is a thousands one ("1.500.000", "1,500,000")
//  - other currencies: with both kinds of separator the LAST one is the decimal ("1.234,56", "1,234.56"); one kind repeated
//    is thousands ("1.234.567"); a single one is the decimal ("12,5", "12.50"), except when exactly 3 digits follow it:
//    "1.234" is one thousand two hundred thirty-four, as everywhere else in the app.
export const parseMoney = (text: string, code = LEDGER_CURRENCY): number => {
  const value = text.replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(value)) {
    return NaN;
  }
  if (decimalsOf(code) === 0) {
    return Number(value.replace(/[.,]/g, ''));
  }
  const last = Math.max(value.lastIndexOf('.'), value.lastIndexOf(','));
  if (last === -1) {
    return Number(value);
  }
  const separator = value[last];
  const other = separator === '.' ? ',' : '.';
  const grouped = (digits: string, mark: string) => new RegExp(`^\\d{1,3}(\\${mark}\\d{3})+$`).test(digits);
  const before = value.slice(0, last);
  const after = value.slice(last + 1);
  if (before.includes(separator)) {
    // the same mark more than once: thousands only
    return !value.includes(other) && grouped(value, separator) ? Number(value.split(separator).join('')) : NaN;
  }
  if (before.includes(other)) {
    return grouped(before, other) && after !== '' ? Number(`${before.split(other).join('')}.${after}`) : NaN;
  }
  if (after.length === 3 && decimalsOf(code) < 3) {
    return Number(before + after);
  }
  return after === '' ? NaN : Number(`${before}.${after}`);
};

// i18n key of a rate request that failed. The backend reports CURRENCY_* codes; a 503 without one is the database.
export const currencyErrorKey = (error: unknown): string => {
  const code = apiBody<{code?: string}>(error)?.code;
  if (code === 'CURRENCY_RATE_LIMITED') {
    return 'currency.errors.busy';
  }
  if (code === 'CURRENCY_UNAVAILABLE') {
    return 'currency.errors.unavailable';
  }
  if (code === 'CURRENCY_PROVIDER_ERROR') {
    return 'currency.errors.provider';
  }
  if (code === 'CURRENCY_NOT_SUPPORTED') {
    return 'currency.errors.notSupported';
  }
  return connectionErrorKey(error) ?? 'currency.errors.failed';
};

// when the provider computed the rate, as a short local date and time
export const formatRateTime = (value: string | null | undefined, locale?: string): string => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
};
