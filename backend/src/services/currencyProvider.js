import axios from "axios";
import env from "../config/env.js";
import HttpError from "../utils/HttpError.js";

// TRIP-006: the exchange-rate provider (ExchangeRate-API, https://www.exchangerate-api.com/docs/free). ONE call
// returns the rates of every currency against a base (we always ask for USD), refreshed once a day by the provider,
// so the whole app lives on a handful of calls a day. The free "open access" endpoint needs no key; a paid key
// uses the keyed endpoint, whose answer only differs by the name of the table (`conversion_rates`).
//
// A different provider only has to offer the same function:
//   fetchRates(base) -> { base, rates: { USD: 1, VND: ..., ... }, updatedAt: Date, nextUpdateAt: Date | null }

export const PROVIDER = { name: "ExchangeRate-API", url: "https://www.exchangerate-api.com/" };

// state shared by every request of this process: when the provider told us to wait
let blockedUntil = 0;
export const providerState = () => ({ blockedUntil: blockedUntil > Date.now() ? new Date(blockedUntil) : null });
export const resetProviderState = () => {
    blockedUntil = 0;
};

const fail = (status, message, code, extra = {}) => new HttpError(status, message, { code, ...extra });

// seconds from a Retry-After header (a number of seconds or a date), else the configured cool down
const waitMs = (header) => {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds > 0) {
        return Math.min(seconds * 1000, 60 * 60 * 1000);
    }
    const date = Date.parse(header);
    if (Number.isFinite(date) && date > Date.now()) {
        return Math.min(date - Date.now(), 60 * 60 * 1000);
    }
    return env.currency.cooldownMinutes * 60 * 1000;
};

const dateOf = (unix) => (Number.isFinite(Number(unix)) && Number(unix) > 0 ? new Date(Number(unix) * 1000) : null);

// the provider's answer -> our table; only positive finite numbers are kept, anything else is dropped
export const normalize = (body, base) => {
    const table = body?.rates ?? body?.conversion_rates;
    if (!body || (body.result && body.result !== "success") || !table || typeof table !== "object") {
        throw fail(502, "The exchange-rate provider returned no rates", "CURRENCY_PROVIDER_ERROR");
    }
    const rates = {};
    for (const [code, value] of Object.entries(table)) {
        if (/^[A-Z]{3}$/.test(code) && typeof value === "number" && Number.isFinite(value) && value > 0) {
            rates[code] = value;
        }
    }
    if (Object.keys(rates).length === 0 || rates[base] === undefined) {
        throw fail(502, "The exchange-rate provider returned no rates", "CURRENCY_PROVIDER_ERROR");
    }
    return {
        base,
        rates,
        // when the PROVIDER computed these rates (not when we asked): this is the time the apps show
        updatedAt: dateOf(body.time_last_update_unix) ?? new Date(),
        nextUpdateAt: dateOf(body.time_next_update_unix),
    };
};

const request = (base) =>
    axios.get(`${env.currency.baseUrl}${env.currency.apiKey ? `/${encodeURIComponent(env.currency.apiKey)}` : ""}/latest/${base}`, {
        timeout: env.currency.timeoutMs,
    });

const block = (headers) => {
    const wait = waitMs(headers?.["retry-after"]);
    blockedUntil = Date.now() + wait;
    console.warn(`[currency] provider rate limit reached: no calls for ${Math.round(wait / 1000)}s`);
    return fail(503, "The exchange-rate service is busy, try again later", "CURRENCY_RATE_LIMITED", { retryAfter: Math.ceil(wait / 1000) });
};

// Asks the provider. Failures become HttpError with a code the apps understand:
//   CURRENCY_RATE_LIMITED (429 / quota reached, or we are waiting after one), CURRENCY_UNAVAILABLE (down, timeout,
//   network), CURRENCY_PROVIDER_ERROR (it refused the request, e.g. a wrong key, or answered nonsense).
// One retry for a network error or a 5xx; none for a 429 (it would only make things worse).
export const fetchRates = async (base = "USD") => {
    if (blockedUntil > Date.now()) {
        throw fail(503, "The exchange-rate service is busy, try again later", "CURRENCY_RATE_LIMITED", { retryAfter: Math.ceil((blockedUntil - Date.now()) / 1000) });
    }
    let failure;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            const { data } = await request(base);
            // the provider reports some failures with HTTP 200 and { result: "error", "error-type": ... }
            if (data?.result === "error") {
                const type = String(data["error-type"] ?? "");
                if (type === "quota-reached") {
                    throw block({});
                }
                console.error(`[currency] provider answered an error: ${type}`);
                throw fail(502, "The exchange-rate provider refused the request", "CURRENCY_PROVIDER_ERROR");
            }
            return normalize(data, base);
        } catch (err) {
            if (err instanceof HttpError) {
                throw err;
            }
            const status = err?.response?.status;
            if (status === 429) {
                throw block(err.response.headers);
            }
            if (status === 401 || status === 403) {
                console.error("[currency] the provider refused EXCHANGE_RATE_API_KEY");
                throw fail(502, "The exchange-rate provider refused the request", "CURRENCY_PROVIDER_ERROR");
            }
            if (status && status < 500) {
                console.error(`[currency] provider answered ${status}`);
                throw fail(502, "The exchange-rate provider refused the request", "CURRENCY_PROVIDER_ERROR");
            }
            failure = err;
        }
    }
    console.error(`[currency] provider unavailable: ${failure?.message ?? "unknown error"}`);
    throw fail(503, "The exchange-rate service is unavailable, try again later", "CURRENCY_UNAVAILABLE");
};

export default { fetchRates, providerState, resetProviderState, PROVIDER };
