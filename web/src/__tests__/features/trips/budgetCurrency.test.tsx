// TRIP-006: the summary and the AI budget shown in a currency the user chooses (the VND figures never change)
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {currencyApi} from '@/features/currency/api/currencyApi';
import type {ExchangeRate} from '@/features/currency/types';
import {tripsApi} from '@/features/trips/api/tripsApi';
import BudgetEstimatePanel from '@/features/trips/components/BudgetEstimatePanel';
import ExpenseSummaryCard from '@/features/trips/components/ExpenseSummaryCard';
import BudgetOverviewPage from '@/features/trips/pages/BudgetOverviewPage';
import type {BudgetEstimate, ExpenseSummary} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
vi.mock('@/features/currency/api/currencyApi');

const usd: ExchangeRate = {
  from: 'VND',
  to: 'USD',
  rate: 0.0000385,
  inverseRate: 25974,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: ''},
};
const keys = ['accommodation', 'food', 'transport', 'activities', 'other'] as const;
const estimate = (display = false, extra: Partial<BudgetEstimate> = {}): BudgetEstimate => ({
  id: 'e1',
  isEstimate: true,
  currency: 'VND',
  travelers: 2,
  spendingLevel: 'moderate',
  categories: keys.map(key => ({key, amount: key === 'accommodation' ? 1000000 : 300000, note: ''})),
  total: 2200000,
  assumptions: ['a'],
  source: 'ai',
  updatedAt: '2026-11-27T00:00:00.000Z',
  ...(display && {
    display: {
      currency: 'USD',
      decimals: 2,
      rate: usd,
      total: 84.7,
      categories: keys.map(key => ({key, amount: key === 'accommodation' ? 38.5 : 11.55})),
    },
  }),
  ...extra,
});
const base: ExpenseSummary = {
  currency: 'VND',
  count: 1,
  total: 260000,
  budget: {isEstimate: true, total: 2600000, source: 'ai'},
  remaining: 2340000,
  percentUsed: 10,
  status: 'ok',
  comparison: keys.map(key => ({key, budget: 520000, spent: key === 'transport' ? 260000 : 0, remaining: 0, over: false})),
  byCategory: [{key: 'transport', spent: 260000}],
  byDay: [{date: '2026-03-02', total: 260000}],
};
const shown: ExpenseSummary = {
  ...base,
  display: {
    currency: 'USD',
    decimals: 2,
    rate: usd,
    total: 10.01,
    budget: {total: 100.1},
    remaining: 90.09,
    byCategory: [{key: 'transport', spent: 10.01}],
    byDay: [{date: '2026-03-02', total: 10.01}],
    comparison: keys.map(key => ({key, budget: 20.02, spent: key === 'transport' ? 10.01 : 0, remaining: 10.01, over: false})),
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  vi.mocked(currencyApi.list).mockResolvedValue([
    {code: 'VND', decimals: 0},
    {code: 'USD', decimals: 2},
  ]);
});

const pickDisplay = async (code = 'USD') => {
  await userEvent.click(screen.getByRole('button', {name: t('currency.display.label')}));
  await userEvent.click(within(await screen.findByRole('listbox', {name: t('currency.display.label')})).getByRole('button', {name: new RegExp(`^${code} ·`)}));
};

describe('ExpenseSummaryCard in another currency', () => {
  it('without a display currency it is what it always was', () => {
    renderWithProviders(<ExpenseSummaryCard summary={base} />);

    expect(screen.getByTestId('expense-total')).toHaveTextContent('260.000 VND');
    expect(screen.getByTestId('expense-budget')).toHaveTextContent('2.600.000 VND');
    expect(screen.queryByTestId('rate-note')).toBeNull();
  });

  it('shows every figure in the chosen currency with the rate and its time, and keeps the status of the budget', () => {
    renderWithProviders(<ExpenseSummaryCard summary={shown} />);

    expect(screen.getByTestId('expense-total')).toHaveTextContent('10,01 USD');
    expect(screen.getByTestId('expense-budget')).toHaveTextContent('100,10 USD');
    expect(screen.getByTestId('expense-remaining')).toHaveTextContent('90,09 USD');
    expect(screen.getByTestId('compare-transport')).toHaveTextContent('10,01 USD'.replace(' USD', '') + ' / 20,02');
    expect(screen.getByTestId('share-transport')).toHaveTextContent('10,01 USD · 100%');
    expect(screen.getByTestId('rate-line')).toHaveTextContent('1 VND = 0,0000385 USD');
    expect(screen.getByTestId('rate-updated')).toBeInTheDocument();
    expect(screen.getByText(t('trips.expenses.summary.usedPercent', {percent: 10}), {selector: 'p'})).toBeInTheDocument();
  });

  it('a budget that is over stays over, with the amount over in that currency', () => {
    const over: ExpenseSummary = {
      ...shown,
      status: 'over',
      remaining: -100,
      display: {...shown.display!, remaining: -3.85},
    };
    renderWithProviders(<ExpenseSummaryCard summary={over} />);

    expect(screen.getByRole('alert')).toHaveTextContent('3,85 USD');
  });
});

