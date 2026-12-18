// ADMIN-005: analytics of the admin dashboard: the range, the buckets of the charts, the comparison with the
// previous period and the figures that cannot be known.
import { beforeEach, describe, expect, it, vi } from "vitest";
import adminAnalyticsService, { bucketSeries, resolveRange } from "../../../src/services/adminAnalyticsService.js";
import adminRepository from "../../../src/repositories/adminRepository.js";
import contentRepository from "../../../src/repositories/contentRepository.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";

vi.mock("../../../src/repositories/adminRepository.js", () => ({
    default: Object.fromEntries(
        ["usersPerDay", "tripsPerDay", "countUsersBetween", "countTripsBetween", "countUsers", "countTrips", "countActiveUsersBetween"].map((name) => [name, vi.fn()]),
    ),
}));
vi.mock("../../../src/repositories/contentRepository.js", () => ({
    default: Object.fromEntries(["reportsPerDay", "countReportsBetween", "countReports", "reportsGroupedBy"].map((name) => [name, vi.fn()])),
}));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({
    default: Object.fromEntries(["postsPerDay", "countPostsBetween", "countPosts"].map((name) => [name, vi.fn()])),
}));

const NOW = Date.parse("2026-12-18T10:30:00Z");

beforeEach(() => {
    vi.resetAllMocks();
    adminRepository.usersPerDay.mockResolvedValue([{ _id: "2026-12-17", value: 4 }, { _id: "2026-12-18", value: 2 }]);
    adminRepository.tripsPerDay.mockResolvedValue([{ _id: "2026-12-10", value: 5 }]);
    tripPlanRepository.postsPerDay.mockResolvedValue([{ _id: "2026-12-12", value: 3 }]);
    contentRepository.reportsPerDay.mockResolvedValue([{ _id: "2026-12-12", value: 1 }]);
    adminRepository.countUsersBetween.mockResolvedValue(3);
    adminRepository.countTripsBetween.mockResolvedValue(10);
    tripPlanRepository.countPostsBetween.mockResolvedValue(0);
    contentRepository.countReportsBetween.mockResolvedValue(2);
    adminRepository.countUsers.mockResolvedValue(120);
    adminRepository.countTrips.mockResolvedValue(300);
    tripPlanRepository.countPosts.mockResolvedValue(40);
    contentRepository.countReports.mockResolvedValue(15);
    adminRepository.countActiveUsersBetween.mockResolvedValue(42);
    contentRepository.reportsGroupedBy.mockImplementation(async (field) =>
        ({ status: [{ _id: "pending", value: 1 }], reason: [{ _id: "spam", value: 1 }], type: [{ _id: "post", value: 1 }] })[field],
    );
});

