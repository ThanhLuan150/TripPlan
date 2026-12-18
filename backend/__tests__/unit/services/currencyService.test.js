import { beforeEach, describe, expect, it, vi } from "vitest";
import service from "../../../src/services/currencyService.js";
import currencyRateRepository from "../../../src/repositories/currencyRateRepository.js";
import currencyProvider from "../../../src/services/currencyProvider.js";
import HttpError from "../../../src/utils/HttpError.js";

vi.mock("../../../src/repositories/currencyRateRepository.js", () => ({ default: { find: vi.fn(), save: vi.fn(), count: vi.fn(), removeAll: vi.fn() } }));
vi.mock("../../../src/services/currencyProvider.js", () => ({
    PROVIDER: { name: "ExchangeRate-API", url: "https://www.exchangerate-api.com/" },
    default: { fetchRates: vi.fn(), providerState: vi.fn(() => ({ blockedUntil: null })), resetProviderState: vi.fn() },
}));

// the numbers of the provider are the TEST's: the code under test holds none
const RATES = { USD: 1, VND: 26_000, EUR: 0.8, JPY: 150, KWD: 0.3, THB: 33 };
const PROVIDER_TIME = new Date("2026-12-17T00:00:01Z");
const table = (extra = {}) => ({ base: "USD", rates: RATES, updatedAt: PROVIDER_TIME, nextUpdateAt: null, ...extra });

let stored;
beforeEach(() => {
    vi.resetAllMocks();
    stored = null;
    currencyRateRepository.find.mockImplementation(async () => stored);
    currencyRateRepository.save.mockImplementation(async (base, data) => {
        stored = { base, ...data };
        return stored;
    });
    currencyProvider.providerState.mockReturnValue({ blockedUntil: null });
    currencyProvider.fetchRates.mockResolvedValue(table());
});

const row = (extra = {}) => ({
    base: "USD", rates: RATES, providerUpdatedAt: PROVIDER_TIME, fetchedAt: new Date(Date.now() - 60_000),
    expiresAt: new Date(Date.now() + 3_600_000), deleteAt: new Date(Date.now() + 86_400_000), ...extra,
});

describe("getRate", () => {
    it("computes a cross rate from the one table: rate = table[to] / table[from], with the provider's time", async () => {
        const jpyToVnd = await service.getRate("jpy", "VND");
        expect(jpyToVnd).toMatchObject({ from: "JPY", to: "VND", rate: 173.3333333, inverseRate: 0.005769230769, updatedAt: PROVIDER_TIME, stale: false });
        expect(jpyToVnd.provider).toEqual({ name: "ExchangeRate-API", url: "https://www.exchangerate-api.com/" });
        expect(jpyToVnd.fetchedAt).toBeInstanceOf(Date);
        expect((await service.getRate("USD", "VND")).rate).toBe(26_000);
        expect((await service.getRate("EUR", "THB")).rate).toBe(41.25);
    });

    it("never calls the provider for a currency against itself: the rate is exactly 1", async () => {
        const same = await service.getRate("VND", "vnd");
        expect(same).toMatchObject({ rate: 1, inverseRate: 1, updatedAt: null, fetchedAt: null, stale: false, provider: null });
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled();
        expect(currencyRateRepository.find).not.toHaveBeenCalled();
    });

    it("asks the provider once, stores the table, then serves the cache while it is current", async () => {
        await service.getRate("USD", "VND");
        await service.getRate("EUR", "VND");
        await service.getRate("JPY", "VND");

        expect(currencyProvider.fetchRates).toHaveBeenCalledTimes(1);
        expect(currencyProvider.fetchRates).toHaveBeenCalledWith("USD");
        const saved = currencyRateRepository.save.mock.calls[0];
        expect(saved[0]).toBe("USD");
        expect(saved[1].rates).toEqual(RATES);
        expect(saved[1].providerUpdatedAt).toEqual(PROVIDER_TIME);
        // current for the configured time (6 h), kept longer for the stale fallback (72 h)
        expect(saved[1].expiresAt.getTime() - saved[1].fetchedAt.getTime()).toBe(360 * 60_000);
        expect(saved[1].deleteAt.getTime() - saved[1].fetchedAt.getTime()).toBe(72 * 3_600_000);
    });

    it("uses a stored table that is still current without any provider call", async () => {
        stored = row();
        expect((await service.getRate("USD", "JPY")).rate).toBe(150);
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled();
    });

    it("fetches again once the stored table is no longer current", async () => {
        stored = row({ expiresAt: new Date(Date.now() - 1000), rates: { USD: 1, VND: 1, JPY: 1 } });
        expect((await service.getRate("USD", "VND")).rate).toBe(26_000);
        expect(currencyProvider.fetchRates).toHaveBeenCalledTimes(1);
    });

    it("concurrent requests share ONE provider call", async () => {
        let release;
        currencyProvider.fetchRates.mockImplementation(() => new Promise((resolve) => { release = () => resolve(table()); }));
        const all = Promise.all([service.getRate("USD", "VND"), service.getRate("EUR", "VND"), service.getRate("JPY", "VND")]);
        await vi.waitFor(() => expect(release).toBeTypeOf("function"));
        release();
        await all;
        expect(currencyProvider.fetchRates).toHaveBeenCalledTimes(1);
    });

    it("when the provider fails it serves the last table flagged stale, while it is not too old", async () => {
        stored = row({ expiresAt: new Date(Date.now() - 1000), fetchedAt: new Date(Date.now() - 2 * 3_600_000) });
        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "busy", { code: "CURRENCY_RATE_LIMITED" }));

        const rate = await service.getRate("USD", "VND");

        expect(rate).toMatchObject({ rate: 26_000, stale: true, updatedAt: PROVIDER_TIME });
    });

    it("never serves a table older than the stale limit, and never invents a rate with no table at all", async () => {
        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "down", { code: "CURRENCY_UNAVAILABLE" }));
        stored = row({ expiresAt: new Date(Date.now() - 1000), fetchedAt: new Date(Date.now() - 80 * 3_600_000) });
        await expect(service.getRate("USD", "VND")).rejects.toMatchObject({ status: 503, body: { code: "CURRENCY_UNAVAILABLE" } });
        stored = null;
        await expect(service.getRate("USD", "VND")).rejects.toMatchObject({ status: 503, body: { code: "CURRENCY_UNAVAILABLE" } });
    });

    it("refuses a currency the app does not support, or one the provider has no rate for", async () => {
        await expect(service.getRate("USD", "BTC")).rejects.toMatchObject({ status: 400, body: { code: "CURRENCY_NOT_SUPPORTED" } });
        await expect(service.getRate(undefined, "VND")).rejects.toMatchObject({ status: 400 });
        await expect(service.getRate("USD", "CHF")).rejects.toMatchObject({ status: 400, body: { code: "CURRENCY_NOT_SUPPORTED" } }); // supported by the app, missing in this table
    });
});

