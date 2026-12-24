// AI-011: the deterministic rules, the reading of map data and the checks of what the AI says.
import { describe, expect, it } from "vitest";
import { confidenceOf, evaluateCategory, mergeCategories, overallOf } from "../../../src/services/accessibilityRules.js";
import { findPlace, readElements } from "../../../src/services/accessibilityDataService.js";
import { claimsCertainty } from "../../../src/services/accessibilityAiService.js";
import { destinationKey, readProvince } from "../../../src/services/accessibilityPlace.js";

const fact = (status, extra = {}) => ({ id: `f${status}`, category: "wheelchair", status, kind: "open_data", ...extra });

describe("rules", () => {
    it("say unknown without a fact, take the worst one and let a verified fact win", () => {
        expect(evaluateCategory("wheelchair", [])).toEqual({ key: "wheelchair", status: "unknown", basis: null, conflict: false, evidence: [] });
        expect(evaluateCategory("wheelchair", [fact("yes"), fact("no")])).toMatchObject({ status: "not_met", conflict: true });
        expect(evaluateCategory("wheelchair", [fact("no"), fact("yes", { kind: "verified" })])).toMatchObject({ status: "met", basis: "verified", conflict: true });
        expect(evaluateCategory("wheelchair", [fact("yes", { distanceM: 10 })]).basis).toBe("nearby");
    });

    it("call a place compatible only when everything asked is met", () => {
        const of = (...statuses) => overallOf(statuses.map((status) => ({ status })));
        expect([of("met", "met"), of("met", "unknown"), of("met", "not_met"), of("unknown"), of()]).toEqual(["compatible", "partial", "barriers", "unknown", "unknown"]);
    });

    it("rate the confidence by how good the information is", () => {
        expect(confidenceOf([{ basis: "verified" }])).toEqual({ confidence: 1, confidenceLevel: "high" });
        expect(confidenceOf([{ basis: "open_data" }])).toEqual({ confidence: 0.6, confidenceLevel: "medium" });
        expect(confidenceOf([{ basis: "verified", conflict: true }, { basis: null }])).toEqual({ confidence: 0.25, confidenceLevel: "low" });
        expect(confidenceOf([])).toEqual({ confidence: 0, confidenceLevel: "low" });
    });

    it("merge the admin's changes into the built-in categories", () => {
        const merged = mergeCategories([{ key: "quiet", enabled: false, order: 0 }, { key: "custom_x", labelEn: "X", labelVi: "X" }]);
        expect(merged[0]).toMatchObject({ key: "quiet", builtin: true, enabled: false });
        expect(merged.at(-1)).toMatchObject({ key: "custom_x", builtin: false, enabled: true, order: 100 });
    });
});

describe("open map data", () => {
    const origin = { lat: 16, lon: 108 };
    const node = (id, tags, lat = 16) => ({ type: "node", id, lat, lon: 108, tags });

    it("matches a place by its name, not by being close", () => {
        const named = (name, distance = 0) => ({ tags: { name }, distance });
        expect(findPlace([named("Chợ Hàn", 50), named("Cho Han", 10)], "Chợ Hàn").distance).toBe(10);
        expect(findPlace([named("Bảo tàng Chăm Đà Nẵng")], "Bảo tàng Chăm")).toBeDefined();
        expect(findPlace([named("Chợ")], "Chợ Hàn")).toBeUndefined();
    });

    it("records nothing about a place that is not mapped", () => {
        const read = readElements([node(1, { name: "Other", wheelchair: "yes" })], origin, "Wanted");
        expect(read).toMatchObject({ matched: false, facts: [], url: null });
    });

    it("ignores unknown tag values and far away toilets, and keeps the place's own toilet tag", () => {
        const read = readElements([
            node(1, { name: "Wanted", wheelchair: "unknown", "toilets:wheelchair": "no" }),
            node(2, { amenity: "toilets", wheelchair: "yes" }),
            node(3, { amenity: "toilets", wheelchair: "yes" }, 16.01),
            node(4, { railway: "station" }, 16.001),
        ], origin, "Wanted");
        expect(read.facts).toEqual([{ category: "accessible_restroom", status: "no", code: "place_tag", tag: "toilets:wheelchair=no" }]);
        expect(read.observations).toEqual([{ type: "nearest_stop", distanceM: 111, value: "" }]);
    });
});

describe("guards", () => {
    it("spot a promise or a certification, not its denial", () => {
        expect(claimsCertainty("It is certified.")).toBe(true);
        expect(claimsCertainty("Đảm bảo phù hợp.")).toBe(true);
        expect(claimsCertainty("This is not certified.")).toBe(false);
        expect(claimsCertainty("A ramp is mapped.")).toBe(false);
    });

    it("name a place the same way however it is typed", () => {
        expect(destinationKey("Chợ  Hàn!", "Đà Nẵng")).toBe(destinationKey("cho han", "da nang"));
        expect(readProvince("Tokyo")).toBe("Tokyo");
        expect(readProvince(5)).toBe("");
    });
});
