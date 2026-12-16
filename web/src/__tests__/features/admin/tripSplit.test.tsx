// TRIP-003 admin: the group money of any trip, to look into a dispute (remove an expense, undo a payment).
import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import * as adminApi from '@/features/admin/api';
import TripSplitSection from '@/features/admin/users/TripSplitSection';
import type {AdminSplitOverview, TripPerson} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/admin/api');

const person = (id: string, fullname: string): TripPerson => ({id, fullname, username: id, image: ''});
const OWNER = person('o', 'Chủ Nhà');
const MINH = person('m', 'Minh Khoa');

const data: AdminSplitOverview = {
  tripId: 't1',
  currency: 'VND',
  count: 1,
  total: 90000,
  settledAmount: 10000,
  members: [
    {user: OWNER, paid: 90000, owed: 45000, sent: 0, received: 10000, net: 35000, status: 'owed', isMember: true},
    {user: MINH, paid: 0, owed: 45000, sent: 10000, received: 0, net: -35000, status: 'owes', isMember: true},
  ],
  debts: [{from: MINH, to: OWNER, amount: 35000}],
  mine: [],
  allSettled: false,
  expenses: [
    {
      _id: 'e1', tripId: 't1', name: 'Dinner', amount: 90000, category: 'food', date: '2026-03-02', location: '', note: '',
      splitType: 'equal', paidBy: OWNER, createdBy: OWNER,
      shares: [
        {user: OWNER, amount: 45000},
        {user: MINH, amount: 45000},
      ],
      createdAt: '', updatedAt: '',
    },
  ],
  settlements: [
    {id: 's1', tripId: 't1', from: MINH, to: OWNER, amount: 10000, note: '', status: 'paid', createdBy: MINH, voidedBy: null, voidedAt: null, createdAt: '2026-03-04T09:00:00.000Z'},
    {id: 's2', tripId: 't1', from: MINH, to: OWNER, amount: 5000, note: '', status: 'voided', createdBy: MINH, voidedBy: OWNER, voidedAt: '2026-03-05T09:00:00.000Z', createdAt: '2026-03-04T08:00:00.000Z'},
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(adminApi.fetchTripSplit).mockResolvedValue(data);
});

describe('admin: group expenses of a trip', () => {
  it('shows who paid and owes, every expense and every payment with its status', async () => {
    renderWithProviders(<TripSplitSection tripId="t1" />);

    const section = await screen.findByRole('region', {name: t('admin.trips.split.title')});
    expect(await within(section).findByText('Dinner')).toBeInTheDocument();
    expect(within(section).getAllByText('Chủ Nhà').length).toBeGreaterThan(0);
    expect(within(section).getByText(t('trips.split.status.owes'))).toBeInTheDocument();
    expect(within(section).getByText(t('trips.split.status.owed'))).toBeInTheDocument();
    expect(within(section).getByText(t('trips.split.history.status.paid'))).toBeInTheDocument();
    expect(within(section).getByText(t('trips.split.history.status.voided'))).toBeInTheDocument();
    expect(adminApi.fetchTripSplit).toHaveBeenCalledWith('t1');
  });

  it('removes an expense only after the admin confirms, and tells the result', async () => {
    vi.mocked(adminApi.removeGroupExpense).mockResolvedValue({});
    const user = userEvent.setup();
    renderWithProviders(<TripSplitSection tripId="t1" />);

    await user.click(await screen.findByRole('button', {name: t('admin.trips.split.removeExpenseItem', {name: 'Dinner'})}));
    expect(adminApi.removeGroupExpense).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('admin.trips.split.removeExpense')}));

    await waitFor(() => expect(adminApi.removeGroupExpense).toHaveBeenCalledWith('t1', 'e1'));
    expect(await screen.findByText(t('admin.trips.split.expenseRemoved', {name: 'Dinner'}))).toBeInTheDocument();
  });

  it('undoes a disputed payment only after confirming; an already undone payment has no button', async () => {
    vi.mocked(adminApi.voidTripSettlement).mockResolvedValue({});
    const user = userEvent.setup();
    renderWithProviders(<TripSplitSection tripId="t1" />);

    const buttons = await screen.findAllByRole('button', {name: t('admin.trips.split.undoItem', {from: 'Minh Khoa', to: 'Chủ Nhà'})});
    expect(buttons).toHaveLength(1);
    await user.click(buttons[0]);
    expect(adminApi.voidTripSettlement).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('admin.trips.split.undo')}));

    await waitFor(() => expect(adminApi.voidTripSettlement).toHaveBeenCalledWith('t1', 's1'));
    expect(await screen.findByText(t('admin.trips.split.undone'))).toBeInTheDocument();
  });

  it('reports a failed removal and a failed load', async () => {
    vi.mocked(adminApi.removeGroupExpense).mockRejectedValue(httpError(404, {message: 'Expense not found!'}));
    const user = userEvent.setup();
    const ok = renderWithProviders(<TripSplitSection tripId="t1" />);
    await user.click(await screen.findByRole('button', {name: t('admin.trips.split.removeExpenseItem', {name: 'Dinner'})}));
    await user.click(screen.getByRole('button', {name: t('admin.trips.split.removeExpense')}));
    expect(await screen.findByText('Expense not found!')).toBeInTheDocument();
    ok.unmount();

    vi.mocked(adminApi.fetchTripSplit).mockRejectedValueOnce(httpError(500));
    renderWithProviders(<TripSplitSection tripId="t2" />);
    expect(await screen.findByText(t('admin.trips.split.loadFailed'))).toBeInTheDocument();
  });

  it('says so when a trip has no group money', async () => {
    vi.mocked(adminApi.fetchTripSplit).mockResolvedValue({...data, count: 0, total: 0, settledAmount: 0, expenses: [], settlements: [], members: []});
    renderWithProviders(<TripSplitSection tripId="t1" />);
    expect(await screen.findByText(t('admin.trips.split.none'))).toBeInTheDocument();
  });
});

describe("admin: partly empty split", () => {
  it("says there are no expenses and no payments when only the money is there", async () => {
    vi.mocked(adminApi.fetchTripSplit).mockResolvedValue({...data, expenses: [], settlements: []});
    renderWithProviders(<TripSplitSection tripId="t1" />);
    expect(await screen.findByText(t("admin.trips.split.noExpenses"))).toBeInTheDocument();
    expect(screen.getByText(t("admin.trips.split.noPayments"))).toBeInTheDocument();
  });
});
