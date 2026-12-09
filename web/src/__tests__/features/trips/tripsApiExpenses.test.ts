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

const input = {name: 'Pho', amount: 1, category: 'food' as const, date: '2026-03-03', location: '', note: ''};

describe('tripsApi: expenses', () => {
  it('lists with the filters as query params and reads the summary', async () => {
    get.mockResolvedValue(reply({total: 0, expenses: []}));

    await tripsApi.expenses('t1');
    await tripsApi.expenses('t1', {from: '2026-03-03', to: '2026-03-03', category: 'food'});
    await tripsApi.expenseSummary('t1');

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/t1/expenses', {params: {}});
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/t1/expenses', {params: {from: '2026-03-03', to: '2026-03-03', category: 'food'}});
    expect(get).toHaveBeenNthCalledWith(3, '/trip-plan/t1/expenses/summary');
  });

  it('adds, updates and removes, unwrapping the expense', async () => {
    post.mockResolvedValue(reply({expense: {_id: 'e1'}}));
    put.mockResolvedValue(reply({expense: {_id: 'e1', name: 'Bun'}}));
    del.mockResolvedValue(reply({message: 'ok'}));

    await expect(tripsApi.addExpense('t1', input)).resolves.toEqual({_id: 'e1'});
    await expect(tripsApi.updateExpense('t1', 'e1', input)).resolves.toMatchObject({name: 'Bun'});
    await tripsApi.removeExpense('t1', 'e1');

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/expenses', input);
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/expenses/e1', input);
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/expenses/e1');
  });

  it('downloads the PDF report as a blob in the chosen language', async () => {
    const blob = new Blob(['x']);
    get.mockResolvedValue(reply(blob));

    await expect(tripsApi.exportExpensesPdf('t1', 'en')).resolves.toBe(blob);
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/expenses/export-pdf', {params: {lang: 'en'}, responseType: 'blob'});
  });
});
