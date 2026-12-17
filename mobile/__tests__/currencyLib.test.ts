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
} from '../src/lib/currency';
import {getDisplayCurrency, setDisplayCurrency} from '../src/lib/displayCurrency';

beforeAll(() =>
  registerCurrencies([
    {code: 'VND', decimals: 0},
    {code: 'JPY', decimals: 0},
    {code: 'USD', decimals: 2},
    {code: 'KWD', decimals: 3},
  ]),
);

describe('rounding (TRIP-006)', () => {
  it('rounds half away from zero to the smallest unit, without binary noise', () => {
    expect(roundMoney(1.005, 'USD')).toBe(1.01);
    expect(roundMoney(2.675, 'USD')).toBe(2.68);
    expect(roundMoney(-1.005, 'USD')).toBe(-1.01);
    expect(roundMoney(0.1 + 0.2, 'USD')).toBe(0.3);
    expect(roundMoney(1234.5, 'VND')).toBe(1235);
    expect(roundMoney(0.5, 'JPY')).toBe(1);
    expect(roundMoney(1.0005, 'KWD')).toBe(1.001);
    expect(roundMoney(0, 'USD')).toBe(0);
  });

  it('decimals come from the backend list, with a fallback before it is loaded', () => {
    expect(decimalsOf('KWD')).toBe(3);
    expect(decimalsOf('CLP')).toBe(0);
    expect(decimalsOf('EUR')).toBe(2);
    expect(decimalsOf(undefined)).toBe(0);
  });
});

describe('showing money', () => {
  it('shows whole units with dots and decimals after a comma', () => {
    expect(formatMoney(1500000)).toBe('1.500.000 VND');
    expect(formatMoney(38.46, 'USD')).toBe('38,46 USD');
    expect(formatMoney(1234567.5, 'USD')).toBe('1.234.567,50 USD');
    expect(formatAmount(-1200, 'VND')).toBe('-1.200');
    expect(formatAmount(-3.5, 'USD')).toBe('-3,50');
    expect(formatMoney(0.001, 'KWD')).toBe('0,001 KWD');
  });

  it('shows a rate with enough digits and never trailing zeros', () => {
    expect(formatRate(26000)).toBe('26.000');
    expect(formatRate(173.333)).toBe('173,33');
    expect(formatRate(0.0000385)).toBe('0,0000385');
    expect(formatRate(0.5)).toBe('0,5');
    expect(rateLine('JPY', 'VND', 173.33)).toBe('1 JPY = 173,33 VND');
  });

  it('shows when the rate was computed, or nothing', () => {
    expect(formatRateTime('2026-12-17T00:00:01.000Z', 'en')).toMatch(/2026/);
    expect(formatRateTime(null)).toBe('');
    expect(formatRateTime('nope')).toBe('');
  });
});

describe('reading what the user typed', () => {
  it('a currency without decimals: every separator is a thousands one', () => {
    expect(parseMoney('1.500.000', 'VND')).toBe(1500000);
    expect(parseMoney('1,500,000', 'VND')).toBe(1500000);
    expect(parseMoney('1000', 'JPY')).toBe(1000);
  });

  it('a currency with decimals reads either mark', () => {
    expect(parseMoney('19,99', 'USD')).toBe(19.99);
    expect(parseMoney('19.99', 'USD')).toBe(19.99);
    expect(parseMoney('1.234,56', 'USD')).toBe(1234.56);
    expect(parseMoney('1,234.56', 'USD')).toBe(1234.56);
    expect(parseMoney('1.234.567', 'USD')).toBe(1234567);
    expect(parseMoney('1.234', 'USD')).toBe(1234);
    expect(parseMoney('5', 'USD')).toBe(5);
  });

  it('refuses what is not a number', () => {
    for (const bad of ['', 'abc', '-5', '1,2,3.4', '12.', '1.2.3,4', '1e5']) {
      expect(parseMoney(bad, 'USD')).toBeNaN();
    }
    expect(parseMoney('', 'VND')).toBeNaN();
  });
});

describe('errors and the display choice', () => {
  const failure = (code: string) => ({response: {status: 503, data: {code}}});

  it('maps every provider failure to its own message', () => {
    expect(currencyErrorKey(failure('CURRENCY_RATE_LIMITED'))).toBe('currency.errors.busy');
    expect(currencyErrorKey(failure('CURRENCY_UNAVAILABLE'))).toBe('currency.errors.unavailable');
    expect(currencyErrorKey(failure('CURRENCY_PROVIDER_ERROR'))).toBe('currency.errors.provider');
    expect(currencyErrorKey(failure('CURRENCY_NOT_SUPPORTED'))).toBe('currency.errors.notSupported');
    expect(currencyErrorKey(new Error('x'))).toBe('currency.errors.failed');
  });

  it('the display currency is per trip, and VND clears it', () => {
    expect(getDisplayCurrency('a')).toBe('VND');
    setDisplayCurrency('a', 'USD');
    expect(getDisplayCurrency('a')).toBe('USD');
    expect(getDisplayCurrency('b')).toBe('VND');
    setDisplayCurrency('a', 'VND');
    expect(getDisplayCurrency('a')).toBe('VND');
  });
});
