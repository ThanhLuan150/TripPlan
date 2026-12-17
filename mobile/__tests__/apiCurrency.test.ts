import {currencyApi, tripsApi} from '../src/api';
import {decimalsOf} from '../src/lib/currency';
import {api} from '../src/lib/apiClient';

const get = jest.spyOn(api, 'get');
const put = jest.spyOn(api, 'put');
const reply = (data: unknown) => ({data} as any);

afterEach(() => {
  get.mockReset();
  put.mockReset();
});

describe('currencyApi (TRIP-006)', () => {
  it('lists the currencies and remembers their decimals for the money helpers', async () => {
    get.mockResolvedValue(reply({base: 'USD', currencies: [{code: 'XYZ', decimals: 3}]}));

    await expect(currencyApi.list()).resolves.toEqual([{code: 'XYZ', decimals: 3}]);

    expect(get).toHaveBeenCalledWith('/currency/currencies');
    expect(decimalsOf('XYZ')).toBe(3);
  });

  it('asks the rate between two currencies and reads the trip currency', async () => {
    get.mockResolvedValueOnce(reply({rate: {from: 'USD', to: 'VND', rate: 26000}})).mockResolvedValueOnce(reply({tripId: 't1', currency: 'JPY'}));

    await expect(currencyApi.rate('USD', 'VND')).resolves.toEqual({from: 'USD', to: 'VND', rate: 26000});
    await expect(currencyApi.tripCurrency('t1')).resolves.toEqual({tripId: 't1', currency: 'JPY'});

    expect(get).toHaveBeenNthCalledWith(1, '/currency/rate', {params: {from: 'USD', to: 'VND'}});
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/t1/currency');
  });

  it('changes the trip currency', async () => {
    put.mockResolvedValue(reply({tripId: 't1', currency: 'USD'}));

    await currencyApi.setTripCurrency('t1', 'USD');

    expect(put).toHaveBeenCalledWith('/trip-plan/t1/currency', {currency: 'USD'});
  });
});

describe('reports in another currency', () => {
  it('asks the summary and the budget with the currency only when it is not VND', async () => {
    get.mockResolvedValue(reply({estimate: null}));

    await tripsApi.expenseSummary('t1');
    await tripsApi.expenseSummary('t1', 'VND');
    await tripsApi.expenseSummary('t1', 'USD');
    await tripsApi.budgetEstimate('t1');
    await tripsApi.budgetEstimate('t1', 'USD');

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/t1/expenses/summary', undefined);
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/t1/expenses/summary', undefined);
    expect(get).toHaveBeenNthCalledWith(3, '/trip-plan/t1/expenses/summary', {params: {currency: 'USD'}});
    expect(get).toHaveBeenNthCalledWith(4, '/trip-plan/t1/budget-estimate', undefined);
    expect(get).toHaveBeenNthCalledWith(5, '/trip-plan/t1/budget-estimate', {params: {currency: 'USD'}});
  });
});
