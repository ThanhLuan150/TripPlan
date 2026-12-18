import { beforeEach, describe, expect, it, vi } from "vitest";
import controller from "../../../src/controllers/currencyController.js";
import tripCurrencyController from "../../../src/controllers/tripCurrencyController.js";
import currencyService from "../../../src/services/currencyService.js";
import tripCurrencyService from "../../../src/services/tripCurrencyService.js";
import HttpError from "../../../src/utils/HttpError.js";
import { callController, mockReq } from "../../helpers/http.js";

vi.mock("../../../src/services/currencyService.js", () => ({ default: { listCurrencies: vi.fn(), getRate: vi.fn(), convert: vi.fn(), BASE_CURRENCY: "VND" } }));
vi.mock("../../../src/services/tripCurrencyService.js", () => ({ default: { getCurrency: vi.fn(), setCurrency: vi.fn() } }));

beforeEach(() => vi.resetAllMocks());

describe("currencyController", () => {
    it("lists the currencies with the ledger currency", async () => {
        currencyService.listCurrencies.mockReturnValue([{ code: "VND", decimals: 0 }]);
        const { res } = await callController(controller.list, mockReq());
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ message: "Get currencies successfully", base: "VND", currencies: [{ code: "VND", decimals: 0 }] });
    });

    it("answers a rate and a conversion from the query", async () => {
        currencyService.getRate.mockResolvedValue({ rate: 2 });
        currencyService.convert.mockResolvedValue({ result: 5 });

        const rate = await callController(controller.rate, mockReq({ query: { from: "USD", to: "VND" } }));
        const conversion = await callController(controller.convert, mockReq({ query: { amount: "5", from: "USD", to: "VND" } }));

        expect(currencyService.getRate).toHaveBeenCalledWith("USD", "VND");
        expect(rate.res.json).toHaveBeenCalledWith({ message: "Get exchange rate successfully", rate: { rate: 2 } });
        expect(currencyService.convert).toHaveBeenCalledWith({ amount: "5", from: "USD", to: "VND" });
        expect(conversion.res.json).toHaveBeenCalledWith({ message: "Convert successfully", conversion: { result: 5 } });
    });

    it("passes a provider error to the error handler", async () => {
        const err = new HttpError(503, "busy", { code: "CURRENCY_RATE_LIMITED" });
        currencyService.getRate.mockRejectedValue(err);
        expect((await callController(controller.rate, mockReq({ query: {} }))).err).toBe(err);
    });
});

describe("tripCurrencyController", () => {
    it("reads and sets the default currency of the trip (req.trip)", async () => {
        const trip = { _id: "t1" };
        tripCurrencyService.getCurrency.mockResolvedValue({ currency: "VND" });
        tripCurrencyService.setCurrency.mockResolvedValue({ currency: "JPY" });

        const got = await callController(tripCurrencyController.get, mockReq({ trip }));
        const set = await callController(tripCurrencyController.set, mockReq({ trip, body: { currency: "JPY" } }));

        expect(tripCurrencyService.getCurrency).toHaveBeenCalledWith(trip);
        expect(got.res.json).toHaveBeenCalledWith({ currency: "VND" });
        expect(tripCurrencyService.setCurrency).toHaveBeenCalledWith(trip, { currency: "JPY" });
        expect(set.res.status).toHaveBeenCalledWith(200);
    });
});
