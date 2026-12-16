import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import GroupExpenses from '@/features/trips/components/GroupExpenses';
import type {Settlement, SplitExpense, SplitOverview, TripMembers, TripPerson, TripRole} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const person = (id: string, fullname: string): TripPerson => ({id, fullname, username: id, image: ''});
const OWNER = person('o', 'Chủ Nhà');
const LAN = person('l', 'Lan Anh');
const MINH = person('m', 'Minh Khoa');

const people = (me: string): TripMembers => ({
  role: 'owner',
  me,
  maxMembers: 20,
  owner: {...OWNER, role: 'owner'},
  members: [
    {...LAN, role: 'edit'},
    {...MINH, role: 'view'},
  ],
});

const dinner: SplitExpense = {
  _id: 'e1',
  tripId: 't1',
  name: 'Dinner',
  amount: 90000,
  category: 'food',
  date: '2026-03-02',
  location: 'Da Lat',
  note: 'hotpot',
  splitType: 'equal',
  paidBy: OWNER,
  createdBy: LAN,
  shares: [
    {user: OWNER, amount: 30000},
    {user: LAN, amount: 30000},
    {user: MINH, amount: 30000},
  ],
  createdAt: '2026-03-02T09:00:00.000Z',
  updatedAt: '2026-03-02T09:00:00.000Z',
};
const taxi: SplitExpense = {
  ...dinner,
  _id: 'e2',
  name: 'Taxi',
  amount: 60000,
  category: 'transport',
  date: '2026-03-03',
  location: '',
  note: '',
  createdBy: OWNER,
  splitType: 'custom',
  paidBy: LAN,
  shares: [
    {user: OWNER, amount: 20000},
    {user: MINH, amount: 40000},
  ],
};

const overview = (extra: Partial<SplitOverview> = {}): SplitOverview => ({
  tripId: 't1',
  currency: 'VND',
  count: 2,
  total: 150000,
  settledAmount: 0,
  members: [
    {user: OWNER, paid: 90000, owed: 50000, sent: 0, received: 0, net: 40000, status: 'owed', isMember: true},
    {user: LAN, paid: 60000, owed: 30000, sent: 0, received: 0, net: 30000, status: 'owed', isMember: true},
    {user: MINH, paid: 0, owed: 70000, sent: 0, received: 0, net: -70000, status: 'owes', isMember: true},
  ],
  debts: [
    {from: MINH, to: OWNER, amount: 40000},
    {from: MINH, to: LAN, amount: 30000},
  ],
  mine: [],
  allSettled: false,
  ...extra,
});
const paid: Settlement = {
  id: 's1',
  tripId: 't1',
  from: MINH,
  to: OWNER,
  amount: 10000,
  note: 'cash',
  status: 'paid',
  createdBy: MINH,
  voidedBy: null,
  voidedAt: null,
  createdAt: '2026-03-04T09:00:00.000Z',
};
const voided: Settlement = {...paid, id: 's2', amount: 5000, note: '', status: 'voided', voidedBy: OWNER, voidedAt: '2026-03-05T09:00:00.000Z'};

const list = (expenses: SplitExpense[]) => ({
  tripId: 't1',
  currency: 'VND',
  total: expenses.reduce((s, e) => s + e.amount, 0),
  expenses,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.members).mockResolvedValue(people('o'));
  vi.mocked(tripsApi.splitExpenses).mockResolvedValue(list([taxi, dinner]));
  vi.mocked(tripsApi.splitBalances).mockResolvedValue(overview());
  vi.mocked(tripsApi.settlements).mockResolvedValue([paid, voided]);
});

const render = (role: TripRole = 'owner') => renderWithProviders(<GroupExpenses tripId="t1" role={role} />);
const pick = async (label: string, option: string) => {
  await userEvent.click(screen.getByRole('button', {name: label}));
  await userEvent.click(within(await screen.findByRole('listbox', {name: label})).getByRole('button', {name: option}));
};
const openForm = async () => {
  await screen.findByText('Dinner');
  await waitFor(() => expect(screen.getByRole('button', {name: t('trips.split.add')})).toBeEnabled());
  await userEvent.click(screen.getByRole('button', {name: t('trips.split.add')}));
  return screen.getByRole('form', {name: t('trips.split.form.addTitle')});
};
const tab = (name: 'expenses' | 'balances' | 'history') =>
  userEvent.click(screen.getByRole('tab', {name: t(`trips.split.tabs.${name}`)}));

