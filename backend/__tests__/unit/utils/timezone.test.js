import { describe, expect, it } from "vitest";
import { addDays, isValidTimezone, localNow, minutesOf, TIME_PATTERN, ymdOf, zonedInstant } from "../../../src/utils/timezone.js";

describe("isValidTimezone", () => {
    it("accepts IANA names and refuses everything else", () => {
        expect(isValidTimezone("Asia/Ho_Chi_Minh")).toBe(true);
        expect(isValidTimezone("America/New_York")).toBe(true);
        expect(isValidTimezone("UTC")).toBe(true);
        for (const bad of ["Mars/Phobos", "", "x".repeat(65), null, undefined, 5, {}]) {
            expect(isValidTimezone(bad)).toBe(false);
        }
    });
});

describe("localNow", () => {
    // 2026-12-20 18:30 UTC
    const now = new Date("2026-12-20T18:30:00Z");

    it("reads the same moment in each time zone (the date can differ)", () => {
        expect(localNow(now, "UTC")).toEqual({ ymd: "2026-12-20", minutes: 18 * 60 + 30 });
        expect(localNow(now, "Asia/Ho_Chi_Minh")).toEqual({ ymd: "2026-12-21", minutes: 1 * 60 + 30 }); // UTC+7: next day
        expect(localNow(now, "America/Los_Angeles")).toEqual({ ymd: "2026-12-20", minutes: 10 * 60 + 30 }); // UTC-8
        expect(localNow(now, "Pacific/Kiritimati")).toEqual({ ymd: "2026-12-21", minutes: 8 * 60 + 30 }); // UTC+14
    });

    it("returns midnight as 0 minutes, never 24:00", () => {
        expect(localNow(new Date("2026-12-20T17:00:00Z"), "Asia/Ho_Chi_Minh")).toEqual({ ymd: "2026-12-21", minutes: 0 });
    });

    it("follows daylight saving time", () => {
        expect(localNow(new Date("2026-07-01T12:00:00Z"), "America/New_York").minutes).toBe(8 * 60); // UTC-4
        expect(localNow(new Date("2026-01-01T12:00:00Z"), "America/New_York").minutes).toBe(7 * 60); // UTC-5
    });
});

describe("calendar dates", () => {
    it("reads a stored trip date as its UTC calendar date", () => {
        expect(ymdOf("2026-12-20T00:00:00.000Z")).toBe("2026-12-20");
        expect(ymdOf(new Date("2027-01-01T23:59:00Z"))).toBe("2027-01-01");
    });

    it("adds days across month and year ends", () => {
        expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
        expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
        expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
        expect(addDays("2026-12-20", 0)).toBe("2026-12-20");
    });

    it("parses HH:MM", () => {
        expect(minutesOf("08:30")).toBe(510);
        expect(minutesOf("00:00")).toBe(0);
        expect(["00:00", "08:05", "23:59"].every((t) => TIME_PATTERN.test(t))).toBe(true);
        expect(["24:00", "8:00", "12:60", "ab:cd", ""].some((t) => TIME_PATTERN.test(t))).toBe(false);
    });
});

describe("zonedInstant", () => {
    it("is the UTC moment of a local date and time", () => {
        expect(zonedInstant("2026-12-20", "08:00", "Asia/Ho_Chi_Minh").toISOString()).toBe("2026-12-20T01:00:00.000Z");
        expect(zonedInstant("2026-12-20", "20:00", "America/Los_Angeles").toISOString()).toBe("2026-12-21T04:00:00.000Z");
        expect(zonedInstant("2026-12-20", "00:00", "UTC").toISOString()).toBe("2026-12-20T00:00:00.000Z");
    });

    it("handles the daylight saving offset of that date", () => {
        expect(zonedInstant("2026-07-01", "08:00", "America/New_York").toISOString()).toBe("2026-07-01T12:00:00.000Z");
        expect(zonedInstant("2026-01-01", "08:00", "America/New_York").toISOString()).toBe("2026-01-01T13:00:00.000Z");
    });
});
