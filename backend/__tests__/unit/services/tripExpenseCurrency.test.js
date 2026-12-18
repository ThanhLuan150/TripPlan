// TRIP-006: multi-currency expenses. The money an expense keeps (original amount + currency + the rate of the day it
// was recorded), the whole-VND ledger amount made from it, the rule that a later rate never changes it, and the reports
// shown in another currency. The rate service is replaced by a fixed table: the code under test holds no rate.
import { beforeEach, describe, expect, it, vi } from "vitest";
import service, { cleanExpense, MAX_AMOUNT } from "../../../src/services/tripExpenseService.js";
import tripExpenseRepository from "../../../src/repositories/tripExpenseRepository.js";
import tripBudgetEstimateRepository from "../../../src/repositories/tripBudgetEstimateRepository.js";
import currencyService from "../../../src/services/currencyService.js";

vi.mock("../../../src/repositories/tripExpenseRepository.js", () => ({
    default: { findByTrip: vi.fn(), countByTrip: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));
vi.mock("../../../src/repositories/tripBudgetEstimateRepository.js", () => ({ default: { findByTrip: vi.fn(), save: vi.fn() } }));
vi.mock("../../../src/services/currencyService.js", async () => {
    const real = await vi.importActual("../../../src/services/currencyService.js");
    return { default: { snapshot: vi.fn(), getRate: vi.fn(), toLedger: real.default.toLedger } };
});

const TRIP = { _id: "t1", nameTrip: "Tokyo" };
const USER = "u1";
const TIME = new Date("2026-12-17T00:00:01Z");
const jpy = (rate = 173.3333333) => ({ rate, rateAt: TIME, rateSource: "ExchangeRate-API" });
const base = (extra = {}) => ({ name: "Ramen", amount: 1000, currency: "JPY", category: "food", date: "2026-03-02", ...extra });
const stored = (extra = {}) => ({
    _id: "e1", tripId: "t1", userId: USER, name: "Ramen", amount: 173_333, currency: "JPY", originalAmount: 1000, exchangeRate: 173.3333333,
    rateAt: TIME, rateSource: "ExchangeRate-API", category: "food", date: new Date("2026-03-02T00:00:00Z"), location: "", note: "", createdAt: "c", updatedAt: "u", ...extra,
});
const vnd = (extra = {}) => ({ _id: "v1", tripId: "t1", userId: USER, name: "Taxi", amount: 100_000, category: "transport", date: new Date("2026-03-02T00:00:00Z"), location: "", note: "", ...extra });
const estimate = (total, amounts = {}) => ({
    total, source: "ai", updatedAt: "x",
    categories: ["accommodation", "food", "transport", "activities", "other"].map((key) => ({ key, amount: amounts[key] ?? 0 })),
});
// 1 VND = 0.0000385 USD, 1 VND = 0.00577 JPY
const usdRate = { from: "VND", to: "USD", rate: 0.0000385, inverseRate: 25_974, updatedAt: TIME, fetchedAt: TIME, stale: false, provider: { name: "ExchangeRate-API" } };

beforeEach(() => {
    vi.resetAllMocks();
    tripExpenseRepository.countByTrip.mockResolvedValue(0);
    tripExpenseRepository.findByTrip.mockResolvedValue([]);
    tripBudgetEstimateRepository.findByTrip.mockResolvedValue(null);
    tripExpenseRepository.create.mockImplementation(async (data) => ({ _id: "e1", createdAt: "c", updatedAt: "u", ...data }));
    tripExpenseRepository.update.mockImplementation(async (id, data) => ({ _id: id, tripId: "t1", createdAt: "c", updatedAt: "u", ...data }));
});

describe("cleanExpense with a currency", () => {
    it("VND stays whole (as before); another currency keeps the decimals of ITS smallest unit", () => {
        expect(cleanExpense(base({ amount: 12.345, currency: "USD" }), { currency: "USD" }).amount).toBe(12.35);
        expect(cleanExpense(base({ amount: 1234.6 }), { currency: "JPY" }).amount).toBe(1235);
        expect(cleanExpense(base({ amount: 1.0004 }), { currency: "KWD" }).amount).toBe(1);
        expect(cleanExpense(base({ amount: 50000.4, currency: "VND" })).amount).toBe(50_000);
    });

    it("refuses an amount that rounds to nothing in that currency, and the usual bad amounts", () => {
        expect(() => cleanExpense(base({ amount: 0.004 }), { currency: "USD" })).toThrow(expect.objectContaining({ status: 400 }));
        expect(() => cleanExpense(base({ amount: 0.4 }), { currency: "JPY" })).toThrow(expect.objectContaining({ status: 400 }));
        for (const amount of [0, -1, "5", NaN, Infinity, MAX_AMOUNT + 1]) {
            expect(() => cleanExpense(base({ amount }), { currency: "USD" })).toThrow(expect.objectContaining({ status: 400 }));
        }
        expect(cleanExpense(base({ amount: 0.01 }), { currency: "USD" }).amount).toBe(0.01);
    });
});

describe("creating an expense in a currency", () => {
    it("keeps what was paid AND the rate of that moment, and the ledger amount in whole VND", async () => {
        currencyService.snapshot.mockResolvedValue(jpy());

        const res = await service.createExpense(TRIP, USER, base());

        expect(currencyService.snapshot).toHaveBeenCalledWith("JPY");
        expect(tripExpenseRepository.create).toHaveBeenCalledWith(expect.objectContaining({
            tripId: "t1", userId: USER, amount: 173_333, currency: "JPY", originalAmount: 1000, exchangeRate: 173.3333333, rateAt: TIME, rateSource: "ExchangeRate-API",
        }));
        expect(res.expense).toMatchObject({ amount: 173_333, currency: "JPY", originalAmount: 1000, exchangeRate: 173.3333333, rateAt: TIME, rateSource: "ExchangeRate-API" });
    });

    it("rounds decimals of the original currency and the ledger value separately", async () => {
        currencyService.snapshot.mockResolvedValue({ rate: 25_974.025974, rateAt: TIME, rateSource: "P" });

        await service.createExpense(TRIP, USER, base({ currency: "usd", amount: 19.999 }));

        expect(tripExpenseRepository.create).toHaveBeenCalledWith(expect.objectContaining({ currency: "USD", originalAmount: 20, amount: 519_481 }));
    });

    it("VND (or no currency) is exactly as before: no provider call, rate 1, original = amount", async () => {
        const res = await service.createExpense(TRIP, USER, base({ currency: undefined, amount: 100_000.4 }));
        await service.createExpense(TRIP, USER, base({ currency: "VND", amount: 5 }));

        expect(currencyService.snapshot).not.toHaveBeenCalled();
        expect(tripExpenseRepository.create.mock.calls[0][0]).toMatchObject({ amount: 100_000, currency: "VND", originalAmount: 100_000, exchangeRate: 1, rateAt: null, rateSource: "" });
        expect(res.expense).toMatchObject({ amount: 100_000, currency: "VND", originalAmount: 100_000, exchangeRate: 1 });
    });

    it("saves nothing when the rate is not available (no made-up rate) or the currency is unknown", async () => {
        const unavailable = Object.assign(new Error("down"), { status: 503, body: { code: "CURRENCY_UNAVAILABLE" } });
        currencyService.snapshot.mockRejectedValue(unavailable);
        await expect(service.createExpense(TRIP, USER, base())).rejects.toBe(unavailable);
        await expect(service.createExpense(TRIP, USER, base({ currency: "BTC" }))).rejects.toMatchObject({ status: 400, body: { code: "CURRENCY_NOT_SUPPORTED" } });
        await expect(service.createExpense(TRIP, USER, base({ currency: 5 }))).rejects.toMatchObject({ status: 400 });
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
    });

    it("refuses an expense whose ledger value is beyond the limit", async () => {
        currencyService.snapshot.mockResolvedValue({ rate: 26_000, rateAt: TIME, rateSource: "P" });
        await expect(service.createExpense(TRIP, USER, base({ currency: "USD", amount: 5_000_000_000 }))).rejects.toMatchObject({ status: 400 });
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
    });
});

describe("updating an expense", () => {
    it("keeps the recorded rate and ledger amount when only the name, date or note changes: history does not move", async () => {
        currencyService.snapshot.mockResolvedValue(jpy(200)); // today's rate is NOT the recorded one

        await service.updateExpense(stored(), base({ name: "Ramen + beer", note: "n" }));

        expect(currencyService.snapshot).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).toHaveBeenCalledWith("e1", expect.objectContaining({ name: "Ramen + beer", amount: 173_333, currency: "JPY", originalAmount: 1000, exchangeRate: 173.3333333, rateAt: TIME }));
    });

    it("a body without currency keeps the currency of the expense (an old client cannot re-price it)", async () => {
        await service.updateExpense(stored(), base({ currency: undefined, name: "Fixed" }));
        expect(currencyService.snapshot).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).toHaveBeenCalledWith("e1", expect.objectContaining({ currency: "JPY", originalAmount: 1000, amount: 173_333 }));
    });

    it("a new amount or a new currency is a new snapshot at the current rate", async () => {
        currencyService.snapshot.mockResolvedValue(jpy(200));
        await service.updateExpense(stored(), base({ amount: 1500 }));
        expect(tripExpenseRepository.update).toHaveBeenLastCalledWith("e1", expect.objectContaining({ originalAmount: 1500, exchangeRate: 200, amount: 300_000 }));

        await service.updateExpense(stored(), base({ currency: "VND", amount: 90_000 }));
        expect(tripExpenseRepository.update).toHaveBeenLastCalledWith("e1", expect.objectContaining({ currency: "VND", originalAmount: 90_000, exchangeRate: 1, amount: 90_000, rateAt: null, rateSource: "" }));
    });

    it("an old expense (no snapshot fields) is a VND expense: editing it as VND is unchanged", async () => {
        await service.updateExpense(vnd(), { name: "Taxi", amount: 100_000, category: "transport", date: "2026-03-02" });
        expect(currencyService.snapshot).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).toHaveBeenCalledWith("v1", expect.objectContaining({ amount: 100_000, currency: "VND", originalAmount: 100_000, exchangeRate: 1 }));
    });
});