describe('BudgetEstimatePanel in another currency', () => {
  it('shows each category and the total converted under the VND estimate, with the rate; nothing stored changes', async () => {
    window.localStorage.setItem('displayCurrency:t1', 'USD');
    vi.mocked(tripsApi.budgetEstimate).mockResolvedValue(estimate(true));
    renderWithProviders(<BudgetEstimatePanel tripId="t1" />);

    await waitFor(() => expect(tripsApi.budgetEstimate).toHaveBeenCalledWith('t1', 'USD'));
    expect(await screen.findByTestId('budget-total')).toHaveTextContent('2.200.000 VND');
    expect(screen.getByTestId('budget-shown-total')).toHaveTextContent('≈ 84,70 USD');
    expect(screen.getByTestId('budget-shown-accommodation')).toHaveTextContent('≈ 38,50 USD');
    expect(screen.getByTestId('budget-shown-food')).toHaveTextContent('≈ 11,55 USD');
    expect(screen.getByTestId('budget-shown')).toHaveTextContent('1 VND = 0,0000385 USD');
  });

  it('changing the currency asks again; VND asks as before and shows nothing extra', async () => {
    vi.mocked(tripsApi.budgetEstimate).mockImplementation(async (_id, currency) => estimate(currency === 'USD'));
    renderWithProviders(<BudgetEstimatePanel tripId="t1" />);
    await screen.findByTestId('budget-total');
    expect(tripsApi.budgetEstimate).toHaveBeenCalledWith('t1');
    expect(screen.queryByTestId('budget-shown')).toBeNull();

    await pickDisplay('USD');
    expect(await screen.findByTestId('budget-shown-total')).toHaveTextContent('84,70 USD');

    await pickDisplay('VND');
    await waitFor(() => expect(screen.queryByTestId('budget-shown')).toBeNull());
  });

  it('editing the amounts works on the VND amounts and the converted figures come back after saving', async () => {
    window.localStorage.setItem('displayCurrency:t1', 'USD');
    vi.mocked(tripsApi.budgetEstimate).mockResolvedValue(estimate(true));
    vi.mocked(tripsApi.updateBudgetEstimate).mockResolvedValue(estimate(false, {source: 'manual'}));
    renderWithProviders(<BudgetEstimatePanel tripId="t1" />);
    await screen.findByTestId('budget-total');

    await userEvent.click(screen.getByRole('button', {name: t('trips.budget.edit')}));
    expect(screen.queryByTestId('budget-shown')).toBeNull(); // editing: only VND inputs
    await userEvent.click(screen.getByRole('button', {name: t('trips.budget.save')}));

    await waitFor(() => expect(tripsApi.updateBudgetEstimate).toHaveBeenCalled());
    expect(vi.mocked(tripsApi.updateBudgetEstimate).mock.calls[0]![1].every(c => Number.isInteger(c.amount))).toBe(true);
    await waitFor(() => expect(vi.mocked(tripsApi.budgetEstimate).mock.calls.length).toBeGreaterThan(1)); // asked again for the converted figures
  });

  it('explains why a rate is missing instead of showing the estimate wrongly', async () => {
    window.localStorage.setItem('displayCurrency:t1', 'USD');
    vi.mocked(tripsApi.budgetEstimate).mockRejectedValue(httpError(503, {code: 'CURRENCY_UNAVAILABLE'}));
    renderWithProviders(<BudgetEstimatePanel tripId="t1" />);

    expect(await screen.findByText(t('currency.errors.unavailable'))).toBeInTheDocument();
  });
});

describe('BudgetOverviewPage in another currency', () => {
  const page = () => renderWithProviders(<BudgetOverviewPage />, {route: '/assistant/trips/t1/budget', path: '/assistant/trips/:idTrip/budget'});

  it('has the currency picker, asks the report in the chosen currency and shows it with its rate', async () => {
    vi.mocked(tripsApi.expenseSummary).mockImplementation(async (_id, currency) => (currency === 'USD' ? shown : base));
    page();
    expect(await screen.findByTestId('expense-total')).toHaveTextContent('260.000 VND');

    await pickDisplay('USD');

    await waitFor(() => expect(screen.getByTestId('expense-total')).toHaveTextContent('10,01 USD'));
    expect(tripsApi.expenseSummary).toHaveBeenCalledWith('t1', 'USD');
    expect(screen.getByTestId('rate-note')).toBeInTheDocument();
  });

  it('says why the report cannot be shown in that currency, and offers to try again', async () => {
    window.localStorage.setItem('displayCurrency:t1', 'USD');
    vi.mocked(tripsApi.expenseSummary).mockRejectedValueOnce(httpError(503, {code: 'CURRENCY_RATE_LIMITED', retryAfter: 60})).mockResolvedValue(shown);
    page();

    expect(await screen.findByText(t('currency.errors.busy'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.retry')}));
    expect(await screen.findByTestId('expense-total')).toHaveTextContent('10,01 USD');
  });
});
