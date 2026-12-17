// TRIP-006: the AI budget shown in a currency the user chooses. The stored VND estimate is never changed.
import { beforeEach, describe, expect, it, vi } from "vitest";
import tripBudgetService from "../../../src/services/tripBudgetService.js";
import tripBudgetEstimateRepository from "../../../src/repositories/tripBudgetEstimateRepository.js";
import currencyService from "../../../src/services/currencyService.js";

vi.mock("../../../src/repositories/tripBudgetEstimateRepository.js", () => ({ default: { findByTrip: vi.fn(), save: vi.fn() } }));
vi.mock("../../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));
vi.mock("../../../src/services/currencyService.js", () => ({ default: { getRate: vi.fn() } }));

const trip = { _id: "t1" };
const doc = () => ({
    _id: "e1", tripId: "t1", currency: "VND", travelers: 2, spendingLevel: "moderate", source: "ai", assumptions: ["a"], total: 2_100_000,
    categories: [
        { key: "accommodation", amount: 1_000_000 }, { key: "food", amount: 500_000 }, { key: "transport", amount: 300_000 },
        { key: "activities", amount: 200_000 }, { key: "other", amount: 100_000 },
    ],
});
const rate = (value, to) => ({ from: "VND", to, rate: value, inverseRate: 1 / value, updatedAt: new Date("2026-12-17T00:00:01Z"), fetchedAt: new Date(), stale: false, provider: { name: "ExchangeRate-API" } });

beforeEach(() => {
    vi.resetAllMocks();
    tripBudgetEstimateRepository.findByTrip.mockResolvedValue(doc());
});

describe("budget estimate in another currency", () => {
    it("adds a display block (rate, time, converted categories, total = sum of the rounded lines) and leaves the VND estimate as it is", async () => {
        currencyService.getRate.mockResolvedValue(rate(0.0000385, "USD"));

        const { estimate } = await tripBudgetService.getEstimate(trip, "u1", "usd");

        expect(currencyService.getRate).toHaveBeenCalledWith("VND", "USD");
        expect(estimate.total).toBe(2_100_000);
        expect(estimate.currency).toBe("VND");
        expect(estimate.categories[0].amount).toBe(1_000_000);
        expect(estimate.display).toMatchObject({ currency: "USD", decimals: 2, rate: { rate: 0.0000385, provider: { name: "ExchangeRate-API" } } });
        expect(estimate.display.categories).toEqual([
            { key: "accommodation", amount: 38.5 }, { key: "food", amount: 19.25 }, { key: "transport", amount: 11.55 },
            { key: "activities", amount: 7.7 }, { key: "other", amount: 3.85 },
        ]);
        expect(estimate.display.total).toBe(80.85);
    });

    it("a currency without decimals gives whole units", async () => {
        currencyService.getRate.mockResolvedValue(rate(0.0058, "JPY"));
        const { estimate } = await tripBudgetService.getEstimate(trip, "u1", "JPY");
        expect(estimate.display.decimals).toBe(0);
        expect(estimate.display.categories.every((c) => Number.isInteger(c.amount))).toBe(true);
        expect(estimate.display.total).toBe(estimate.display.categories.reduce((t, c) => t + c.amount, 0));
    });

    it("no display for VND or for no currency, none when there is no estimate, and 400 for an unknown code", async () => {
        expect((await tripBudgetService.getEstimate(trip, "u1")).estimate).not.toHaveProperty("display");
        expect((await tripBudgetService.getEstimate(trip, "u1", "")).estimate).not.toHaveProperty("display");
        expect((await tripBudgetService.getEstimate(trip, "u1", "vnd")).estimate).not.toHaveProperty("display");
        expect(currencyService.getRate).not.toHaveBeenCalled();

        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(null);
        expect(await tripBudgetService.getEstimate(trip, "u1", "USD")).toEqual({ estimate: null });
        await expect(tripBudgetService.getEstimate(trip, "u1", "BTC")).rejects.toMatchObject({ status: 400 });
    });

    it("passes the provider error on (503 with a code), never a made-up rate", async () => {
        const down = Object.assign(new Error("down"), { status: 503, body: { code: "CURRENCY_UNAVAILABLE" } });
        currencyService.getRate.mockRejectedValue(down);
        await expect(tripBudgetService.getEstimate(trip, "u1", "USD")).rejects.toBe(down);
    });
});
