import { beforeEach, describe, expect, it, vi } from "vitest";
import service, { currencyOf } from "../../../src/services/tripCurrencyService.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { updateById: vi.fn() } }));

beforeEach(() => vi.resetAllMocks());

describe("trip default currency (TRIP-006)", () => {
    it("an old trip (no currency) uses VND; a stored one is read back normalised", () => {
        expect(currencyOf({})).toBe("VND");
        expect(currencyOf(null)).toBe("VND");
        expect(currencyOf({ currency: "jpy" })).toBe("JPY");
        expect(currencyOf({ currency: "bogus" })).toBe("VND");
    });

    it("answers the currency with its decimals and the ledger currency", async () => {
        expect(await service.getCurrency({ _id: "t1", currency: "JPY" })).toEqual({ message: "Get trip currency successfully", tripId: "t1", currency: "JPY", decimals: 0, ledgerCurrency: "VND" });
        expect(await service.getCurrency({ _id: "t1" })).toMatchObject({ currency: "VND", decimals: 0 });
    });

    it("sets the currency of the trip only; never touches an expense", async () => {
        tripPlanRepository.updateById.mockResolvedValue({ _id: "t1", currency: "USD" });

        const res = await service.setCurrency({ _id: "t1" }, { currency: " usd " });

        expect(tripPlanRepository.updateById).toHaveBeenCalledWith("t1", { $set: { currency: "USD" } });
        expect(res).toMatchObject({ message: "Trip currency updated", currency: "USD", decimals: 2 });
    });

    it.each([[undefined], [null], [""], ["BTC"], [5], [{ $ne: 1 }], ["US"]])("refuses the currency %j", async (currency) => {
        await expect(service.setCurrency({ _id: "t1" }, { currency })).rejects.toMatchObject({ status: 400, body: { code: "CURRENCY_NOT_SUPPORTED" } });
        await expect(service.setCurrency({ _id: "t1" }, undefined)).rejects.toMatchObject({ status: 400 });
        expect(tripPlanRepository.updateById).not.toHaveBeenCalled();
    });
});
