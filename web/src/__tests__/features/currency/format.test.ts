import {describe, expect, it} from 'vitest';
import {
  currencyErrorKey,
  decimalsOf,
  formatAmount,
  formatMoney,
  formatRate,
  formatRateTime,
  parseMoney,
  rateLine,
  registerCurrencies,
  roundMoney,
} from '@/features/currency/format';
import {httpError, networkError} from '../../utils/render';

describe('decimalsOf', () => {
  it('uses what the backend sent, and the platform until it did', () => {
    expect(decimalsOf('JPY')).toBe(0);
    expect(decimalsOf('VND')).toBe(0);
    expect(decimalsOf('USD')).toBe(2);
    expect(decimalsOf('KWD')).toBe(3);
    expect(decimalsOf(undefined)).toBe(0);
    expect(decimalsOf('???')).toBe(2);
    registerCurrencies([{code: 'XAF', decimals: 1}]);
    expect(decimalsOf('XAF')).toBe(1);
  });
});

describe('roundMoney (the same rule as the server)', () => {
  it('rounds to the smallest unit of the currency, half away from zero, without binary noise', () => {
    expect(roundMoney(1.005, 'USD')).toBe(1.01);
    expect(roundMoney(2.675, 'USD')).toBe(2.68);
    expect(roundMoney(0.1 + 0.2, 'USD')).toBe(0.3);
    expect(roundMoney(1234.5, 'JPY')).toBe(1235);
    expect(roundMoney(25420.5, 'VND')).toBe(25421);
    expect(roundMoney(1.0005, 'KWD')).toBe(1.001);
    expect(roundMoney(-1.005, 'USD')).toBe(-1.01);
    expect(roundMoney(0, 'USD')).toBe(0);
  });

  it('a conversion keeps full precision of the rate and rounds once, at the end', () => {
    // 1,000,000 VND at 0.0000385 USD per VND
    expect(roundMoney(1_000_000 * 0.0000385, 'USD')).toBe(38.5);
    // 19.99 USD at 150 JPY per USD = 2998.5 -> 2999 yen
    expect(roundMoney(19.99 * 150, 'JPY')).toBe(2999);
    // 12.34 EUR at 32,500 VND -> whole VND
    expect(roundMoney(12.34 * 32500, 'VND')).toBe(401050);
  });
});

describe('formatting', () => {
  it('whole units as the app always showed VND, decimals after a comma, never lost', () => {
    expect(formatAmount(1500000, 'VND')).toBe('1.500.000');
    expect(formatAmount(173333, 'VND')).toBe('173.333');
    expect(formatAmount(2999, 'JPY')).toBe('2.999');
    expect(formatAmount(38.46, 'USD')).toBe('38,46');
    expect(formatAmount(10, 'USD')).toBe('10,00');
    expect(formatAmount(1234.5, 'USD')).toBe('1.234,50');
    expect(formatAmount(0.05, 'USD')).toBe('0,05');
    expect(formatAmount(-12.5, 'EUR')).toBe('-12,50');
    expect(formatAmount(-1500, 'VND')).toBe('-1.500');
    expect(formatMoney(38.46, 'USD')).toBe('38,46 USD');
    expect(formatMoney(1500000)).toBe('1.500.000 VND');
  });

  it('shows a rate with enough digits and no trailing zeros', () => {
    expect(formatRate(26000)).toBe('26.000');
    expect(formatRate(173.3333333)).toBe('173,33');
    expect(formatRate(25974.025974)).toBe('25.974,03');
    expect(formatRate(0.0000385)).toBe('0,0000385');
    expect(formatRate(0.005769230769)).toBe('0,00576923');
    expect(formatRate(1)).toBe('1');
    expect(formatRate(1.5)).toBe('1,5');
    expect(rateLine('JPY', 'VND', 173.3333333)).toBe('1 JPY = 173,33 VND');
  });

  it('formats the time the provider computed the rates, and nothing when there is none', () => {
    expect(formatRateTime('2026-12-17T00:00:01.000Z', 'en')).toMatch(/2026/);
    expect(formatRateTime(null)).toBe('');
    expect(formatRateTime('nonsense')).toBe('');
  });
});

describe('parseMoney', () => {
  it('a currency without decimals: digits only, every separator is a thousands one', () => {
    expect(parseMoney('1.500.000', 'VND')).toBe(1500000);
    expect(parseMoney('1,500,000', 'VND')).toBe(1500000);
    expect(parseMoney('2999', 'JPY')).toBe(2999);
    expect(parseMoney('1 500 000', 'VND')).toBe(1500000);
  });

  it('other currencies: the last separator is the decimal when both kinds are used', () => {
    expect(parseMoney('1.234,56', 'USD')).toBe(1234.56);
    expect(parseMoney('1,234.56', 'USD')).toBe(1234.56);
    expect(parseMoney('12,5', 'USD')).toBe(12.5);
    expect(parseMoney('12.50', 'EUR')).toBe(12.5);
    expect(parseMoney('0,05', 'USD')).toBe(0.05);
    expect(parseMoney('19.99', 'USD')).toBe(19.99);
  });

  it('a repeated mark or exactly three digits after a single mark is thousands (as everywhere in the app)', () => {
    expect(parseMoney('1.234.567', 'USD')).toBe(1234567);
    expect(parseMoney('1,234', 'USD')).toBe(1234);
    expect(parseMoney('1.234', 'EUR')).toBe(1234);
    // a currency with three decimals reads it as a decimal
    registerCurrencies([{code: 'KWD', decimals: 3}]);
    expect(parseMoney('1.234', 'KWD')).toBe(1.234);
  });

  it('is NaN for anything that is not an amount', () => {
    for (const bad of ['', 'abc', '12abc', '-5', '1.2.3,4', '1,23,456', '12,', '.5', '1e5', '١٢']) {
      expect(parseMoney(bad, 'USD')).toBeNaN();
    }
    expect(parseMoney('abc', 'VND')).toBeNaN();
  });
});

describe('currencyErrorKey', () => {
  const coded = (code: string) => httpError(503, {code});
  it('maps the codes of the backend to a message, a network error and the database to the common ones', () => {
    expect(currencyErrorKey(coded('CURRENCY_RATE_LIMITED'))).toBe('currency.errors.busy');
    expect(currencyErrorKey(coded('CURRENCY_UNAVAILABLE'))).toBe('currency.errors.unavailable');
    expect(currencyErrorKey(httpError(502, {code: 'CURRENCY_PROVIDER_ERROR'}))).toBe('currency.errors.provider');
    expect(currencyErrorKey(httpError(400, {code: 'CURRENCY_NOT_SUPPORTED'}))).toBe('currency.errors.notSupported');
    expect(currencyErrorKey(networkError())).toBe('common.networkError');
    expect(currencyErrorKey(httpError(503))).toBe('common.databaseError');
    expect(currencyErrorKey(httpError(500))).toBe('currency.errors.failed');
  });
});