describe('GroupExpenses: expenses', () => {
  it('lists the group expenses by day with who paid and how they are split', async () => {
    render();

    expect(await screen.findByText('Dinner')).toBeInTheDocument();
    expect(screen.getByText('Taxi')).toBeInTheDocument();
    expect(screen.getByTestId('split-list-total')).toHaveTextContent('150.000 VND');
    const dinnerRow = screen.getByTestId('split-expense-e1');
    expect(dinnerRow).toHaveTextContent(t('trips.split.paidBy', {name: 'Chủ Nhà'}));
    expect(dinnerRow).toHaveTextContent(t('trips.split.splitType.equal'));
    expect(dinnerRow).toHaveTextContent(t('trips.split.people', {count: 3}));
    expect(screen.getByTestId('split-expense-e2')).toHaveTextContent(t('trips.split.splitType.custom'));
  });

  it('shows the detail of an expense: who paid and what everybody owes', async () => {
    render();
    await screen.findByText('Dinner');

    expect(screen.queryByTestId('split-detail-e1')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: `${t('trips.split.showDetails')}: Dinner`}));

    const detail = screen.getByTestId('split-detail-e1');
    expect(detail).toHaveTextContent(t('trips.split.detail.paid', {name: 'Chủ Nhà'}));
    expect(detail).toHaveTextContent(t('trips.split.detail.share', {name: 'Minh Khoa'}));
    expect(detail).toHaveTextContent(t('trips.split.addedBy', {name: 'Lan Anh'}));
    expect(detail).toHaveTextContent('hotpot');
    await userEvent.click(screen.getByRole('button', {name: `${t('trips.split.hideDetails')}: Dinner`}));
    expect(screen.queryByTestId('split-detail-e1')).not.toBeInTheDocument();
  });

  it('says so when there are none, and offers a retry when loading fails', async () => {
    vi.mocked(tripsApi.splitExpenses).mockResolvedValueOnce(list([]));
    const first = render();
    expect(await screen.findByText(t('trips.split.empty'))).toBeInTheDocument();
    first.unmount();

    vi.mocked(tripsApi.splitExpenses).mockRejectedValueOnce(httpError(500));
    render();
    await userEvent.click(await screen.findByRole('button', {name: t('trips.expenses.retry')}));
    expect(await screen.findByText('Dinner')).toBeInTheDocument();
    expect(tripsApi.splitExpenses).toHaveBeenCalledTimes(3);
  });
});

