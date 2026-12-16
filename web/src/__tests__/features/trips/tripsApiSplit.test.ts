import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {api} from '@/lib/apiClient';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let post: MockInstance<typeof api.post>;
let put: MockInstance<typeof api.put>;
let del: MockInstance<typeof api.delete>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  post = vi.spyOn(api, 'post');
  put = vi.spyOn(api, 'put');
  del = vi.spyOn(api, 'delete');
});
afterEach(() => vi.restoreAllMocks());

const input = {
  name: 'Dinner', amount: 90000, category: 'food' as const, date: '2026-03-03', location: '', note: '',
  splitType: 'equal' as const, paidBy: 'a', participants: ['a', 'b'],
};

describe('tripsApi: group expenses (TRIP-003)', () => {
  it('reads the group expenses, the balances and the settlement history (unwrapping the items)', async () => {
    get.mockResolvedValueOnce(reply({total: 0, expenses: []}));
    get.mockResolvedValueOnce(reply({members: [], debts: []}));
    get.mockResolvedValueOnce(reply({items: [{id: 's1'}]}));

    await tripsApi.splitExpenses('t1');
    await tripsApi.splitBalances('t1');
    await expect(tripsApi.settlements('t1')).resolves.toEqual([{id: 's1'}]);

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/t1/split/expenses');
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/t1/split/balances');
    expect(get).toHaveBeenNthCalledWith(3, '/trip-plan/t1/split/settlements');
  });

  it('adds, updates and removes a group expense, unwrapping the expense', async () => {
    post.mockResolvedValue(reply({expense: {_id: 'e1'}}));
    put.mockResolvedValue(reply({expense: {_id: 'e1', name: 'Bun'}}));
    del.mockResolvedValue(reply({message: 'ok'}));

    await expect(tripsApi.addSplitExpense('t1', input)).resolves.toEqual({_id: 'e1'});
    await expect(tripsApi.updateSplitExpense('t1', 'e1', input)).resolves.toMatchObject({name: 'Bun'});
    await expect(tripsApi.removeSplitExpense('t1', 'e1')).resolves.toEqual({message: 'ok'});

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/split/expenses', input);
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/split/expenses/e1', input);
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/split/expenses/e1');
  });

  it('marks a debt as paid and undoes a payment', async () => {
    post.mockResolvedValue(reply({settlement: {id: 's1', status: 'paid'}}));

    await expect(tripsApi.settleDebt('t1', {from: 'b', to: 'a', amount: 5, note: 'cash'})).resolves.toEqual({id: 's1', status: 'paid'});
    await tripsApi.voidSettlement('t1', 's1');

    expect(post).toHaveBeenNthCalledWith(1, '/trip-plan/t1/split/settlements', {from: 'b', to: 'a', amount: 5, note: 'cash'});
    expect(post).toHaveBeenNthCalledWith(2, '/trip-plan/t1/split/settlements/s1/void');
  });
});
