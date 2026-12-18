import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {currencyApi} from '@/features/currency/api/currencyApi';
import CurrencyConverter from '@/features/currency/components/CurrencyConverter';
import type {ExchangeRate} from '@/features/currency/types';
import {httpError, pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/currency/api/currencyApi');

const CURRENCIES = [
  {code: 'VND', decimals: 0},
  {code: 'USD', decimals: 2},
  {code: 'JPY', decimals: 0},
  {code: 'EUR', decimals: 2},
];
// the provider's numbers are the test's: 1 USD = 26,000 VND = 150 JPY = 0.8 EUR
const PER_USD: Record<string, number> = {USD: 1, VND: 26000, JPY: 150, EUR: 0.8};
const rate = (from: string, to: string, extra: Partial<ExchangeRate> = {}): ExchangeRate => ({
  from,
  to,
  rate: Number((PER_USD[to] / PER_USD[from]).toPrecision(10)),
  inverseRate: 1,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: 'https://www.exchangerate-api.com/'},
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(currencyApi.list).mockResolvedValue(CURRENCIES);
  vi.mocked(currencyApi.rate).mockImplementation(async (from, to) => rate(from, to));
});

const render = (from = 'USD', to = 'VND') => renderWithProviders(<CurrencyConverter initialFrom={from} initialTo={to} />);
const amount = () => screen.getByLabelText(t('currency.converter.amount'));
const result = () => screen.getByTestId('convert-result');
const pick = async (label: string, code: string) => {
  await userEvent.click(screen.getByRole('button', {name: label}));
  const list = await screen.findByRole('listbox', {name: label});
  await userEvent.click(within(list).getByRole('button', {name: new RegExp(`^${code} ·`)}));
};

describe('CurrencyConverter', () => {
  it('converts with the rate of the provider and shows the rate, its time and its source', async () => {
    render();

    await waitFor(() => expect(result()).toHaveTextContent('26.000 VND'));
    expect(currencyApi.rate).toHaveBeenCalledWith('USD', 'VND');
    expect(screen.getByTestId('rate-line')).toHaveTextContent('1 USD = 26.000 VND');
    expect(screen.getByTestId('rate-updated')).toHaveTextContent(/2026/);
    expect(screen.getByTestId('rate-note')).toHaveTextContent('ExchangeRate-API');
    expect(screen.queryByTestId('rate-stale')).toBeNull();
  });

  it('rounds to the smallest unit of the target currency: whole yen, cents, whole dong', async () => {
    render('USD', 'JPY');
    await waitFor(() => expect(result()).toHaveTextContent('150 JPY'));

    await userEvent.clear(amount());
    await userEvent.type(amount(), '19,99');
    expect(result()).toHaveTextContent('2.999 JPY'); // 2998.5 -> 2999

    await userEvent.clear(amount());
    await userEvent.type(amount(), '0,01');
    await waitFor(() => expect(result()).toHaveTextContent('2 JPY')); // 1.5 -> 2
  });

  it('reads thousands and decimal separators of either kind', async () => {
    render('VND', 'USD');
    await waitFor(() => expect(result()).toHaveTextContent('USD'));

    await userEvent.clear(amount());
    await userEvent.type(amount(), '1.000.000');
    expect(result()).toHaveTextContent('38,46 USD');

    await userEvent.clear(amount());
    await userEvent.type(amount(), '1,000,000');
    expect(result()).toHaveTextContent('38,46 USD');
  });

  it('swaps the two currencies and asks the opposite rate', async () => {
    render('USD', 'VND');
    await waitFor(() => expect(result()).toHaveTextContent('26.000 VND'));

    await userEvent.click(screen.getByRole('button', {name: t('currency.converter.swap')}));

    await waitFor(() => expect(currencyApi.rate).toHaveBeenCalledWith('VND', 'USD'));
    await waitFor(() => expect(result()).toHaveTextContent('0,00 USD')); // 1 VND = 0.0000385 USD, to the cent
    expect(screen.getByRole('button', {name: t('currency.converter.from')})).toHaveTextContent('VND');
  });

  it('changes a currency through the app dropdown (never a browser select)', async () => {
    const {container} = render('USD', 'VND');
    await waitFor(() => expect(result()).toHaveTextContent('26.000 VND'));
    expect(container.querySelector('select')).toBeNull();

    await pick(t('currency.converter.to'), 'EUR');

    await waitFor(() => expect(result()).toHaveTextContent('0,80 EUR'));
    expect(screen.getByTestId('rate-line')).toHaveTextContent('1 USD = 0,8 EUR');
  });

  it('the same currency on both sides is exactly 1 and asks nothing', async () => {
    render('EUR', 'EUR');

    await userEvent.clear(amount());
    await userEvent.type(amount(), '12,34');

    expect(result()).toHaveTextContent('12,34 EUR');
    expect(screen.getByText(t('currency.converter.sameCurrency'))).toBeInTheDocument();
    expect(currencyApi.rate).not.toHaveBeenCalled();
  });

  it('refuses a wrong amount and shows no result for it', async () => {
    render();
    await waitFor(() => expect(result()).toHaveTextContent('26.000 VND'));

    await userEvent.clear(amount());
    await userEvent.type(amount(), 'abc');

    expect(await screen.findByRole('alert')).toHaveTextContent(t('currency.converter.invalidAmount'));
    expect(amount()).toHaveAttribute('aria-invalid', 'true');
    expect(result()).toHaveTextContent('—');
  });

  it('warns when the provider is not answering and the last rates are shown', async () => {
    vi.mocked(currencyApi.rate).mockResolvedValue(rate('USD', 'VND', {stale: true}));
    render();

    expect(await screen.findByTestId('rate-stale')).toHaveTextContent(t('currency.stale'));
    expect(result()).toHaveTextContent('26.000 VND');
  });

  it('says why there is no rate, never invents one, and tries again on request', async () => {
    vi.mocked(currencyApi.rate).mockRejectedValueOnce(httpError(503, {code: 'CURRENCY_RATE_LIMITED', retryAfter: 60}));
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('currency.errors.busy'));
    expect(result()).toHaveTextContent('—');

    await userEvent.click(screen.getByRole('button', {name: t('currency.retry')}));

    await waitFor(() => expect(result()).toHaveTextContent('26.000 VND'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows that it is loading while the rate is on its way', async () => {
    vi.mocked(currencyApi.rate).mockReturnValue(pending());
    render();

    expect(result()).toHaveTextContent(t('currency.loading'));
  });
});
