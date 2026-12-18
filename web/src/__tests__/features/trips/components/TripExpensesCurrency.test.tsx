// TRIP-006 in the expense tracker: the default currency of the trip, an expense recorded in a currency (what was paid,
// what it is worth in VND, the rate), the list and the summary shown in another currency, and the converter.
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {currencyApi} from '@/features/currency/api/currencyApi';
import type {ExchangeRate} from '@/features/currency/types';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripExpenses from '@/features/trips/components/TripExpenses';
import type {Expense, ExpenseList, ExpenseSummary} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
vi.mock('@/features/currency/api/currencyApi');

const CURRENCIES = [
  {code: 'VND', decimals: 0},
  {code: 'USD', decimals: 2},
  {code: 'JPY', decimals: 0},
  {code: 'EUR', decimals: 2},
];
// the numbers are the test's: the app holds no rate. VND per 1 unit:
const VND_PER: Record<string, number> = {VND: 1, JPY: 173.3333333, USD: 26000, EUR: 32500};
const rate = (from: string, to: string, extra: Partial<ExchangeRate> = {}): ExchangeRate => ({
  from,
  to,
  rate: Number((VND_PER[from] / VND_PER[to]).toPrecision(10)),
  inverseRate: 1,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: ''},
  ...extra,
});

const expense = (extra: Partial<Expense> = {}): Expense => ({
  _id: 'e1',
  tripId: 't1',
  name: 'Taxi',
  amount: 100000,
  currency: 'VND',
  originalAmount: 100000,
  exchangeRate: 1,
  rateAt: null,
  rateSource: '',
  category: 'transport',
  date: '2026-03-02',
  location: '',
  note: '',
  createdAt: '2026-03-02T09:00:00.000Z',
  updatedAt: '2026-03-02T09:00:00.000Z',
  ...extra,
});
// 1,000 yen paid when 1 JPY was 173.3333333 VND
const ramen = expense({
  _id: 'e2',
  name: 'Ramen',
  category: 'food',
  amount: 173333,
  currency: 'JPY',
  originalAmount: 1000,
  exchangeRate: 173.3333333,
  rateAt: '2026-03-02T00:00:01.000Z',
  rateSource: 'ExchangeRate-API',
});
const list = (expenses: Expense[], extra: Partial<ExpenseList> = {}): ExpenseList => ({
  currency: 'VND',
  tripCurrency: 'VND',
  total: expenses.reduce((s, e) => s + e.amount, 0),
  expenses,
  ...extra,
});
const summary = (extra: Partial<ExpenseSummary> = {}): ExpenseSummary => ({
  currency: 'VND',
  count: 2,
  total: 273333,
  budget: {isEstimate: true, total: 2600000, source: 'ai'},
  remaining: 2326667,
  percentUsed: 11,
  status: 'ok',
  comparison: ['accommodation', 'food', 'transport', 'activities', 'other'].map(key => ({
    key: key as 'food',
    budget: 520000,
    spent: key === 'food' ? 173333 : key === 'transport' ? 100000 : 0,
    remaining: 0,
    over: false,
  })),
  byCategory: [
    {key: 'transport', spent: 100000},
    {key: 'food', spent: 173333},
  ],
  byDay: [{date: '2026-03-02', total: 273333}],
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  vi.mocked(tripsApi.expenses).mockResolvedValue(list([ramen, expense()]));
  vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary());
  vi.mocked(currencyApi.list).mockResolvedValue(CURRENCIES);
  vi.mocked(currencyApi.rate).mockImplementation(async (from, to) => rate(from, to));
});

const render = () => renderWithProviders(<TripExpenses tripId="t1" tripName="Tokyo" />);
const pick = async (label: string, option: string | RegExp) => {
  await userEvent.click(screen.getByRole('button', {name: label}));
  await userEvent.click(within(await screen.findByRole('listbox', {name: label})).getByRole('button', {name: option}));
};
const openForm = async () => {
  await screen.findByText('Ramen');
  await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.add')}));
  return screen.getByRole('form', {name: t('trips.expenses.form.addTitle')});
};
const type = async (form: HTMLElement, name: string, amount: string) => {
  await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), name);
  await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), amount);
};
const save = (form: HTMLElement) => userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

