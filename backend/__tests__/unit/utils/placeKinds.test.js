import { describe, expect, it } from "vitest";
import { KIND_IDS, kindOf, kindPatterns, kindsNamedBy } from "../../../src/utils/placeKinds.js";

describe("placeKinds", () => {
    it("works out the kind of a place from its name or summary (accents and case do not matter)", () => {
        expect(kindOf("Bãi biển Mỹ Khê")).toBe("beach");
        expect(kindOf("Thác Bản Giốc")).toBe("waterfall");
        expect(kindOf("Bảo tàng Chăm")).toBe("museum");
        expect(kindOf("Cà phê Trứng")).toBe("cafe");
        expect(kindOf("Khách sạn Metropole")).toBe("hotel");
        expect(kindOf("Nhà hàng Ngon")).toBe("restaurant");
        expect(kindOf("Xyz", "a quiet BEACH at sunset")).toBe("beach");
    });

    it("matches whole words only and falls back to 'place'", () => {
        expect(kindOf("Dense forest")).toBe("place"); // "den" is not "dense"
        expect(kindOf("")).toBe("place");
        expect(kindOf(undefined, null)).toBe("place");
    });

    it("finds the kinds a keyword names exactly", () => {
        expect(kindsNamedBy("beach")).toEqual(["beach"]);
        expect(kindsNamedBy("Bãi Biển")).toEqual(["beach"]);
        expect(kindsNamedBy("museum")).toEqual(["museum"]);
        expect(kindsNamedBy("hà nội")).toEqual([]);
        expect(kindsNamedBy("  ")).toEqual([]);
    });

    it("builds escaped, accent insensitive patterns for a kind and nothing for no kind", () => {
        const regex = new RegExp(kindPatterns(["beach"]).join("|"), "i");
        expect(regex.test("Bãi Biển Sao")).toBe(true);
        expect(regex.test("Mountain")).toBe(false);
        expect(kindPatterns([])).toEqual([]);
        expect(KIND_IDS).toContain("nationalPark");
    });
});