describe('GroupExpenses: add an expense', () => {
  it('equal split: everybody by default, the payer is the caller, and the shares are previewed', async () => {
    vi.mocked(tripsApi.addSplitExpense).mockResolvedValue(dinner);
    render();
    const form = await openForm();

    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), 'Hotel');
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), '100000');
    // 100000 / 3 = 33334 + 33333 + 33333
    expect(within(form).getAllByText('33.334 VND')).toHaveLength(1);
    expect(within(form).getAllByText('33.333 VND')).toHaveLength(2);
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addSplitExpense).toHaveBeenCalledTimes(1));
    expect(tripsApi.addSplitExpense).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({name: 'Hotel', amount: 100000, splitType: 'equal', paidBy: 'o', participants: ['o', 'l', 'm']}),
    );
    // the form closes and the lists are read again
    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument());
    await waitFor(() => expect(tripsApi.splitBalances).toHaveBeenCalledTimes(2));
  });

  it('equal split among some people, paid by someone else', async () => {
    vi.mocked(tripsApi.addSplitExpense).mockResolvedValue(dinner);
    render();
    const form = await openForm();

    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), 'Taxi');
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), '50000');
    await pick(t('trips.split.form.paidBy'), 'Lan Anh');
    await userEvent.click(within(form).getByRole('checkbox', {name: 'Minh Khoa'}));
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addSplitExpense).toHaveBeenCalled());
    expect(tripsApi.addSplitExpense).toHaveBeenCalledWith('t1', expect.objectContaining({paidBy: 'l', participants: ['o', 'l']}));
  });

  it('custom split: an amount for each person and a live count of what is left', async () => {
    vi.mocked(tripsApi.addSplitExpense).mockResolvedValue(taxi);
    render();
    const form = await openForm();

    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), 'Gifts');
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), '100000');
    await userEvent.click(within(form).getByRole('radio', {name: t('trips.split.splitType.custom')}));
    await userEvent.click(within(form).getByRole('checkbox', {name: 'Minh Khoa'}));
    await userEvent.type(within(form).getByLabelText(t('trips.split.form.shareOf', {name: 'Chủ Nhà'})), '70000');
    expect(within(form).getByTestId('split-remaining')).toHaveTextContent(t('trips.split.form.remainingLeft', {amount: '30.000 VND'}));

    // not saved while the shares do not add up
    await userEvent.type(within(form).getByLabelText(t('trips.split.form.shareOf', {name: 'Lan Anh'})), '20000');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));
    expect(await within(form).findByText(t('trips.split.errors.sharesMismatch'))).toBeInTheDocument();
    expect(tripsApi.addSplitExpense).not.toHaveBeenCalled();

    await userEvent.clear(within(form).getByLabelText(t('trips.split.form.shareOf', {name: 'Lan Anh'})));
    await userEvent.type(within(form).getByLabelText(t('trips.split.form.shareOf', {name: 'Lan Anh'})), '30000');
    expect(within(form).getByTestId('split-remaining')).toHaveTextContent(t('trips.split.form.remainingZero'));
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addSplitExpense).toHaveBeenCalled());
    expect(tripsApi.addSplitExpense).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({
        splitType: 'custom',
        amount: 100000,
        participants: [
          {userId: 'o', amount: 70000},
          {userId: 'l', amount: 30000},
        ],
      }),
    );
  });

  it('validates the form, and keeps what was typed when saving fails', async () => {
    vi.mocked(tripsApi.addSplitExpense).mockRejectedValue(httpError(400, {message: 'The shares add up to 1'}));
    render();
    const form = await openForm();

    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));
    expect(await within(form).findByText(t('trips.expenses.errors.nameRequired'))).toBeInTheDocument();
    expect(within(form).getByText(t('trips.expenses.errors.amountInvalid'))).toBeInTheDocument();
    // nobody chosen
    for (const name of ['Chủ Nhà', 'Lan Anh', 'Minh Khoa']) {
      await userEvent.click(within(form).getByRole('checkbox', {name}));
    }
    expect(await within(form).findByText(t('trips.split.errors.participantsRequired'))).toBeInTheDocument();
    expect(tripsApi.addSplitExpense).not.toHaveBeenCalled();

    await userEvent.click(within(form).getByRole('checkbox', {name: 'Lan Anh'}));
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), 'Hotel');
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.amount')), '100');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.addSplitExpense).toHaveBeenCalled());
    expect(await screen.findByText(t('trips.split.errors.saveFailed'))).toBeInTheDocument();
    expect(within(screen.getByRole('form')).getByLabelText(t('trips.expenses.form.name'))).toHaveValue('Hotel');
    await userEvent.click(within(form).getByRole('button', {name: t('common.cancel')}));
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('edits an expense with its shares filled in', async () => {
    vi.mocked(tripsApi.updateSplitExpense).mockResolvedValue(taxi);
    render();
    await screen.findByText('Taxi');

    await userEvent.click(screen.getByRole('button', {name: `${t('trips.expenses.edit')}: Taxi`}));
    const form = screen.getByRole('form', {name: t('trips.split.form.editTitle')});
    expect(within(form).getByLabelText(t('trips.expenses.form.name'))).toHaveValue('Taxi');
    expect(within(form).getByLabelText(t('trips.split.form.shareOf', {name: 'Minh Khoa'}))).toHaveValue('40000');
    await userEvent.clear(within(form).getByLabelText(t('trips.expenses.form.name')));
    await userEvent.type(within(form).getByLabelText(t('trips.expenses.form.name')), 'Grab');
    await userEvent.click(within(form).getByRole('button', {name: t('trips.expenses.form.save')}));

    await waitFor(() => expect(tripsApi.updateSplitExpense).toHaveBeenCalled());
    expect(tripsApi.updateSplitExpense).toHaveBeenCalledWith(
      't1',
      'e2',
      expect.objectContaining({
        name: 'Grab',
        splitType: 'custom',
        paidBy: 'l',
        participants: [
          {userId: 'o', amount: 20000},
          {userId: 'm', amount: 40000},
        ],
      }),
    );
  });
});