describe('the expense list: original and converted money', () => {
  it('shows what was paid first, then its VND value and the rate of the day it was recorded', async () => {
    render();

    const line = await screen.findByTestId('expense-amount-e2');
    expect(line).toHaveTextContent('1.000 JPY');
    expect(within(line).getByTestId('expense-ledger')).toHaveTextContent('≈ 173.333 VND');
    expect(within(line).getByTestId('expense-rate')).toHaveTextContent('1 JPY = 173,33 VND');
    // a VND expense has no second line and no rate
    const taxi = screen.getByTestId('expense-amount-e1');
    expect(taxi).toHaveTextContent('100.000 VND');
    expect(within(taxi).queryByTestId('expense-ledger')).toBeNull();
    expect(within(taxi).queryByTestId('expense-rate')).toBeNull();
    // the day total adds the ledger (VND) amounts
    expect(screen.getByTestId('expense-day-2026-03-02')).toHaveTextContent('273.333 VND');
  });

  it('an old expense without snapshot fields is read as VND', async () => {
    vi.mocked(tripsApi.expenses).mockResolvedValue(
      list([{...expense(), currency: undefined, originalAmount: undefined, exchangeRate: undefined} as unknown as Expense]),
    );
    render();

    expect(await screen.findByTestId('expense-amount-e1')).toHaveTextContent('100.000 VND');
  });
});

describe('the default currency of the trip', () => {
  it('a new expense starts in it, and the owner can change it', async () => {
    vi.mocked(tripsApi.expenses).mockResolvedValue(list([ramen], {tripCurrency: 'JPY'}));
    render();
    const form = await openForm();

    expect(within(form).getByRole('button', {name: t('trips.expenses.form.currency')})).toHaveTextContent('JPY');

    vi.mocked(currencyApi.setTripCurrency).mockResolvedValue({tripId: 't1', currency: 'EUR', decimals: 2, ledgerCurrency: 'VND'});
    await pick(t('currency.trip.label'), /^EUR ·/);

    await waitFor(() => expect(currencyApi.setTripCurrency).toHaveBeenCalledWith('t1', 'EUR'));
    await waitFor(() => expect(vi.mocked(tripsApi.expenses).mock.calls.length).toBeGreaterThan(1)); // the list is read again
  });

  it('says so when it cannot be changed', async () => {
    vi.mocked(currencyApi.setTripCurrency).mockRejectedValue(httpError(500));
    render();
    await screen.findByText('Ramen');

    await pick(t('currency.trip.label'), /^USD ·/);

    expect(await screen.findByText(t('currency.trip.failed'))).toBeInTheDocument();
  });
});

