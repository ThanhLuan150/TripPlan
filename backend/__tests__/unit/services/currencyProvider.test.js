import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import provider, { fetchRates, normalize, resetProviderState } from "../../../src/services/currencyProvider.js";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));

const body = (extra = {}) => ({
    result: "success",
    time_last_update_unix: 1_765_843_200,
    time_next_update_unix: 1_765_929_600,
    base_code: "USD",
    rates: { USD: 1, VND: 26_000, EUR: 0.85, JPY: 156.2 },
    ...extra,
});
const failure = (status, headers = {}, data = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, headers, data } });

beforeEach(() => {
    vi.resetAllMocks();
    resetProviderState();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("normalize", () => {
    it("keeps the table and the time the PROVIDER computed it, not the time we asked", () => {
        const table = normalize(body(), "USD");
        expect(table.base).toBe("USD");
        expect(table.rates).toEqual({ USD: 1, VND: 26_000, EUR: 0.85, JPY: 156.2 });
        expect(table.updatedAt).toEqual(new Date(1_765_843_200_000));
        expect(table.nextUpdateAt).toEqual(new Date(1_765_929_600_000));
    });

    it("also reads the keyed endpoint (conversion_rates) and drops rates that are not positive numbers", () => {
        const table = normalize(body({ rates: undefined, conversion_rates: { USD: 1, VND: 26_000, XXX: 0, AAA: -1, BBB: "7", CCC: null, lower: 3 } }), "USD");
        expect(table.rates).toEqual({ USD: 1, VND: 26_000 });
    });

    it("uses the current time when the provider gives none", () => {
        const table = normalize(body({ time_last_update_unix: undefined, time_next_update_unix: undefined }), "USD");
        expect(Math.abs(table.updatedAt.getTime() - Date.now())).toBeLessThan(5000);
        expect(table.nextUpdateAt).toBeNull();
    });

    it("refuses an answer without a usable table", () => {
        for (const bad of [null, {}, { rates: {} }, { rates: { VND: 1 } }, { rates: "x" }, body({ result: "error" })]) {
            expect(() => normalize(bad, "USD")).toThrow(expect.objectContaining({ status: 502, body: { code: "CURRENCY_PROVIDER_ERROR" } }));
        }
    });
});

describe("fetchRates", () => {
    it("asks the free endpoint for the table of USD, with no key", async () => {
        axios.get.mockResolvedValue({ data: body() });

        const table = await fetchRates("USD");

        expect(table.rates.VND).toBe(26_000);
        expect(axios.get).toHaveBeenCalledTimes(1);
        const [url, options] = axios.get.mock.calls[0];
        expect(url).toBe("https://open.er-api.com/v6/latest/USD");
        expect(options.timeout).toBe(8000);
    });

    it("retries once after a network error or a 5xx, then gives CURRENCY_UNAVAILABLE", async () => {
        axios.get.mockRejectedValueOnce(new Error("socket hang up")).mockResolvedValueOnce({ data: body() });
        await expect(fetchRates()).resolves.toMatchObject({ base: "USD" });
        expect(axios.get).toHaveBeenCalledTimes(2);

        axios.get.mockReset();
        axios.get.mockRejectedValue(failure(503));
        await expect(fetchRates()).rejects.toMatchObject({ status: 503, body: { code: "CURRENCY_UNAVAILABLE" } });
        expect(axios.get).toHaveBeenCalledTimes(2);
    });

    it("on 429 stops at once, waits Retry-After and answers CURRENCY_RATE_LIMITED without calling again", async () => {
        axios.get.mockRejectedValue(failure(429, { "retry-after": "120" }));

        await expect(fetchRates()).rejects.toMatchObject({ status: 503, body: { code: "CURRENCY_RATE_LIMITED", retryAfter: 120 } });
        expect(axios.get).toHaveBeenCalledTimes(1);
        expect(provider.providerState().blockedUntil).toBeInstanceOf(Date);

        const second = await fetchRates().catch((err) => err);
        expect(second.body.code).toBe("CURRENCY_RATE_LIMITED");
        expect(second.body.retryAfter).toBeGreaterThan(0);
        expect(axios.get).toHaveBeenCalledTimes(1); // the wait is respected: no new call

        resetProviderState();
        expect(provider.providerState().blockedUntil).toBeNull();
    });

    it("waits the configured cool down when Retry-After is missing, and reads a date Retry-After", async () => {
        axios.get.mockRejectedValueOnce(failure(429));
        await expect(fetchRates()).rejects.toMatchObject({ body: { retryAfter: 30 * 60 } });
        resetProviderState();
        axios.get.mockRejectedValueOnce(failure(429, { "retry-after": new Date(Date.now() + 90_000).toUTCString() }));
        const err = await fetchRates().catch((e) => e);
        expect(err.body.retryAfter).toBeGreaterThan(60);
        expect(err.body.retryAfter).toBeLessThanOrEqual(90);
    });

    it("treats a quota-reached answer (HTTP 200) like a rate limit", async () => {
        axios.get.mockResolvedValue({ data: { result: "error", "error-type": "quota-reached" } });
        await expect(fetchRates()).rejects.toMatchObject({ status: 503, body: { code: "CURRENCY_RATE_LIMITED" } });
    });

    it("answers CURRENCY_PROVIDER_ERROR for a refused key, a 4xx or an error answer, without retrying", async () => {
        for (const status of [401, 403, 404]) {
            axios.get.mockReset();
            axios.get.mockRejectedValue(failure(status));
            await expect(fetchRates()).rejects.toMatchObject({ status: 502, body: { code: "CURRENCY_PROVIDER_ERROR" } });
            expect(axios.get).toHaveBeenCalledTimes(1);
        }
        axios.get.mockReset();
        axios.get.mockResolvedValue({ data: { result: "error", "error-type": "invalid-key" } });
        await expect(fetchRates()).rejects.toMatchObject({ status: 502, body: { code: "CURRENCY_PROVIDER_ERROR" } });
        axios.get.mockResolvedValue({ data: { result: "success", rates: {} } });
        await expect(fetchRates()).rejects.toMatchObject({ status: 502, body: { code: "CURRENCY_PROVIDER_ERROR" } });
    });
});
