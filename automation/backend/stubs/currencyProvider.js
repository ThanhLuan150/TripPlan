import HttpError from "../../../backend/src/utils/HttpError.js";
import { external } from "./state.js";

// Stands in for the exchange-rate provider (ExchangeRate-API): nothing here reaches the network.
// external.currency steers it: { rates } the table against USD (merged over the defaults), { updatedAt } when the
// provider computed it, { error: "CURRENCY_UNAVAILABLE" | "CURRENCY_RATE_LIMITED" | "CURRENCY_PROVIDER_ERROR" } the
// provider failing. external.currencyCalls counts the calls, so a test can prove the cache answers.
export const PROVIDER = { name: "ExchangeRate-API", url: "https://www.exchangerate-api.com/" };

// deliberately round numbers: USD 1 = 25.000 VND, JPY 1 = 25.000 / 150 VND = 166,6666667 (a rate that needs rounding)
const DEFAULT_RATES = { USD: 1, VND: 25000, JPY: 150, EUR: 0.9, KWD: 0.3, GBP: 0.8 };
const FAILURES = {
    CURRENCY_UNAVAILABLE: [503, "The exchange-rate service is unavailable, try again later"],
    CURRENCY_RATE_LIMITED: [503, "The exchange-rate service is busy, try again later"],
    CURRENCY_PROVIDER_ERROR: [502, "The exchange-rate provider refused the request"],
};

export const fetchRates = async (base = "USD") => {
    external.currencyCalls = (external.currencyCalls ?? 0) + 1;
    const steer = external.currency ?? {};
    if (steer.error) {
        const [status, message] = FAILURES[steer.error] ?? FAILURES.CURRENCY_UNAVAILABLE;
        throw new HttpError(status, message, { code: steer.error in FAILURES ? steer.error : "CURRENCY_UNAVAILABLE" });
    }
    return {
        base,
        rates: { ...DEFAULT_RATES, ...(steer.rates ?? {}) },
        updatedAt: new Date(steer.updatedAt ?? Date.now()),
        nextUpdateAt: null,
    };
};

export const providerState = () => ({ blockedUntil: null });
export const resetProviderState = () => {};
export const normalize = (body) => body;

export default { fetchRates, providerState, resetProviderState, PROVIDER };