describe('recording an expense in a currency', () => {
  it('sends the amount in that currency; the form shows what it is worth in VND today and that the rate is kept', async () => {
    vi.mocked(tripsApi.addExpense).mockResolvedValue(ramen);
    render();
    const form = await openForm();

    await pick(t('trips.expenses.form.currency'), /^JPY ·/);
    await type(form, 'Sushi', '1.000');

    expect(await within(form).findByTestId('expense-ledger-preview')).toHaveTextContent('173.333 VND');
    expect(within(form).getByTestId('rate-line')).toHaveTextContent('1 JPY = 173,33 VND');
    expect(within(form).getByText(t('trips.expenses.form.rateFixed'))).toBeInTheDocument();

    await save(form);

    await waitFor(() => expect(tripsApi.addExpense).toHaveBeenCalled());
    expect(tripsApi.addExpense).toHaveBeenCalledWith('t1', expect.objectContaining({name: 'Sushi', amount: 1000, currency: 'JPY'}));
  });

  it('a currency with decimals takes them (either separator) and rounds to its smallest unit', async () => {
    vi.mocked(tripsApi.addExpense).mockResolvedValue(ramen);
    render();
    const form = await openForm();

    await pick(t('trips.expenses.form.currency'), /^USD ·/);
    await type(form, 'Coffee', '19,9999');
    await save(form);
    await waitFor(() => expect(tripsApi.addExpense).toHaveBeenCalledTimes(1));
    expect(vi.mocked(tripsApi.addExpense).mock.calls[0][1]).toMatchObject({amount: 20, currency: 'USD'});
  });

  it('does not send an amount below the smallest unit of the currency, or one that is not a number', async () => {
    render();
    const form = await openForm();

    await pick(t('trips.expenses.form.currency'), /^USD ·/);
    await type(form, 'Gum', '0,0001');
    await save(form);
    expect(await within(form).findByText(t('trips.expenses.errors.amountInvalidDecimal'))).toBeInTheDocument();

    await userEvent.clear(within(form).getByLabelText(t('trips.expenses.form.amount')));
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), 'abc');
    await save(form);
    expect(within(form).getByLabelText(t('trips.expenses.form.amount'))).toHaveAttribute('aria-invalid', 'true');
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('a rate that cannot be loaded is explained in the form (nothing is invented) and the server decides on save', async () => {
    vi.mocked(currencyApi.rate).mockRejectedValue(httpError(503, {code: 'CURRENCY_UNAVAILABLE'}));
    render();
    const form = await openForm();

    await pick(t('trips.expenses.form.currency'), /^JPY ·/);

    expect(await within(form).findByRole('alert')).toHaveTextContent(t('currency.errors.unavailable'));
    expect(within(form).queryByTestId('expense-ledger-preview')).toBeNull();
  });

  it('VND needs no rate: no preview, no provider call', async () => {
    render();
    const form = await openForm();

    expect(within(form).queryByTestId('expense-rate-preview')).toBeNull();
    expect(currencyApi.rate).not.toHaveBeenCalled();
  });

  it('editing starts from what was PAID (original amount and currency) and keeps the currency on save', async () => {
    vi.mocked(tripsApi.updateExpense).mockResolvedValue(ramen);
    render();

    await userEvent.click(await screen.findByRole('button', {name: `${t('trips.expenses.edit')}: Ramen`}));
    const form = screen.getByRole('form', {name: t('trips.expenses.form.editTitle')});

    expect(within(form).getByLabelText(t('trips.expenses.form.amount'))).toHaveValue('1000');
    expect(within(form).getByRole('button', {name: t('trips.expenses.form.currency')})).toHaveTextContent('JPY');
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), '!');
    await save(form);

    await waitFor(() => expect(tripsApi.updateExpense).toHaveBeenCalled());
    expect(tripsApi.updateExpense).toHaveBeenCalledWith('t1', 'e2', expect.objectContaining({name: 'Ramen!', amount: 1000, currency: 'JPY'}));
  });

  it('turning a yen expense into a VND one says VND on purpose', async () => {
    vi.mocked(tripsApi.updateExpense).mockResolvedValue(expense());
    render();
    await userEvent.click(await screen.findByRole('button', {name: `${t('trips.expenses.edit')}: Ramen`}));
    const form = screen.getByRole('form', {name: t('trips.expenses.form.editTitle')});

    await pick(t('trips.expenses.form.currency'), /^VND ·/);
    await save(form);

    await waitFor(() => expect(tripsApi.updateExpense).toHaveBeenCalled());
    expect(vi.mocked(tripsApi.updateExpense).mock.calls[0][2]).toMatchObject({currency: 'VND', amount: 1000});
  });
});

