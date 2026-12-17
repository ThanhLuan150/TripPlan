import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {currencyApi} from '@/features/currency/api/currencyApi';
import type {ExchangeRate} from '@/features/currency/types';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripExpenses from '@/features/trips/components/TripExpenses';
import type {Expense, ExpenseSummary} from '@/features/trips/types';
import * as download from '@/lib/download';
import {httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
vi.mock('@/features/currency/api/currencyApi');

const CURRENCIES = [
  {code: 'VND', decimals: 0},
  {code: 'USD', decimals: 2},
  {code: 'JPY', decimals: 0},
  {code: 'EUR', decimals: 2},
];
// as the backend would answer (the numbers are the test's: the app holds no rate)
const rate = (from: string, to: string, value: number): ExchangeRate => ({
  from,
  to,
  rate: value,
  inverseRate: 1 / value,
  updatedAt: '2026-12-17T00:00:01.000Z',
  fetchedAt: '2026-12-17T01:00:00.000Z',
  stale: false,
  provider: {name: 'ExchangeRate-API', url: 'https://www.exchangerate-api.com/'},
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
  location: 'Da Lat',
  note: 'airport',
  createdAt: '2026-03-02T09:00:00.000Z',
  updatedAt: '2026-03-02T09:00:00.000Z',
  ...extra,
});

const summary = (extra: Partial<ExpenseSummary> = {}): ExpenseSummary => ({
  currency: 'VND',
  count: 2,
  total: 150000,
  budget: {isEstimate: true, total: 1000000, source: 'ai'},
  remaining: 850000,
  percentUsed: 15,
  status: 'ok',
  comparison: [
    {
      key: 'accommodation',
      budget: 500000,
      spent: 0,
      remaining: 500000,
      over: false,
    },
    {
      key: 'food',
      budget: 200000,
      spent: 50000,
      remaining: 150000,
      over: false,
    },
    {
      key: 'transport',
      budget: 100000,
      spent: 100000,
      remaining: 0,
      over: false,
    },
    {
      key: 'activities',
      budget: 100000,
      spent: 0,
      remaining: 100000,
      over: false,
    },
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
  byDay: [
    {date: '2026-03-02', total: 100000},
    {date: '2026-03-03', total: 50000},
  ],
  ...extra,
});

const list = (expenses: Expense[]) => ({
  currency: 'VND',
  total: expenses.reduce((s, e) => s + e.amount, 0),
  expenses,
});
const food = expense({
  _id: 'e2',
  name: 'Pho',
  amount: 50000,
  category: 'food',
  date: '2026-03-03',
  location: '',
  note: '',
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.expenses).mockResolvedValue(list([food, expense()]));
  vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary());
  vi.mocked(currencyApi.list).mockResolvedValue(CURRENCIES);
  vi.mocked(currencyApi.rate).mockImplementation(async (from, to) => rate(from, to, from === 'JPY' ? 173.3333333 : 26000));
});

const render = () => renderWithProviders(<TripExpenses tripId="t1" tripName="Da Lat" />);
// opens a DropdownSelect by its label and picks an option (the option's button sits inside the listbox)
const pick = async (label: string, option: string) => {
  await userEvent.click(screen.getByRole('button', {name: label}));
  await userEvent.click(within(await screen.findByRole('listbox', {name: label})).getByRole('button', {name: option}));
};
const open = async () => {
  await screen.findByText('Taxi');
  await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.add')}));
  return screen.getByRole('form', {name: t('trips.expenses.form.addTitle')});
};