describe('GroupExpenses: delete and permissions', () => {
  it('asks before deleting an expense, in the app (no browser dialog)', async () => {
    vi.mocked(tripsApi.removeSplitExpense).mockResolvedValue({});
    const confirm = vi.spyOn(window, 'confirm');
    render();
    await screen.findByText('Dinner');

    await userEvent.click(screen.getByRole('button', {name: `${t('trips.expenses.remove')}: Dinner`}));
    expect(tripsApi.removeSplitExpense).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', {name: t('common.delete')}));

    await waitFor(() => expect(tripsApi.removeSplitExpense).toHaveBeenCalledWith('t1', 'e1'));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('cancelling the confirmation deletes nothing', async () => {
    render();
    await screen.findByText('Dinner');

    await userEvent.click(screen.getByRole('button', {name: `${t('trips.expenses.remove')}: Dinner`}));
    await userEvent.click(screen.getByRole('button', {name: t('common.cancel')}));

    expect(tripsApi.removeSplitExpense).not.toHaveBeenCalled();
  });

  it('a member can change only the expenses they added; the owner can change all', async () => {
    vi.mocked(tripsApi.members).mockResolvedValue({...people('m'), role: 'view'});
    const member = render('view');
    await screen.findByText('Dinner');
    // Minh added nothing: no edit or delete buttons at all, but details are there
    await waitFor(() => expect(tripsApi.members).toHaveBeenCalled());
    expect(screen.queryByRole('button', {name: new RegExp(t('trips.expenses.edit'))})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: new RegExp(t('trips.expenses.remove'))})).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: `${t('trips.split.showDetails')}: Dinner`})).toBeInTheDocument();
    member.unmount();

    vi.mocked(tripsApi.members).mockResolvedValue({...people('l'), role: 'edit'});
    const author = render('edit');
    await screen.findByText('Dinner');
    // Lan added "Dinner" only
    expect(await screen.findByRole('button', {name: `${t('trips.expenses.edit')}: Dinner`})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: `${t('trips.expenses.edit')}: Taxi`})).not.toBeInTheDocument();
    author.unmount();

    render('owner');
    await screen.findByText('Dinner');
    expect(await screen.findByRole('button', {name: `${t('trips.expenses.edit')}: Dinner`})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: `${t('trips.expenses.edit')}: Taxi`})).toBeInTheDocument();
  });

  it('every role can add a group expense', async () => {
    vi.mocked(tripsApi.members).mockResolvedValue({...people('m'), role: 'view'});
    render('view');
    await screen.findByText('Dinner');
    await waitFor(() => expect(screen.getByRole('button', {name: t('trips.split.add')})).toBeEnabled());
  });
});