describe('showing the amounts in another currency', () => {
  const inUsd = () => {
    const usd = rate('VND', 'USD');
    vi.mocked(tripsApi.expenses).mockImplementation(async (_id, filter) =>
      filter?.currency === 'USD'
        ? list([{...ramen, displayAmount: 6.67}, {...expense(), displayAmount: 3.85}], {display: {currency: 'USD', decimals: 2, rate: usd, total: 10.52}})
        : list([ramen, expense()]),
    );
    vi.mocked(tripsApi.expenseSummary).mockImplementation(async (_id, currency) =>
      currency === 'USD'
        ? summary({
            display: {
              currency: 'USD',
              decimals: 2,
              rate: usd,
              total: 10.52,
              budget: {total: 100.1},
              remaining: 89.58,
              byCategory: [
                {key: 'transport', spent: 3.85},
                {key: 'food', spent: 6.67},
              ],
              byDay: [{date: '2026-03-02', total: 10.52}],
              comparison: summary().comparison.map(c => ({...c, budget: 20.02, spent: c.key === 'food' ? 6.67 : c.key === 'transport' ? 3.85 : 0})),
            },
          })
        : summary(),
    );
  };

  it('asks the list and the summary in that currency, shows each line converted with the original under it, and the rate with its time', async () => {
    inUsd();
    render();
    await screen.findByText('Ramen');

    await pick(t('currency.display.label'), /^USD ·/);

    await waitFor(() => expect(tripsApi.expenses).toHaveBeenCalledWith('t1', expect.objectContaining({currency: 'USD'})));
    expect(tripsApi.expenseSummary).toHaveBeenCalledWith('t1', 'USD');
    const line = await screen.findByTestId('expense-amount-e2');
    await waitFor(() => expect(line).toHaveTextContent('6,67 USD'));
    expect(within(line).getByTestId('expense-original')).toHaveTextContent('1.000 JPY'); // the original is still there
    expect(screen.getByTestId('expense-amount-e1')).toHaveTextContent('3,85 USD');
    expect(screen.getByTestId('expense-day-2026-03-02')).toHaveTextContent('10,52 USD');
    expect(screen.getByTestId('display-note')).toHaveTextContent('ExchangeRate-API');
    expect(screen.getByTestId('expense-total')).toHaveTextContent('10,52 USD');
    expect(screen.getByTestId('expense-budget')).toHaveTextContent('100,10 USD');
    expect(screen.getByTestId('expense-remaining')).toHaveTextContent('89,58 USD');
  });

  it('an expense paid in the shown currency has no second line', async () => {
    const usd = rate('VND', 'USD');
    vi.mocked(tripsApi.expenses).mockResolvedValue(
      list([expense({_id: 'u1', name: 'Hotel', currency: 'USD', originalAmount: 10, amount: 260000, exchangeRate: 26000, displayAmount: 10})], {
        display: {currency: 'USD', decimals: 2, rate: usd, total: 10},
      }),
    );
    window.localStorage.setItem('displayCurrency:t1', 'USD');
    render();

    const line = await screen.findByTestId('expense-amount-u1');
    expect(line).toHaveTextContent('10,00 USD');
    expect(within(line).queryByTestId('expense-original')).toBeNull();
  });

  it('returns to the amounts as recorded with VND, and says why when the rate is not available', async () => {
    window.localStorage.setItem('displayCurrency:t1', 'USD');
    vi.mocked(tripsApi.expenses).mockRejectedValue(httpError(503, {code: 'CURRENCY_RATE_LIMITED', retryAfter: 60}));
    render();

    expect(await screen.findAllByText(t('currency.errors.busy'))).not.toHaveLength(0);

    vi.mocked(tripsApi.expenses).mockResolvedValue(list([ramen, expense()]));
    await pick(t('currency.display.label'), /^VND ·/);

    expect(await screen.findByTestId('expense-amount-e2')).toHaveTextContent('1.000 JPY');
    expect(window.localStorage.getItem('displayCurrency:t1')).toBeNull();
  });
});

describe('the currency converter of the tracker', () => {
  it('opens on the trip currency and converts to VND with the provider rate', async () => {
    vi.mocked(tripsApi.expenses).mockResolvedValue(list([ramen], {tripCurrency: 'JPY'}));
    render();
    await screen.findByText('Ramen');

    await userEvent.click(screen.getByRole('button', {name: t('currency.converter.title')}));

    const converter = await screen.findByTestId('currency-converter');
    await waitFor(() => expect(within(converter).getByTestId('convert-result')).toHaveTextContent('173 VND')); // 1 JPY
    expect(within(converter).getByRole('button', {name: t('currency.converter.from')})).toHaveTextContent('JPY');

    await userEvent.click(screen.getByRole('button', {name: t('currency.converter.title')}));
    expect(screen.queryByTestId('currency-converter')).toBeNull();
  });
});