describe('TripExpenses: list and totals', () => {
  it('shows the expenses grouped by day, newest day first, with the day totals', async () => {
    render();

    expect(await screen.findByText('Taxi')).toBeInTheDocument();
    const days = screen.getAllByTestId(/^expense-day-/).map(el => el.getAttribute('data-testid'));
    expect(days).toEqual(['expense-day-2026-03-03', 'expense-day-2026-03-02']);
    expect(within(screen.getByTestId('expense-day-2026-03-02')).getByText('Taxi')).toBeInTheDocument();
    expect(within(screen.getByTestId('expense-day-2026-03-02')).getAllByText(/100\.000 VND/)).toHaveLength(2);
    expect(screen.getByText(/Da Lat/)).toBeInTheDocument();
  });

  it('says so when there are no expenses', async () => {
    vi.mocked(tripsApi.expenses).mockResolvedValue(list([]));
    render();

    expect(await screen.findByText(t('trips.expenses.empty'))).toBeInTheDocument();
  });

  it('offers to retry when the expenses cannot be loaded', async () => {
    vi.mocked(tripsApi.expenses).mockRejectedValueOnce(httpError(500)).mockResolvedValue(list([expense()]));
    render();

    await userEvent.click(
      (
        await screen.findAllByRole('button', {
          name: t('trips.expenses.retry'),
        })
      )[0],
    );

    expect(await screen.findByText('Taxi')).toBeInTheDocument();
  });
});

describe('TripExpenses: AI budget', () => {
  it('offers to retry when the summary cannot be loaded', async () => {
    vi.mocked(tripsApi.expenseSummary).mockRejectedValueOnce(httpError(500)).mockResolvedValue(summary());
    render();
    await screen.findByText('Taxi');

    const retries = await screen.findAllByRole('button', {
      name: t('trips.expenses.retry'),
    });
    await userEvent.click(retries[retries.length - 1]);

    expect(await screen.findByTestId('expense-total')).toBeInTheDocument();
  });

  it('shows what was spent, the AI budget (marked as an estimate) and what is left', async () => {
    render();

    expect(await screen.findByTestId('expense-total')).toHaveTextContent('150.000 VND');
    expect(screen.getByTestId('expense-budget')).toHaveTextContent('1.000.000 VND');
    expect(screen.getByTestId('expense-remaining')).toHaveTextContent('850.000 VND');
    expect(screen.getByText(t('trips.budget.badge'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.expenses.summary.usedPercent', {percent: 15}))).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('warns when most of the budget is used', async () => {
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary({status: 'near', percentUsed: 85, remaining: 150000}));
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('trips.expenses.summary.nearWarning', {percent: 85}));
  });

  it('warns when the budget is exceeded and shows by how much', async () => {
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(
      summary({
        status: 'over',
        total: 1200000,
        remaining: -200000,
        percentUsed: 100,
      }),
    );
    render();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('trips.expenses.summary.overWarning', {amount: '200.000 VND'}));
    expect(screen.getByTestId('expense-remaining')).toHaveTextContent('200.000 VND');
    expect(screen.getByText(t('trips.expenses.summary.over'))).toBeInTheDocument();
  });

  it('explains there is nothing to compare with when the trip has no AI budget', async () => {
    vi.mocked(tripsApi.expenseSummary).mockResolvedValue(summary({budget: null, remaining: null, percentUsed: null, status: 'none'}));
    render();

    expect(await screen.findByText(t('trips.expenses.summary.noBudget'))).toBeInTheDocument();
    expect(screen.getByTestId('expense-budget')).toHaveTextContent('—');
    expect(screen.queryByTestId('compare-food')).toBeNull();
  });

  it('links to the budget overview page, where the charts are', async () => {
    render();

    expect((await screen.findByRole('link', {name: t('trips.expenses.overviewLink')})).getAttribute('href')).toBe('/assistant/trips/t1/budget');
    expect(screen.queryByTestId('share-food')).toBeNull();
  });
});