describe("convert", () => {
    it("rounds the result to the smallest unit of the TARGET currency, from the rate it returns", async () => {
        const toYen = await service.convert({ amount: 100, from: "USD", to: "JPY" });
        expect(toYen).toMatchObject({ amount: 100, from: "USD", to: "JPY", rate: 150, result: 15_000 });

        const toUsd = await service.convert({ amount: "1000000", from: "VND", to: "USD" });
        expect(toUsd.result).toBe(38.46); // 1,000,000 / 26,000 = 38.4615...

        const toDong = await service.convert({ amount: 12.34, from: "EUR", to: "VND" });
        expect(toDong.result).toBe(Math.round(12.34 * 32_500)); // whole VND

        const kuwait = await service.convert({ amount: 1, from: "USD", to: "KWD" });
        expect(kuwait.result).toBe(0.3);
        expect((await service.convert({ amount: 0.333, from: "KWD", to: "KWD" })).result).toBe(0.333);
    });

    it("keeps the original amount as it was given (rounded to its own currency) and converts 0", async () => {
        expect((await service.convert({ amount: 10.005, from: "USD", to: "VND" })).amount).toBe(10.01);
        expect((await service.convert({ amount: 0, from: "USD", to: "VND" })).result).toBe(0);
    });

    it("converting there and back stays within one smallest unit of the starting amount", async () => {
        for (const amount of [1, 19.99, 250, 12_345.67]) {
            const there = await service.convert({ amount, from: "EUR", to: "THB" });
            const back = await service.convert({ amount: there.result, from: "THB", to: "EUR" });
            expect(Math.abs(back.result - amount)).toBeLessThanOrEqual(0.02);
        }
    });

    it.each([[-1], ["abc"], [NaN], [Infinity], [null], [undefined], [{}], [1e13], [""]])("refuses the amount %j", async (amount) => {
        await expect(service.convert({ amount, from: "USD", to: "VND" })).rejects.toMatchObject({ status: 400 });
    });
});

describe("snapshot and toLedger (what an expense keeps)", () => {
    it("VND needs no rate and no provider; another currency keeps the rate, the provider's time and its name", async () => {
        expect(await service.snapshot("VND")).toEqual({ rate: 1, rateAt: null, rateSource: "" });
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled();

        expect(await service.snapshot("jpy")).toEqual({ rate: 173.3333333, rateAt: PROVIDER_TIME, rateSource: "ExchangeRate-API" });
        await expect(service.snapshot("BTC")).rejects.toMatchObject({ status: 400 });
    });

    it("turns an amount into whole VND, never below 1", () => {
        expect(service.toLedger(1000, 173.3333333)).toBe(173_333);
        expect(service.toLedger(19.99, 26_000)).toBe(519_740);
        expect(service.toLedger(0.01, 26_000)).toBe(260);
        expect(service.toLedger(0.0001, 1)).toBe(1);
    });
});

describe("admin", () => {
    it("describes the provider set up without a key, and what is cached", async () => {
        currencyRateRepository.count.mockResolvedValue(1);
        currencyProvider.providerState.mockReturnValue({ blockedUntil: new Date("2026-12-17T10:00:00Z") });

        const overview = await service.adminOverview();

        expect(overview).toMatchObject({
            provider: { name: "ExchangeRate-API" }, baseUrl: "https://open.er-api.com/v6", keyConfigured: false,
            cacheMinutes: 360, staleHours: 72, cooldownMinutes: 30, cached: 1, blockedUntil: new Date("2026-12-17T10:00:00Z"),
        });
        expect(overview.currencies).toBeGreaterThan(20);
        expect(JSON.stringify(overview)).not.toMatch(/apiKey/i);
    });

    it("empties the cache and the provider's cool down", async () => {
        currencyRateRepository.removeAll.mockResolvedValue({ deletedCount: 1 });
        await expect(service.adminClearCache()).resolves.toEqual({ message: "Exchange-rate cache cleared", removed: 1 });
        expect(currencyProvider.resetProviderState).toHaveBeenCalled();
        currencyRateRepository.removeAll.mockResolvedValue(undefined);
        expect((await service.adminClearCache()).removed).toBe(0);
    });
});

describe("the list", () => {
    it("lists supported currencies and the ledger currency", () => {
        expect(service.BASE_CURRENCY).toBe("VND");
        expect(service.listCurrencies().map((c) => c.code)).toEqual(expect.arrayContaining(["VND", "USD", "EUR", "JPY", "KRW", "THB"]));
    });
});
