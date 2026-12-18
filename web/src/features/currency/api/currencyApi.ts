import {api} from '@/lib/apiClient';
import {registerCurrencies} from '../format';
import type {Currency, ExchangeRate, TripCurrency} from '../types';

export const currencyApi = {
  // supported currencies with their decimals (no rate data)
  list: async () => {
    const {data} = await api.get<{base: string; currencies: Currency[]}>('/currency/currencies');
    registerCurrencies(data.currencies);
    return data.currencies;
  },

  // 1 `from` in `to`, cached by the backend (one provider call serves everybody)
  rate: async (from: string, to: string) =>
    (
      await api.get<{rate: ExchangeRate}>('/currency/rate', {
        params: {from, to},
      })
    ).data.rate,

  // default currency of a trip: readable by everybody who opens the trip, changed by the owner only
  tripCurrency: async (tripId: string) => (await api.get<TripCurrency>(`/trip-plan/${tripId}/currency`)).data,

  setTripCurrency: async (tripId: string, currency: string) =>
    (await api.put<TripCurrency>(`/trip-plan/${tripId}/currency`, {currency})).data,
};