describe('TripExpenses: add', () => {
  const fill = async (form: HTMLElement, name: string, amount: string) => {
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), name);
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), amount);
  };

  it('adds an expense with its category, date and optional place and note, then reloads', async () => {
    vi.mocked(tripsApi.addExpense).mockResolvedValue(expense({_id: 'e3'}));
    render();
    const form = await open();

    await fill(form, '  Bun cha ', '45.000');
    await userEvent.type(within(form).getByLabelText(new RegExp(t('trips.expenses.form.location'))), 'Hanoi');
    await pick(t('trips.expenses.form.category'), t('trips.expenses.categories.shopping'));
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addExpense).toHaveBeenCalled());
    expect(tripsApi.addExpense).toHaveBeenCalledWith('t1', {
      name: 'Bun cha',
      amount: 45000,
      currency: 'VND',
      category: 'shopping',
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      location: 'Hanoi',
      note: '',
    });
    await waitFor(() => expect(screen.queryByRole('form', {name: t('trips.expenses.form.addTitle')})).toBeNull());
    expect(tripsApi.expenseSummary).toHaveBeenCalledTimes(2);
  });

  it('does not send an invalid form and shows why', async () => {
    render();
    const form = await open();

    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), '0');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    expect(within(form).getByText(t('trips.expenses.errors.nameRequired'))).toBeInTheDocument();
    expect(within(form).getByText(t('trips.expenses.errors.amountInvalid'))).toBeInTheDocument();
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('keeps what was typed when saving fails', async () => {
    vi.mocked(tripsApi.addExpense).mockRejectedValue(httpError(500));
    render();
    const form = await open();

    await fill(form, 'Keep me', '5000');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    expect(await screen.findByText(t('trips.expenses.errors.saveFailed'))).toBeInTheDocument();
    expect(within(form).getByLabelText(t('trips.expenses.form.name'))).toHaveValue('Keep me');
  });

  it('saves the day picked on the calendar', async () => {
    vi.mocked(tripsApi.addExpense).mockResolvedValue(expense({_id: 'e3'}));
    render();
    const form = await open();

    await fill(form, 'Coffee', '30000');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.date')}));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', {name: '15'}));
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addExpense).toHaveBeenCalled());
    expect(vi.mocked(tripsApi.addExpense).mock.calls[0][1].date).toMatch(/-15$/);
  });

  it('rejects a note that is too long', async () => {
    render();
    const form = await open();

    await fill(form, 'Lunch', '5000');
    fireEvent.change(form.querySelector('#expense-note')!, {
      target: {value: 'x'.repeat(505)},
    });
    fireEvent.change(form.querySelector('#expense-location')!, {
      target: {value: 'x'.repeat(205)},
    });
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    expect(form.querySelector('#expense-note')).toHaveAttribute('aria-invalid', 'true');
    expect(form.querySelector('#expense-location')).toHaveAttribute('aria-invalid', 'true');
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('cancel closes the form without saving', async () => {
    render();
    const form = await open();

    await userEvent.click(within(form).getByRole('button', {name: t('common.cancel')}));

    expect(screen.queryByRole('form', {name: t('trips.expenses.form.addTitle')})).toBeNull();
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('never calls the budget estimate api', async () => {
    vi.mocked(tripsApi.addExpense).mockResolvedValue(expense());
    render();
    const form = await open();
    await fill(form, 'X', '10');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addExpense).toHaveBeenCalled());
    expect(tripsApi.updateBudgetEstimate).not.toHaveBeenCalled();
    expect(tripsApi.estimateBudget).not.toHaveBeenCalled();
  });
});

