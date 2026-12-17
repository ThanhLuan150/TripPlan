import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {currencyApi} from '@/features/currency/api/currencyApi';
import {decimalsOf} from '@/features/currency/format';
import {api} from '@/lib/apiClient';

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let put: MockInstance<typeof api.put>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  put = vi.spyOn(api, 'put');
});
afterEach(() => vi.restoreAllMocks());

describe('currencyApi', () => {
  it('lists the currencies and teaches the formatter their decimals', async () => {
    get.mockResolvedValue(reply({base: 'VND', currencies: [{code: 'CLP', decimals: 0}, {code: 'BHD', decimals: 3}]}));

    await expect(currencyApi.list()).resolves.toEqual([{code: 'CLP', decimals: 0}, {code: 'BHD', decimals: 3}]);

    expect(get).toHaveBeenCalledWith('/currency/currencies');
    expect(decimalsOf('BHD')).toBe(3);
  });

  it('reads one rate (from -> to) and unwraps it', async () => {
    get.mockResolvedValue(reply({rate: {from: 'JPY', to: 'VND', rate: 173.33}}));

    await expect(currencyApi.rate('JPY', 'VND')).resolves.toEqual({from: 'JPY', to: 'VND', rate: 173.33});

    expect(get).toHaveBeenCalledWith('/currency/rate', {params: {from: 'JPY', to: 'VND'}});
  });

  it('reads and changes the default currency of a trip', async () => {
    get.mockResolvedValue(reply({currency: 'JPY'}));
    put.mockResolvedValue(reply({currency: 'USD'}));

    await expect(currencyApi.tripCurrency('t1')).resolves.toEqual({currency: 'JPY'});
    await expect(currencyApi.setTripCurrency('t1', 'USD')).resolves.toEqual({currency: 'USD'});

    expect(get).toHaveBeenCalledWith('/trip-plan/t1/currency');
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/currency', {currency: 'USD'});
  });
});
