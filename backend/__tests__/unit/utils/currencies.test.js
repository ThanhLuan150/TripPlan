import { describe, expect, it } from "vitest";
import { BASE_CURRENCY, CURRENCY_CODES, decimalsOf, isSupportedCurrency, listCurrencies, normalizeCurrency, roundMoney, roundRate } from "../../../src/utils/currencies.js";

describe("currencies (TRIP-006)", () => {
    it("VND is the ledger currency and has no decimals; JPY / KRW none, USD two, KWD three", () => {
        expect(BASE_CURRENCY).toBe("VND");
        expect([decimalsOf("VND"), decimalsOf("JPY"), decimalsOf("KRW"), decimalsOf("USD"), decimalsOf("EUR"), decimalsOf("KWD")]).toEqual([0, 0, 0, 2, 2, 3]);
        expect(decimalsOf("???")).toBe(2);
    });

    it("lists every supported code once, with its decimals, and holds no exchange rate", () => {
        const list = listCurrencies();
        expect(list).toHaveLength(CURRENCY_CODES.length);
        expect(new Set(list.map((c) => c.code)).size).toBe(list.length);
        expect(list.find((c) => c.code === "JPY")).toEqual({ code: "JPY", decimals: 0 });
        expect(list.every((c) => Object.keys(c).sort().join() === "code,decimals")).toBe(true);
    });

    it("recognises a code whatever its case and spaces, and nothing else", () => {
        expect(normalizeCurrency(" usd ")).toBe("USD");
        expect(normalizeCurrency("Vnd")).toBe("VND");
        for (const bad of ["", "US", "USDX", "XXX", "toString", "__proto__", 5, null, undefined, {}, ["USD"]]) {
            expect(normalizeCurrency(bad)).toBeNull();
        }
        expect(isSupportedCurrency("constructor")).toBe(false);
    });

    it("rounds to the smallest unit of the currency, half away from zero, without binary noise", () => {
        expect(roundMoney(1.005, "USD")).toBe(1.01); // 1.005 * 100 = 100.49999999999999 in binary
        expect(roundMoney(2.675, "USD")).toBe(2.68);
        expect(roundMoney(0.125, "USD")).toBe(0.13);
        expect(roundMoney(1234.5, "JPY")).toBe(1235);
        expect(roundMoney(1234.49, "JPY")).toBe(1234);
        expect(roundMoney(25_420.5, "VND")).toBe(25_421);
        expect(roundMoney(1.0005, "KWD")).toBe(1.001);
        expect(roundMoney(-1.005, "USD")).toBe(-1.01);
        expect(roundMoney(0.1 + 0.2, "USD")).toBe(0.3);
        expect(roundMoney(0, "USD")).toBe(0);
    });

    it("keeps a rate to 10 significant digits so a stored rate is exactly the one shown", () => {
        expect(roundRate(1 / 3)).toBe(0.3333333333);
        expect(roundRate(25_412.1234567)).toBe(25_412.12346);
        expect(roundRate(158)).toBe(158);
    });
});
