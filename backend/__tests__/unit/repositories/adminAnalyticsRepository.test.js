// ADMIN-005: the analytics queries count in the database (aggregate / countDocuments), never load records.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { modelDouble } = vi.hoisted(() => ({
    modelDouble: () => ({ find: vi.fn(), aggregate: vi.fn(), countDocuments: vi.fn() }),
}));

vi.mock("../../../src/models/User.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/TripPlan.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/TripDay.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Challenge.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/UserChallengeProgress.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/ChatAi.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Question.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Response.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Video.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Showcase.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Announcement.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/ActivityLog.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/ContentReport.js", () => ({ default: modelDouble() }));
vi.mock("../../../src/models/Setting.js", () => ({ default: modelDouble(), SETTINGS_KEY: "app" }));

const { default: User } = await import("../../../src/models/User.js");
const { default: TripPlan } = await import("../../../src/models/TripPlan.js");
const { default: ContentReport } = await import("../../../src/models/ContentReport.js");
const { default: adminRepository } = await import("../../../src/repositories/adminRepository.js");
const { default: tripPlanRepository } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: contentRepository } = await import("../../../src/repositories/contentRepository.js");

const FROM = new Date("2026-03-01T00:00:00Z");
const TO = new Date("2026-04-01T00:00:00Z");
const group = (model) => model.aggregate.mock.calls[0][0];

beforeEach(() => vi.clearAllMocks());

describe("analytics queries", () => {
    it("users: accounts created in the period, grouped by UTC day", async () => {
        User.aggregate.mockResolvedValue([{ _id: "2026-03-02", value: 2 }]);

        await expect(adminRepository.usersPerDay(FROM, TO)).resolves.toEqual([{ _id: "2026-03-02", value: 2 }]);

        const [match, grouping] = group(User);
        expect(match).toEqual({ $match: { createdAt: { $gte: FROM, $lt: TO } } });
        expect(grouping.$group._id.$dateToString).toMatchObject({ format: "%Y-%m-%d", timezone: "UTC" });
        expect(grouping.$group.value).toEqual({ $sum: 1 });
    });

    it("active users: last activity in the period, deleted accounts left out", async () => {
        User.countDocuments.mockResolvedValue(9);

        await expect(adminRepository.countActiveUsersBetween(FROM, TO)).resolves.toBe(9);

        expect(User.countDocuments).toHaveBeenCalledWith({ isActive: { $ne: "delete" }, lastActiveAt: { $gte: FROM, $lt: TO } });
    });

    it("posts: public, not deleted, shared in the period", async () => {
        TripPlan.aggregate.mockResolvedValue([]);

        await tripPlanRepository.postsPerDay(FROM, TO);

        expect(group(TripPlan)[0]).toEqual({ $match: { visibility: "public", status: { $ne: "delete" }, postedAt: { $gte: FROM, $lt: TO } } });
    });

    it("reports: totals, per day and grouped by status / reason / type", async () => {
        ContentReport.countDocuments.mockResolvedValue(4);
        ContentReport.aggregate.mockResolvedValue([]);

        await contentRepository.countReports();
        await contentRepository.countReportsBetween(FROM, TO);
        await contentRepository.reportsPerDay(FROM, TO);
        await contentRepository.reportsGroupedBy("reason", FROM, TO);

        expect(ContentReport.countDocuments.mock.calls).toEqual([[{}], [{ createdAt: { $gte: FROM, $lt: TO } }]]);
        const [perDay, byReason] = ContentReport.aggregate.mock.calls.map(([pipeline]) => pipeline);
        expect(perDay[0]).toEqual({ $match: { createdAt: { $gte: FROM, $lt: TO } } });
        expect(byReason[1]).toEqual({ $group: { _id: "$reason", value: { $sum: 1 } } });
    });
});
