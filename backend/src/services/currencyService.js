import env from "../config/env.js";
import currencyRateRepository from "../repositories/currencyRateRepository.js";
import currencyProvider, { PROVIDER } from "./currencyProvider.js";
import HttpError from "../utils/HttpError.js";
import { BASE_CURRENCY, decimalsOf, listCurrencies, normalizeCurrency, roundMoney, roundRate } from "../utils/currencies.js";

// Currency service (TRIP-006): current exchange rates, conversions, and the rate "snapshot" an expense keeps.
//
//  - Every rate comes from the provider (currencyProvider). The provider answers with ONE table (all currencies
//    against USD); a rate between two currencies is a cross rate of that table: rate(from -> to) = table[to] / table[from].
//  - The table is cached in MongoDB for EXCHANGE_RATE_CACHE_MINUTES. Concurrent requests share one provider call.
//    When the provider fails (down, rate limited) the last table is still served, flagged `stale: true`, for at most
//    EXCHANGE_RATE_STALE_HOURS; after that (or with no table at all) the error code is returned: never a made-up rate.
//  - `updatedAt` is when the PROVIDER computed the rates, `fetchedAt` when we asked it: the apps show the first.
//  - Money is rounded to the smallest unit of each currency (JPY 0 decimals, USD 2, KWD 3...), see utils/currencies.js.
//  - The rate between a currency and itself is exactly 1 and never calls the provider.

const TABLE_BASE = "USD";
const MAX_AMOUNT = 1_000_000_000_000;
const HOUR_MS = 60 * 60 * 1000;

const inflight = new Map();

const cleanCode = (value, field) => {
    const code = normalizeCurrency(value);
    if (!code) {
        throw new HttpError(400, `${field} must be a supported currency code`, { code: "CURRENCY_NOT_SUPPORTED" });
    }
    return code;
};

// { rates, updatedAt, fetchedAt, stale }
const fromRow = (row, stale) => ({ rates: row.rates, updatedAt: row.providerUpdatedAt, fetchedAt: row.fetchedAt, expiresAt: row.expiresAt, stale });

const refresh = async (cached) => {
    try {
        const fetched = await currencyProvider.fetchRates(TABLE_BASE);
        const fetchedAt = new Date();
        const row = await currencyRateRepository.save(TABLE_BASE, {
            rates: fetched.rates,
            providerUpdatedAt: fetched.updatedAt,
            fetchedAt,
            expiresAt: new Date(fetchedAt.getTime() + env.currency.cacheMinutes * 60 * 1000),
            deleteAt: new Date(fetchedAt.getTime() + env.currency.staleHours * HOUR_MS),
        });
        return fromRow(row ?? { rates: fetched.rates, providerUpdatedAt: fetched.updatedAt, fetchedAt, expiresAt: fetchedAt }, false);
    } catch (err) {
        // the last table is better than nothing, as long as it is not too old, and it says so
        if (cached && cached.fetchedAt && Date.now() - new Date(cached.fetchedAt).getTime() < env.currency.staleHours * HOUR_MS) {
            return fromRow(cached, true);
        }
        throw err;
    }
};

const loadTable = async () => {
    const cached = await currencyRateRepository.find(TABLE_BASE);
    if (cached && new Date(cached.expiresAt).getTime() > Date.now()) {
        return fromRow(cached, false);
    }
    if (!inflight.has(TABLE_BASE)) {
        inflight.set(TABLE_BASE, refresh(cached).finally(() => inflight.delete(TABLE_BASE)));
    }
    return inflight.get(TABLE_BASE);
};

const providerView = () => ({ name: PROVIDER.name, url: PROVIDER.url });

// The rate of 1 unit of `from` in `to`, with when it was computed.
//   { from, to, rate, inverseRate, updatedAt, fetchedAt, stale, provider }
const getRate = async (fromInput, toInput) => {
    const from = cleanCode(fromInput, "from");
    const to = cleanCode(toInput, "to");
    if (from === to) {
        return { from, to, rate: 1, inverseRate: 1, updatedAt: null, fetchedAt: null, stale: false, provider: null };
    }
    const table = await loadTable();
    const a = table.rates[from];
    const b = table.rates[to];
    if (!a || !b) {
        throw new HttpError(400, `The provider has no rate for ${!a ? from : to}`, { code: "CURRENCY_NOT_SUPPORTED" });
    }
    return {
        from,
        to,
        rate: roundRate(b / a),
        inverseRate: roundRate(a / b),
        updatedAt: table.updatedAt,
        fetchedAt: table.fetchedAt,
        stale: table.stale,
        provider: providerView(),
    };
};

const cleanAmount = (value) => {
    const amount = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
        throw new HttpError(400, `amount must be a number between 0 and ${MAX_AMOUNT}`);
    }
    return amount;
};

// Converts an amount: the result is rounded to the smallest unit of the target currency, from the SAME rate that is returned
// (so anybody can check result = round(amount * rate)).
const convert = async ({ amount, from, to }) => {
    const value = cleanAmount(amount);
    const rate = await getRate(from, to);
    return { ...rate, amount: roundMoney(value, rate.from), result: roundMoney(value * rate.rate, rate.to) };
};

// What an expense in `currency` keeps when it is recorded: the rate to the ledger currency (VND) of that moment.
// Later rates never change it, so the history of a trip does not move. { rate, rateAt, rateSource }
const snapshot = async (currency) => {
    const code = cleanCode(currency, "currency");
    if (code === BASE_CURRENCY) {
        return { rate: 1, rateAt: null, rateSource: "" };
    }
    const found = await getRate(code, BASE_CURRENCY);
    return { rate: found.rate, rateAt: found.updatedAt, rateSource: found.provider?.name ?? PROVIDER.name };
};

// Amount in VND of an amount of `currency` at a rate (whole VND)
const toLedger = (amount, rate) => Math.max(1, roundMoney(amount * rate, BASE_CURRENCY));

const adminOverview = async () => ({
    provider: PROVIDER,
    baseUrl: env.currency.baseUrl,
    keyConfigured: Boolean(env.currency.apiKey),
    cacheMinutes: env.currency.cacheMinutes,
    staleHours: env.currency.staleHours,
    cooldownMinutes: env.currency.cooldownMinutes,
    blockedUntil: currencyProvider.providerState().blockedUntil,
    cached: await currencyRateRepository.count(),
    currencies: listCurrencies().length,
});

const adminClearCache = async () => {
    const result = await currencyRateRepository.removeAll();
    currencyProvider.resetProviderState();
    return { message: "Exchange-rate cache cleared", removed: result?.deletedCount ?? 0 };
};

export { decimalsOf };
export default { listCurrencies, getRate, convert, snapshot, toLedger, adminOverview, adminClearCache, BASE_CURRENCY };
