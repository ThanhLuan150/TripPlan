// TRIP-006: multi-currency. The ledger currency is VND: every expense keeps its amount in whole VND next to the
// amount the user really paid (original currency) and the rate of the day it was recorded.
export const LEDGER_CURRENCY = 'VND';

export interface Currency {
  code: string;
  // decimals of the smallest unit (JPY 0, USD 2, KWD 3)
  decimals: number;
}

export interface RateProvider {
  name: string;
  url: string;
}

// 1 unit of `from` in `to`, with when the PROVIDER computed it (updatedAt) and when we asked (fetchedAt).
// `stale`: the provider did not answer and the last stored rates are shown.
export interface ExchangeRate {
  from: string;
  to: string;
  rate: number;
  inverseRate: number;
  updatedAt: string | null;
  fetchedAt: string | null;
  stale: boolean;
  provider: RateProvider | null;
}

export interface TripCurrency {
  tripId: string;
  currency: string;
  decimals: number;
  ledgerCurrency: string;
}

// a report / budget shown in another currency (the VND figures stay in the response)
export interface DisplayCurrencyInfo {
  currency: string;
  decimals: number;
  rate: ExchangeRate;
}

// same limit as the backend: a conversion above it is refused
export const MAX_CONVERT_AMOUNT = 1_000_000_000_000;
