import { describe, expect, it, vi } from "vitest";
import { getDayOfWeek } from "../../../src/utils/date.js";

describe("getDayOfWeek", () => {
    it.each([
        [0, "Chủ Nhật"],
        [1, "Thứ 2"],
        [6, "Thứ 7"],
    ])("maps Date#getDay() %i to %s", (index, name) => {
        expect(getDayOfWeek(index)).toBe(name);
    });

    it("returns undefined outside 0-6", () => {
        expect(getDayOfWeek(7)).toBeUndefined();
    });
});
