import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import BudgetOverviewPage from '@/features/trips/pages/BudgetOverviewPage';
import type {ExpenseSummary} from '@/features/trips/types';
import * as download from '@/lib/download';
import {currentPath, httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const summary = (extra: Partial<ExpenseSummary> = {}): ExpenseSummary => ({
  currency: 'VND',
  count: 2,
  total: 150000,
  budget: {isEstimate: true, total: 1000000, source: 'ai'},
  remaining: 850000,
  percentUsed: 15,
  status: 'ok',
  comparison: [
    {key: 'accommodation', budget: 500000, spent: 0, remaining: 500000, over: false},
    {key: 'food', budget: 200000, spent: 50000, remaining: 150000, over: false},
    {key: 'transport', budget: 100000, spent: 100000, remaining: 0, over: false},
    {key: 'activities', budget: 100000, spent: 0, remaining: 100000, over: false},
    {key: 'other', budget: 100000, spent: 0, remaining: 100000, over: false},
  ],
  byCategory: [
    {key: 'transport', spent: 100000},
    {key: 'accommodation', spent: 0},
    {key: 'food', spent: 50000},
    {key: 'activities', spent: 0},
    {key: 'shopping', spent: 0},
    {key: 'other', spent: 0},
  ],
  byDay: [{date: '2026-03-02', total: 150000}],
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.get).mockResolvedValue({nameTrip: 'Da Lat 3 days', location: 'Lam Dong'} as never);
  vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary());
});

const render = () => renderWithProviders(<BudgetOverviewPage />, {route: '/assistant/trips/t1/budget', path: '/assistant/trips/:idTrip/budget'});

describe('BudgetOverviewPage', () => {
  it('shows the trip, what was spent, the AI budget (an estimate) and what is left', async () => {
    render();

    expect(await screen.findByRole('heading', {name: t('trips.expenses.overview.title')})).toBeInTheDocument();
    expect(await screen.findByText('Da Lat 3 days')).toBeInTheDocument();
    expect(await screen.findByTestId('expense-total')).toHaveTextContent('150.000 VND');
    expect(screen.getByTestId('expense-budget')).toHaveTextContent('1.000.000 VND');
    expect(screen.getByTestId('expense-remaining')).toHaveTextContent('850.000 VND');
    expect(screen.getByText(t('trips.budget.badge'))).toBeInTheDocument();
    expect(tripsApi.expenseSummary).toHaveBeenCalledWith('t1');
  });

  it('charts the spending by category and against the budget', async () => {
    render();

    expect(await screen.findByTestId('share-food')).toHaveTextContent('33%');
    expect(screen.queryByTestId('share-shopping')).toBeNull();
    expect(screen.getByTestId('compare-food')).toHaveTextContent('50.000 / 200.000');
    expect(screen.getAllByRole('img').length).toBeGreaterThan(4);
  });

  it('marks a category that went over its budget', async () => {
    const data = summary();
    data.comparison[2] = {key: 'transport', budget: 100000, spent: 150000, remaining: -50000, over: true};
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(data);
    render();

    expect((await screen.findByTestId('compare-transport')).querySelector('.text-rose-600')).not.toBeNull();
  });

  it('warns when the budget is close to used up and when it is exceeded', async () => {
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary({status: 'near', percentUsed: 85, remaining: 150000}));
    const first = render();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('trips.expenses.summary.nearWarning', {percent: 85}));
    first.unmount();

    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary({status: 'over', total: 1200000, remaining: -200000, percentUsed: 100}));
    render();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('trips.expenses.summary.overWarning', {amount: '200.000 VND'}));
  });

  it('explains there is no AI budget to compare with, and has no comparison chart', async () => {
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary({budget: null, remaining: null, percentUsed: null, status: 'none'}));
    render();

    expect(await screen.findByText(t('trips.expenses.summary.noBudget'))).toBeInTheDocument();
    expect(screen.queryByTestId('compare-food')).toBeNull();
    expect(screen.getByTestId('share-food')).toBeInTheDocument();
  });

  it('copes with a category that has no budget and a budget without a percentage', async () => {
    const data = summary({percentUsed: null, status: 'near'});
    data.comparison.push({key: 'shopping', budget: null, spent: 20000, remaining: null, over: false} as never);
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(data);
    render();

    expect(await screen.findByTestId('compare-shopping')).toHaveTextContent('20.000 / 0');
    expect(screen.getByRole('alert')).toHaveTextContent(t('trips.expenses.summary.nearWarning', {percent: 0}));
  });

  it('says so when nothing was spent yet', async () => {
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary({count: 0, total: 0, remaining: 1000000, percentUsed: 0, byCategory: [], byDay: []}));
    render();

    expect(await screen.findByText(t('trips.expenses.empty'))).toBeInTheDocument();
  });

  it('offers to retry when the summary cannot be loaded', async () => {
    vi.mocked(tripsApi.expenseSummary).mockRejectedValueOnce(httpError(500)).mockResolvedValue(summary());
    render();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.expenses.retry')}));

    expect(await screen.findByTestId('expense-total')).toBeInTheDocument();
  });

  it('downloads the PDF report, and says so when it fails', async () => {
    const blob = new Blob(['pdf']);
    vi.mocked(tripsApi.exportExpensesPdf).mockResolvedValueOnce(blob).mockRejectedValueOnce(httpError(500));
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {});
    render();
    await screen.findByTestId('expense-total');

    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.exportPdf')}));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(tripsApi.exportExpensesPdf).toHaveBeenCalledWith('t1', expect.any(String));
    expect(save.mock.calls[0][0]).toBe(blob);

    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.exportPdf')}));
    expect(await screen.findByText(t('trips.expenses.errors.exportFailed'))).toBeInTheDocument();
  });

  it('goes back to the trip, where the expenses are managed', async () => {
    render();
    await screen.findByTestId('expense-total');

    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.overview.manage')}));
    expect(await currentPath()).toBe('/assistant/trips/t1');
  });

  it('the back button also returns to the trip', async () => {
    render();
    await userEvent.click(await screen.findByRole('button', {name: t('trips.expenses.overview.back')}));
    expect(await currentPath()).toBe('/assistant/trips/t1');
  });
});
