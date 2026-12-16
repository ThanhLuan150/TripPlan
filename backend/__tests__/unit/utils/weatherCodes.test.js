import { describe, expect, it } from "vitest";
import { assessDay, conditionOf, isFavourable, isWet } from "../../../src/utils/weatherCodes.js";

const day = (extra = {}) => ({ weatherCode: 1, tempMin: 20, tempMax: 28, precipProbability: 10, precipSum: 0, windMax: 10, ...extra });

describe("conditionOf", () => {
    it.each([
        [0, "clear"], [1, "mostly_clear"], [2, "partly_cloudy"], [3, "overcast"], [45, "fog"], [48, "fog"],
        [51, "drizzle"], [57, "drizzle"], [61, "rain"], [63, "rain"], [65, "heavy_rain"], [67, "heavy_rain"],
        [71, "snow"], [77, "snow"], [80, "showers"], [81, "showers"], [82, "heavy_rain"], [85, "snow"], [86, "snow"],
        [95, "thunderstorm"], [99, "thunderstorm"], [42, "unknown"], [null, "unknown"], [undefined, "unknown"],
    ])("code %s is %s", (code, condition) => {
        expect(conditionOf(code)).toBe(condition);
    });
});

describe("assessDay", () => {
    it("has nothing to say about a calm day, or without a forecast", () => {
        expect(assessDay(day())).toBeNull();
        expect(assessDay(null)).toBeNull();
        expect(assessDay({})).toBeNull();
        // light drizzle with a small chance is not a bad day
        expect(assessDay(day({ weatherCode: 51, precipProbability: 20, precipSum: 0.4 }))).toBeNull();
    });

    it("warns about rain by the code, the chance or the amount", () => {
        expect(assessDay(day({ weatherCode: 61 }))).toEqual({ level: "caution", reasons: ["rain"] });
        expect(assessDay(day({ precipProbability: 60 }))).toEqual({ level: "caution", reasons: ["rain"] });
        expect(assessDay(day({ precipProbability: 59 }))).toBeNull();
        expect(assessDay(day({ precipSum: 5 }))).toEqual({ level: "caution", reasons: ["rain"] });
    });

    it("is severe for a storm, heavy rain, extreme heat and a gale", () => {
        expect(assessDay(day({ weatherCode: 95 }))).toEqual({ level: "severe", reasons: ["storm"] });
        expect(assessDay(day({ weatherCode: 82 }))).toEqual({ level: "severe", reasons: ["heavy_rain"] });
        expect(assessDay(day({ precipSum: 25 }))).toEqual({ level: "severe", reasons: ["heavy_rain"] });
        expect(assessDay(day({ tempMax: 39 }))).toEqual({ level: "severe", reasons: ["heat"] });
        expect(assessDay(day({ windMax: 62 }))).toEqual({ level: "severe", reasons: ["wind"] });
    });

    it("is a caution for heat, cold, wind, snow and fog, and lists every reason", () => {
        expect(assessDay(day({ tempMax: 35 }))).toEqual({ level: "caution", reasons: ["heat"] });
        expect(assessDay(day({ tempMin: 5 }))).toEqual({ level: "caution", reasons: ["cold"] });
        expect(assessDay(day({ windMax: 40 }))).toEqual({ level: "caution", reasons: ["wind"] });
        expect(assessDay(day({ weatherCode: 73 }))).toEqual({ level: "caution", reasons: ["snow"] });
        expect(assessDay(day({ weatherCode: 45 }))).toEqual({ level: "caution", reasons: ["fog"] });
        expect(assessDay(day({ weatherCode: 63, tempMax: 36, windMax: 45 }))).toEqual({ level: "caution", reasons: ["rain", "heat", "wind"] });
    });

    it("does not call a storm day also a rainy one, and ignores missing numbers", () => {
        expect(assessDay(day({ weatherCode: 95, precipProbability: 90 })).reasons).toEqual(["storm"]);
        expect(assessDay({ weatherCode: 1, tempMax: null, tempMin: null, precipProbability: null, precipSum: null, windMax: null })).toBeNull();
    });
});

describe("isWet / isFavourable", () => {
    it("a wet day has rain, a storm or snow", () => {
        expect(isWet({ level: "caution", reasons: ["rain"] })).toBe(true);
        expect(isWet({ level: "severe", reasons: ["storm"] })).toBe(true);
        expect(isWet({ level: "caution", reasons: ["heat"] })).toBe(false);
        expect(isWet(null)).toBe(false);
    });

    it("a favourable day has no warning, a low chance of rain and clear or cloudy skies", () => {
        expect(isFavourable(day(), null)).toBe(true);
        expect(isFavourable(day({ precipProbability: null }), null)).toBe(true);
        expect(isFavourable(day({ precipProbability: 40 }), null)).toBe(false);
        expect(isFavourable(day({ weatherCode: 51 }), null)).toBe(false);
        expect(isFavourable(day(), { level: "caution", reasons: ["wind"] })).toBe(false);
        expect(isFavourable(day({ weatherCode: null }), null)).toBe(false);
        expect(isFavourable(null, null)).toBe(false);
    });
});