describe("reading expenses", () => {
    it("an old expense reads as VND with originalAmount = amount and rate 1", async () => {
        tripExpenseRepository.findByTrip.mockResolvedValue([vnd()]);
        const res = await service.listExpenses(TRIP, USER, {});
        expect(res.expenses[0]).toMatchObject({ amount: 100_000, currency: "VND", originalAmount: 100_000, exchangeRate: 1, rateAt: null, rateSource: "" });
        expect(res).not.toHaveProperty("display");
        expect(currencyService.getRate).not.toHaveBeenCalled();
    });

    it("the total is the sum of the LEDGER amounts, whatever the currencies", async () => {
        tripExpenseRepository.findByTrip.mockResolvedValue([stored(), vnd()]);
        expect((await service.listExpenses(TRIP, USER, {})).total).toBe(273_333);
    });

    it("shows every line in the chosen currency: what was paid when it is that currency, else today's rate; the total adds up", async () => {
        currencyService.getRate.mockResolvedValue(usdRate);
        tripExpenseRepository.findByTrip.mockResolvedValue([
            stored({ _id: "a", currency: "USD", originalAmount: 10, amount: 255_000, exchangeRate: 25_500 }),
            vnd({ _id: "b", amount: 100_000 }),
            vnd({ _id: "c", amount: 1_000_000 }),
        ]);

        const res = await service.listExpenses(TRIP, USER, { currency: "usd" });

        expect(currencyService.getRate).toHaveBeenCalledWith("VND", "USD");
        const lines = res.expenses.map((e) => e.displayAmount);
        expect(lines).toEqual([10, 3.85, 38.5]); // 10 USD as paid; 100,000 x 0.0000385; 1,000,000 x 0.0000385
        expect(res.display).toMatchObject({ currency: "USD", decimals: 2, total: 52.35, rate: { rate: 0.0000385, updatedAt: TIME } });
        expect(res.total).toBe(1_355_000); // the ledger total is untouched
        expect(res.currency).toBe("VND");
    });

    it("asking for VND (the ledger currency) is no conversion at all; a bad code is a 400", async () => {
        tripExpenseRepository.findByTrip.mockResolvedValue([vnd()]);
        expect(await service.listExpenses(TRIP, USER, { currency: "VND" })).not.toHaveProperty("display");
        await expect(service.listExpenses(TRIP, USER, { currency: "XXX" })).rejects.toMatchObject({ status: 400 });
        await expect(service.summary(TRIP, USER, { currency: "BTC" })).rejects.toMatchObject({ status: 400 });
        expect(currencyService.getRate).not.toHaveBeenCalled();
    });

    it("the summary in another currency converts the budget at the same rate and compares line by line", async () => {
        currencyService.getRate.mockResolvedValue(usdRate);
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(2_000_000, { food: 1_000_000, transport: 500_000, accommodation: 500_000 }));
        tripExpenseRepository.findByTrip.mockResolvedValue([
            stored({ currency: "USD", originalAmount: 10, amount: 255_000, exchangeRate: 25_500, category: "food" }),
            vnd({ amount: 100_000, category: "transport" }),
        ]);

        const res = await service.summary(TRIP, USER, { currency: "USD" });

        expect(res.total).toBe(355_000);
        expect(res.display).toMatchObject({
            currency: "USD", total: 13.85, budget: { total: 77 }, remaining: 63.15,
            rate: { rate: 0.0000385 },
        });
        expect(res.display.byCategory.find((c) => c.key === "food").spent).toBe(10);
        expect(res.display.comparison.find((c) => c.key === "transport")).toEqual({ key: "transport", budget: 19.25, spent: 3.85, remaining: 15.4, over: false });
        expect(res.display.byDay).toEqual([{ date: "2026-03-02", total: 13.85 }]);
        // the ledger part is exactly what it was without a display currency
        expect(res).toMatchObject({ currency: "VND", remaining: 1_645_000, status: "ok" });
        expect(res.display.byCategory.reduce((t, c) => t + c.spent, 0)).toBeCloseTo(res.display.total, 2);
    });

    it("without an AI budget the display keeps budget null", async () => {
        currencyService.getRate.mockResolvedValue(usdRate);
        tripExpenseRepository.findByTrip.mockResolvedValue([vnd()]);
        const res = await service.summary(TRIP, USER, { currency: "USD" });
        expect(res.display).toMatchObject({ budget: null, remaining: null, total: 3.85 });
        expect(res.display.comparison.every((c) => c.budget === null && c.over === false)).toBe(true);
    });
});