describe("resolveRange", () => {
    it("defaults to the last 30 days, today included, one point a day", () => {
        const range = resolveRange({}, NOW);
        expect(range).toMatchObject({ days: 30, granularity: "day" });
        expect(new Date(range.last).toISOString()).toBe("2026-12-18T00:00:00.000Z");
        expect(new Date(range.first).toISOString()).toBe("2026-11-19T00:00:00.000Z");
    });

    it.each([
        ["2026-12-01", "2026-12-18", 18, "day"],
        ["2026-11-18", "2026-12-18", 31, "day"],
        ["2026-11-17", "2026-12-18", 32, "week"],
        ["2026-06-19", "2026-12-18", 183, "week"],
        ["2026-06-18", "2026-12-18", 184, "month"],
        ["2026-01-01", "2026-12-18", 352, "month"],
    ])("%s .. %s: %i days, by %s", (from, to, days, granularity) => {
        expect(resolveRange({ from, to }, NOW)).toMatchObject({ days, granularity });
    });

    it.each([
        [{ from: "18-12-2026" }, /from must be a date/],
        [{ to: "tomorrow" }, /to must be a date/],
        [{ from: "2026-02-31" }, /real date/],
        [{ from: ["2026-01-01"] }, /from must be a date/],
        [{ from: "2026-12-10", to: "2026-12-01" }, /not be after/],
        [{ to: "2026-12-19" }, /future/],
        [{ from: "2025-12-17", to: "2026-12-18" }, /longer than 366/],
    ])("rejects %j", (query, message) => {
        expect(() => resolveRange(query, NOW)).toThrow(expect.objectContaining({ status: 400, message: expect.stringMatching(message) }));
    });

    it("a chosen granularity wins over the automatic one", () => {
        expect(resolveRange({ from: "2026-12-01", to: "2026-12-18", granularity: "week" }, NOW).granularity).toBe("week");
        expect(resolveRange({ from: "2026-01-01", to: "2026-12-18", granularity: "week" }, NOW).granularity).toBe("week");
        expect(resolveRange({ from: "2026-09-20", to: "2026-12-18", granularity: "day" }, NOW)).toMatchObject({ days: 90, granularity: "day" });
        expect(resolveRange({ from: "2026-12-10", to: "2026-12-18", granularity: "month" }, NOW).granularity).toBe("month");
    });

    it.each([
        [{ granularity: "year" }, /granularity must be one of/],
        [{ granularity: "" }, /granularity must be one of/],
        [{ from: "2026-01-01", granularity: "day" }, /limited to 92 days/],
    ])("rejects %j", (query, message) => {
        expect(() => resolveRange(query, NOW)).toThrow(expect.objectContaining({ status: 400, message: expect.stringMatching(message) }));
    });

    it("the chosen granularity shapes the series", async () => {
        const result = await adminAnalyticsService.analytics({ from: "2026-12-01", to: "2026-12-18", granularity: "week" }, NOW);

        expect(result.range.granularity).toBe("week");
        expect(result.series.users).toHaveLength(3);
        expect(result.summary.newUsers.value).toBe(6);
    });

    it("accepts exactly 366 days", () => {
        expect(resolveRange({ from: "2025-12-18", to: "2026-12-18" }, NOW).days).toBe(366);
    });
});

describe("bucketSeries", () => {
    const first = Date.parse("2026-12-01T00:00:00Z");

    it("one point a day, zeros included", () => {
        const points = bucketSeries([{ _id: "2026-12-02", value: 3 }], first, 3, "day");
        expect(points).toEqual([
            { date: "2026-12-01T00:00:00.000Z", value: 0 },
            { date: "2026-12-02T00:00:00.000Z", value: 3 },
            { date: "2026-12-03T00:00:00.000Z", value: 0 },
        ]);
    });

    it("weeks of 7 days from the first day; the last one may be shorter", () => {
        const perDay = [{ _id: "2026-12-01", value: 1 }, { _id: "2026-12-07", value: 2 }, { _id: "2026-12-08", value: 4 }, { _id: "2026-12-10", value: 8 }];
        expect(bucketSeries(perDay, first, 10, "week").map((p) => p.value)).toEqual([3, 12]);
    });

    it("calendar months; the first one starts at the first day of the range", () => {
        const start = Date.parse("2026-10-20T00:00:00Z");
        const perDay = [{ _id: "2026-10-25", value: 1 }, { _id: "2026-11-01", value: 2 }, { _id: "2026-12-05", value: 4 }];
        const points = bucketSeries(perDay, start, 60, "month");
        expect(points.map((p) => [p.date.slice(0, 10), p.value])).toEqual([["2026-10-20", 1], ["2026-11-01", 2], ["2026-12-01", 4]]);
    });
});

