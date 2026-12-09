import {tripsApi} from '../src/api';
import {api} from '../src/lib/apiClient';

const get = jest.spyOn(api, 'get');
const post = jest.spyOn(api, 'post');
const put = jest.spyOn(api, 'put');
const del = jest.spyOn(api, 'delete');
const reply = (data: unknown) => ({data} as any);

afterEach(() => {
  get.mockReset();
  post.mockReset();
  put.mockReset();
  del.mockReset();
});

const input = {name: 'Pho', amount: 1, category: 'food' as const, date: '2026-03-03', location: '', note: ''};

describe('tripsApi: expenses', () => {
  it('lists with the filters as query params and reads the summary', async () => {
    get.mockResolvedValue(reply({total: 0, expenses: []}));

    await tripsApi.expenses('t1');
    await tripsApi.expenses('t1', {from: '2026-03-03', to: '2026-03-03', category: 'food'});
    await tripsApi.expenseSummary('t1');

    expect(get.mock.calls).toEqual([
      ['/trip-plan/t1/expenses', {params: {}}],
      ['/trip-plan/t1/expenses', {params: {from: '2026-03-03', to: '2026-03-03', category: 'food'}}],
      ['/trip-plan/t1/expenses/summary'],
    ]);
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
});
