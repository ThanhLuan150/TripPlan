import { describe, expect, it } from "vitest";
import { findProvince, isDomesticLocation, PROVINCES } from "../../../src/utils/provinces.js";

describe("isDomesticLocation", () => {
    it("is true for every province of the app", () => {
        for (const province of PROVINCES) {
            expect(isDomesticLocation(province)).toBe(true);
        }
        expect(isDomesticLocation("  Lâm Đồng ")).toBe(true);
    });

    it("is true when the trip has no destination (the first trips)", () => {
        expect(isDomesticLocation(undefined)).toBe(true);
        expect(isDomesticLocation(null)).toBe(true);
        expect(isDomesticLocation("   ")).toBe(true);
    });

    it("is false for a country, a city abroad or any other place", () => {
        expect(isDomesticLocation("Nhật Bản")).toBe(false);
        expect(isDomesticLocation("Tokyo")).toBe(false);
        expect(isDomesticLocation("Paris, Pháp")).toBe(false);
    });

    it("does not change findProvince (reviews and views stay on the provinces)", () => {
        expect(findProvince("Nhật Bản")).toBeNull();
        expect(findProvince("Lâm Đồng")).toBe("Lâm Đồng");
    });
});