describe("analytics", () => {
    it("sums every metric from the per-day counts and compares with the previous period", async () => {
        const result = await adminAnalyticsService.analytics({ from: "2026-12-01", to: "2026-12-18" }, NOW);

        expect(result.range).toEqual({ from: "2026-12-01", to: "2026-12-18", days: 18, granularity: "day" });
        // the previous period has the same length, right before
        expect(result.previousRange).toEqual({ from: "2026-11-13", to: "2026-11-30" });
        expect(result.summary.newUsers).toEqual({ value: 6, previous: 3, delta: 1 });
        expect(result.summary.trips).toEqual({ value: 5, previous: 10, delta: -0.5 });
        expect(result.summary.reports).toEqual({ value: 1, previous: 2, delta: -0.5 });
        expect(result.totals).toEqual({ users: 120, trips: 300, posts: 40, reports: 15 });
        expect(result.series.users).toHaveLength(18);
        expect(result.series.users.at(-1)).toEqual({ date: "2026-12-18T00:00:00.000Z", value: 2 });
    });

    it("asks the database for exactly the range and the previous one (UTC days, end excluded)", async () => {
        await adminAnalyticsService.analytics({ from: "2026-12-01", to: "2026-12-18" }, NOW);

        expect(adminRepository.usersPerDay).toHaveBeenCalledWith(new Date("2026-12-01T00:00:00Z"), new Date("2026-12-19T00:00:00Z"));
        expect(adminRepository.countUsersBetween).toHaveBeenCalledWith(new Date("2026-11-13T00:00:00Z"), new Date("2026-12-01T00:00:00Z"));
    });

    it("has no comparison (null) when the previous period had nothing", async () => {
        const result = await adminAnalyticsService.analytics({ from: "2026-12-01", to: "2026-12-18" }, NOW);

        expect(result.summary.posts).toEqual({ value: 3, previous: 0, delta: null });
    });

    it("counts the active users only when the range reaches today", async () => {
        const now = await adminAnalyticsService.analytics({ from: "2026-12-01", to: "2026-12-18" }, NOW);
        expect(now.summary.activeUsers).toEqual({ available: true, value: 42 });

        adminRepository.countActiveUsersBetween.mockClear();
        const past = await adminAnalyticsService.analytics({ from: "2026-11-01", to: "2026-11-30" }, NOW);
        expect(past.summary.activeUsers).toEqual({ available: false, value: null });
        expect(adminRepository.countActiveUsersBetween).not.toHaveBeenCalled();
    });

    it("the moderation numbers list every status, reason and type (zero when none)", async () => {
        const { reports } = await adminAnalyticsService.analytics({}, NOW);

        expect(reports.byStatus).toEqual({ pending: 1, approved: 0, rejected: 0 });
        expect(reports.byReason).toMatchObject({ spam: 1, inappropriate: 0, other: 0 });
        expect(Object.keys(reports.byType)).toEqual(["challengePhoto", "chatMessage", "profile", "video", "post", "comment"]);
        expect(reports.byType.post).toBe(1);
    });

    it("an empty period gives zeros and no comparison, not an error", async () => {
        for (const repo of [adminRepository.usersPerDay, adminRepository.tripsPerDay, tripPlanRepository.postsPerDay, contentRepository.reportsPerDay]) {
            repo.mockResolvedValue([]);
        }
        for (const count of [adminRepository.countUsersBetween, adminRepository.countTripsBetween, tripPlanRepository.countPostsBetween, contentRepository.countReportsBetween]) {
            count.mockResolvedValue(0);
        }
        contentRepository.reportsGroupedBy.mockResolvedValue([]);

        const result = await adminAnalyticsService.analytics({}, NOW);

        expect(result.summary.newUsers).toEqual({ value: 0, previous: 0, delta: null });
        expect(result.series.trips.every((point) => point.value === 0)).toBe(true);
        expect(result.reports.byStatus).toEqual({ pending: 0, approved: 0, rejected: 0 });
    });

    it("rejects a bad range before reading anything", async () => {
        await expect(adminAnalyticsService.analytics({ from: "x" }, NOW)).rejects.toMatchObject({ status: 400 });
        expect(adminRepository.usersPerDay).not.toHaveBeenCalled();
    });
});
