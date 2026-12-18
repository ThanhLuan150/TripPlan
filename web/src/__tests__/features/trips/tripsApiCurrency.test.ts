import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import {api} from '@/lib/apiClient';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
});
afterEach(() => vi.restoreAllMocks());

describe('tripsApi: amounts shown in another currency (TRIP-006)', () => {
  it('asks the summary and the AI budget in a currency, and sends nothing extra for VND or none', async () => {
    get.mockResolvedValue(reply({estimate: null}));

    await tripsApi.expenseSummary('t1', 'USD');
    await tripsApi.expenseSummary('t1', 'VND');
    await tripsApi.expenseSummary('t1');
    await tripsApi.budgetEstimate('t1', 'EUR');
    await tripsApi.budgetEstimate('t1', 'VND');

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/t1/expenses/summary', {params: {currency: 'USD'}});
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/t1/expenses/summary');
    expect(get).toHaveBeenNthCalledWith(3, '/trip-plan/t1/expenses/summary');
    expect(get).toHaveBeenNthCalledWith(4, '/trip-plan/t1/budget-estimate', {params: {currency: 'EUR'}});
    expect(get).toHaveBeenNthCalledWith(5, '/trip-plan/t1/budget-estimate');
  });

  it('the expense list takes the currency as one more filter, and an expense is sent with its currency', async () => {
    get.mockResolvedValue(reply({total: 0, expenses: []}));
    const post = vi.spyOn(api, 'post').mockResolvedValue(reply({expense: {_id: 'e1'}}));

    await tripsApi.expenses('t1', {category: 'food', currency: 'JPY'});
    await tripsApi.addExpense('t1', {name: 'Ramen', amount: 1000, currency: 'JPY', category: 'food', date: '2026-03-02', location: '', note: ''});

    expect(get).toHaveBeenCalledWith('/trip-plan/t1/expenses', {params: {category: 'food', currency: 'JPY'}});
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/expenses', expect.objectContaining({amount: 1000, currency: 'JPY'}));
  });
});