describe('TripExpenses: edit and delete', () => {
  it('edits an expense: the form starts with its values and saves the changes', async () => {
    vi.mocked(tripsApi.updateExpense).mockResolvedValue(expense({name: 'Grab'}));
    render();
    await userEvent.click(
      await screen.findByRole('button', {
        name: `${t('trips.expenses.edit')}: Taxi`,
      }),
    );

    const form = screen.getByRole('form', {
      name: t('trips.expenses.form.editTitle'),
    });
    const name = within(form).getByLabelText(t('trips.expenses.form.name'));
    expect(name).toHaveValue('Taxi');
    expect(within(form).getByLabelText(t('trips.expenses.form.amount'))).toHaveValue('100000');
    await userEvent.clear(name);
    await userEvent.type(name, 'Grab');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.updateExpense).toHaveBeenCalled());
    expect(tripsApi.updateExpense).toHaveBeenCalledWith('t1', 'e1', {
      name: 'Grab',
      amount: 100000,
      currency: 'VND',
      category: 'transport',
      date: '2026-03-02',
      location: 'Da Lat',
      note: 'airport',
    });
    expect(tripsApi.addExpense).not.toHaveBeenCalled();
  });

  it('asks before deleting (no window.confirm) and deletes on confirm', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    vi.mocked(tripsApi.removeExpense).mockResolvedValue({});
    render();
    await userEvent.click(
      await screen.findByRole('button', {
        name: `${t('trips.expenses.remove')}: Taxi`,
      }),
    );

    expect(await screen.findByText(t('trips.expenses.deleteTitle'))).toBeInTheDocument();
    expect(tripsApi.removeExpense).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', {name: t('common.delete')}));

    await waitFor(() => expect(tripsApi.removeExpense).toHaveBeenCalledWith('t1', 'e1'));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('cancelling the confirmation deletes nothing', async () => {
    render();
    await userEvent.click(
      await screen.findByRole('button', {
        name: `${t('trips.expenses.remove')}: Taxi`,
      }),
    );
    await userEvent.click(await screen.findByRole('button', {name: t('common.cancel')}));

    expect(tripsApi.removeExpense).not.toHaveBeenCalled();
  });

  it('says so when the delete fails', async () => {
    vi.mocked(tripsApi.removeExpense).mockRejectedValue(httpError(500));
    render();
    await userEvent.click(
      await screen.findByRole('button', {
        name: `${t('trips.expenses.remove')}: Taxi`,
      }),
    );
    await userEvent.click(await screen.findByRole('button', {name: t('common.delete')}));

    expect(await screen.findByText(t('trips.expenses.errors.deleteFailed'))).toBeInTheDocument();
  });
});

describe('TripExpenses: filters', () => {
  it('filters by category and shows the total of the filtered list', async () => {
    render();
    await screen.findByText('Taxi');
    vi.mocked(tripsApi.expenses).mockResolvedValue(list([food]));

    await pick(t('trips.expenses.filters.category'), t('trips.expenses.categories.food'));

    await waitFor(() =>
      expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {
        category: 'food',
      }),
    );
    expect(await screen.findByTestId('expense-filtered-total')).toHaveTextContent('50.000 VND');
    expect(screen.queryByText('Taxi')).toBeNull();
  });

  it('filters by one of the days that have expenses, and clears the filters', async () => {
    render();
    await screen.findByText('Taxi');

    await pick(t('trips.expenses.filters.day'), '2/3/2026');

    await waitFor(() =>
      expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {
        from: '2026-03-02',
        to: '2026-03-02',
      }),
    );
    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.filters.clear')}));
    await waitFor(() => expect(tripsApi.expenses).toHaveBeenLastCalledWith('t1', {}));
  });

  it('tells apart "no expenses" from "no expense matches"', async () => {
    render();
    await screen.findByText('Taxi');
    vi.mocked(tripsApi.expenses).mockResolvedValue(list([]));

    await pick(t('trips.expenses.filters.category'), t('trips.expenses.categories.shopping'));

    expect(await screen.findByText(t('trips.expenses.emptyFiltered'))).toBeInTheDocument();
  });
});

describe('TripExpenses: PDF report', () => {
  it('downloads the report', async () => {
    const blob = new Blob(['pdf']);
    vi.mocked(tripsApi.exportExpensesPdf).mockResolvedValue(blob);
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {});
    render();
    await screen.findByText('Taxi');

    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.exportPdf')}));

    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(tripsApi.exportExpensesPdf).toHaveBeenCalledWith('t1', expect.any(String));
    expect(save.mock.calls[0][0]).toBe(blob);
    expect(save.mock.calls[0][1]).toMatch(/\.pdf$/);
  });

  it('says so when the export fails', async () => {
    vi.mocked(tripsApi.exportExpensesPdf).mockRejectedValue(httpError(500));
    render();
    await screen.findByText('Taxi');

    await userEvent.click(screen.getByRole('button', {name: t('trips.expenses.exportPdf')}));

    expect(await screen.findByText(t('trips.expenses.errors.exportFailed'))).toBeInTheDocument();
  });
});