describe('GroupExpenses: balances and marking debts as paid', () => {
  it('shows what each person paid and owes, their status and who owes whom', async () => {
    render();
    await tab('balances');

    const row = await screen.findByTestId('balance-m');
    expect(row).toHaveTextContent('Minh Khoa');
    expect(row).toHaveTextContent('70.000 VND');
    expect(row).toHaveTextContent(t('trips.split.status.owes'));
    expect(screen.getByTestId('balance-o')).toHaveTextContent(t('trips.split.status.owed'));
    expect(await screen.findByText(`(${t('trips.split.you')})`)).toBeInTheDocument();
    expect(screen.getByTestId('split-totals')).toHaveTextContent('150.000 VND');
    expect(screen.getByText(t('trips.split.owes', {from: 'Minh Khoa', to: 'Chủ Nhà'}))).toBeInTheDocument();
    expect(screen.getByText(t('trips.split.owes', {from: 'Minh Khoa', to: 'Lan Anh'}))).toBeInTheDocument();
  });

  it('the status "Settled" and a message when nobody owes anything', async () => {
    vi.mocked(tripsApi.splitBalances).mockResolvedValue(
      overview({
        debts: [],
        allSettled: true,
        members: overview().members.map(m => ({...m, net: 0, status: 'settled' as const})),
      }),
    );
    render();
    await tab('balances');

    expect(await screen.findByText(t('trips.split.allSettled'))).toBeInTheDocument();
    expect(screen.getAllByText(t('trips.split.status.settled'))).toHaveLength(3);
  });

  it('marks a whole debt as paid after a confirmation, then reloads the balances and the history', async () => {
    vi.mocked(tripsApi.settleDebt).mockResolvedValue(paid);
    render();
    await tab('balances');

    await userEvent.click(await screen.findByRole('button', {name: t('trips.split.markPaidItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})}));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(t('trips.split.settle.amount'))).toHaveValue('40000');
    expect(tripsApi.settleDebt).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.split.settle.confirm')}));

    await waitFor(() => expect(tripsApi.settleDebt).toHaveBeenCalledWith('t1', {from: 'm', to: 'o', amount: 40000, note: ''}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(tripsApi.splitBalances).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(tripsApi.settlements).toHaveBeenCalledTimes(2));
  });

  it('records a partial payment with a note, and refuses more than the debt', async () => {
    vi.mocked(tripsApi.settleDebt).mockResolvedValue(paid);
    render();
    await tab('balances');
    await userEvent.click(await screen.findByRole('button', {name: t('trips.split.markPaidItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})}));
    const dialog = screen.getByRole('dialog');
    const amount = within(dialog).getByLabelText(t('trips.split.settle.amount'));

    await userEvent.clear(amount);
    await userEvent.type(amount, '40001');
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.split.settle.confirm')}));
    expect(await within(dialog).findByText(t('trips.split.settle.amountInvalid', {max: '40.000 VND'}))).toBeInTheDocument();
    expect(tripsApi.settleDebt).not.toHaveBeenCalled();

    await userEvent.clear(amount);
    await userEvent.type(amount, '15.000');
    await userEvent.type(within(dialog).getByLabelText(new RegExp(t('trips.split.settle.note'))), 'cash');
    await userEvent.click(within(dialog).getByRole('button', {name: t('trips.split.settle.confirm')}));

    await waitFor(() => expect(tripsApi.settleDebt).toHaveBeenCalledWith('t1', {from: 'm', to: 'o', amount: 15000, note: 'cash'}));
  });

  it('keeps the dialog open and tells the person when recording fails', async () => {
    vi.mocked(tripsApi.settleDebt).mockRejectedValue(httpError(400, {message: 'amount cannot be more than the debt'}));
    render();
    await tab('balances');
    await userEvent.click(await screen.findByRole('button', {name: t('trips.split.markPaidItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})}));

    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.split.settle.confirm')}));

    expect(await screen.findByText(t('trips.split.errors.settleFailed'))).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('a member can mark only the debts they are part of; the owner can mark any', async () => {
    vi.mocked(tripsApi.members).mockResolvedValue({...people('l'), role: 'edit'});
    const lan = render('edit');
    await tab('balances');
    // Lan is only the creditor of Minh's second debt
    expect(await screen.findByRole('button', {name: t('trips.split.markPaidItem', {from: 'Minh Khoa', to: 'Lan Anh'})})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.split.markPaidItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})})).not.toBeInTheDocument();
    lan.unmount();

    vi.mocked(tripsApi.members).mockResolvedValue({...people('x'), role: 'view'});
    const other = render('view');
    await tab('balances');
    await screen.findByTestId('balance-m');
    expect(screen.queryByRole('button', {name: new RegExp(t('trips.split.markPaid'))})).not.toBeInTheDocument();
    other.unmount();

    vi.mocked(tripsApi.members).mockResolvedValue(people('o'));
    render('owner');
    await tab('balances');
    expect(await screen.findAllByRole('button', {name: new RegExp(t('trips.split.markPaid'))})).toHaveLength(2);
  });

  it('says there is nothing to settle before any expense exists', async () => {
    vi.mocked(tripsApi.splitBalances).mockResolvedValue(overview({count: 0, total: 0, debts: [], allSettled: true}));
    render();
    await tab('balances');
    expect(await screen.findByText(t('trips.split.noExpensesYet'))).toBeInTheDocument();
  });

  it('offers a retry when the balances cannot be loaded', async () => {
    vi.mocked(tripsApi.splitBalances).mockRejectedValueOnce(httpError(500));
    render();
    await tab('balances');
    await userEvent.click(await screen.findByRole('button', {name: t('trips.expenses.retry')}));
    expect(await screen.findByTestId('balance-m')).toBeInTheDocument();
  });
});

describe('GroupExpenses: settlement history', () => {
  it('lists the payments, newest first, with their status, and keeps an undone one marked', async () => {
    render();
    await tab('history');

    const first = await screen.findByTestId('settlement-s1');
    expect(first).toHaveTextContent(t('trips.split.history.paid', {from: 'Minh Khoa', to: 'Chủ Nhà'}));
    expect(first).toHaveTextContent('10.000 VND');
    expect(first).toHaveTextContent('cash');
    expect(first).toHaveTextContent(t('trips.split.history.status.paid'));
    const undone = screen.getByTestId('settlement-s2');
    expect(undone).toHaveTextContent(t('trips.split.history.status.voided'));
    expect(undone).toHaveTextContent(t('trips.split.history.undoneBy', {name: 'Chủ Nhà'}));
    // only a payment that is still paid can be undone
    expect(within(undone).queryByRole('button')).not.toBeInTheDocument();
  });

  it('undoes a payment only after the owner confirms', async () => {
    vi.mocked(tripsApi.voidSettlement).mockResolvedValue(voided);
    render();
    await tab('history');

    await userEvent.click(await screen.findByRole('button', {name: t('trips.split.history.undoItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})}));
    expect(tripsApi.voidSettlement).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.split.history.undo')}));

    await waitFor(() => expect(tripsApi.voidSettlement).toHaveBeenCalledWith('t1', 's1'));
    await waitFor(() => expect(tripsApi.splitBalances).toHaveBeenCalledTimes(2));
  });

  it('a member who is not part of the payment cannot undo it', async () => {
    vi.mocked(tripsApi.members).mockResolvedValue({...people('l'), role: 'edit'});
    render('edit');
    await tab('history');
    await screen.findByTestId('settlement-s1');
    expect(screen.queryByRole('button', {name: new RegExp(t('trips.split.history.undo'))})).not.toBeInTheDocument();
  });

  it('says so when there are no payments, and when undoing fails', async () => {
    vi.mocked(tripsApi.settlements).mockResolvedValueOnce([]);
    const empty = render();
    await tab('history');
    expect(await screen.findByText(t('trips.split.history.empty'))).toBeInTheDocument();
    empty.unmount();

    vi.mocked(tripsApi.voidSettlement).mockRejectedValue(httpError(409));
    render();
    await tab('history');
    await userEvent.click(await screen.findByRole('button', {name: t('trips.split.history.undoItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})}));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('trips.split.history.undo')}));
    expect(await screen.findByText(t('trips.split.errors.undoFailed'))).toBeInTheDocument();
  });

  it('switches between the three tabs', async () => {
    render();
    expect(screen.getByRole('tab', {name: t('trips.split.tabs.expenses')})).toHaveAttribute('aria-selected', 'true');
    await tab('history');
    expect(screen.getByRole('tab', {name: t('trips.split.tabs.history')})).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });
});

describe("GroupExpenses: extra states", () => {
  it("custom split: says how much is over when the shares pass the amount", async () => {
    render();
    const form = await openForm();
    await userEvent.type(within(form).getByLabelText(t("trips.expenses.form.amount")), "100");
    await userEvent.click(within(form).getByRole("radio", {name: t("trips.split.splitType.custom")}));
    await userEvent.type(within(form).getByLabelText(t("trips.split.form.shareOf", {name: "Chủ Nhà"})), "150");
    expect(within(form).getByTestId("split-remaining")).toHaveTextContent(t("trips.split.form.remainingOver", {amount: "50 VND"}));
  });

  it("refuses a payment note that is too long", async () => {
    render();
    await tab("balances");
    await userEvent.click(await screen.findByRole("button", {name: t("trips.split.markPaidItem", {from: "Minh Khoa", to: "Chủ Nhà"})}));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByLabelText(new RegExp(t("trips.split.settle.note"))));
    await userEvent.paste("x".repeat(201));
    await userEvent.click(within(dialog).getByRole("button", {name: t("trips.split.settle.confirm")}));
    expect(await within(dialog).findByText(t("trips.split.settle.noteTooLong", {max: 200}))).toBeInTheDocument();
    expect(tripsApi.settleDebt).not.toHaveBeenCalled();
  });

  it("offers a retry when the history cannot be loaded", async () => {
    vi.mocked(tripsApi.settlements).mockRejectedValueOnce(httpError(500));
    render();
    await tab("history");
    await userEvent.click(await screen.findByRole("button", {name: t("trips.expenses.retry")}));
    expect(await screen.findByTestId("settlement-s1")).toBeInTheDocument();
  });

  it("shows a loader while the balances and the history load", async () => {
    vi.mocked(tripsApi.splitBalances).mockReturnValue(new Promise(() => {}));
    vi.mocked(tripsApi.settlements).mockReturnValue(new Promise(() => {}));
    render();
    await tab("balances");
    expect(screen.queryByTestId("balance-m")).not.toBeInTheDocument();
    await tab("history");
    expect(screen.queryByTestId("settlement-s1")).not.toBeInTheDocument();
  });
});
