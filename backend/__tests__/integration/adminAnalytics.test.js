// ADMIN-005: HTTP-level tests of GET /admin/analytics: only admins, the range reaches the queries, bad ranges are 400.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/adminRepository.js", () => ({
    default: Object.fromEntries(
        ["usersPerDay", "tripsPerDay", "countUsersBetween", "countTripsBetween", "countUsers", "countTrips", "countActiveUsersBetween"].map((name) => [name, vi.fn()]),
    ),
}));
vi.mock("../../src/repositories/contentRepository.js", () => ({
    default: Object.fromEntries(["reportsPerDay", "countReportsBetween", "countReports", "reportsGroupedBy"].map((name) => [name, vi.fn()])),
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({
    default: Object.fromEntries(["postsPerDay", "countPostsBetween", "countPosts"].map((name) => [name, vi.fn()])),
}));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: adminRepository } = await import("../../src/repositories/adminRepository.js");
const { default: contentRepository } = await import("../../src/repositories/contentRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER_ID = "64b000000000000000000001";
const ADMIN_ID = "64b0000000000000000000a1";
const account = (id, role) => ({ _id: id, username: role, isActive: "active", role, refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    userRepository.findById.mockImplementation(async (id) => (String(id) === ADMIN_ID ? account(ADMIN_ID, "admin") : account(USER_ID, "user")));
    for (const repo of [adminRepository.usersPerDay, adminRepository.tripsPerDay, tripPlanRepository.postsPerDay, contentRepository.reportsPerDay, contentRepository.reportsGroupedBy]) {
        repo.mockResolvedValue([]);
    }
    for (const count of [
        adminRepository.countUsersBetween, adminRepository.countTripsBetween, adminRepository.countUsers, adminRepository.countTrips, adminRepository.countActiveUsersBetween,
        tripPlanRepository.countPostsBetween, tripPlanRepository.countPosts, contentRepository.countReportsBetween, contentRepository.countReports,
    ]) {
        count.mockResolvedValue(0);
    }
});

describe("GET /admin/analytics", () => {
    it("needs a token", async () => {
        await request(app).get("/admin/analytics").expect(401);
    });

    it("is forbidden for a normal user: nothing is counted", async () => {
        await request(app).get("/admin/analytics").set("Authorization", auth(USER_ID)).expect(403, { message: "Permission denied" });
        expect(adminRepository.usersPerDay).not.toHaveBeenCalled();
        expect(contentRepository.reportsPerDay).not.toHaveBeenCalled();
    });

    it("answers the summary, the four series and the moderation numbers; no record or personal data", async () => {
        const res = await request(app).get("/admin/analytics?from=2026-12-01&to=2026-12-10").set("Authorization", auth(ADMIN_ID)).expect(200);

        expect(Object.keys(res.body).sort()).toEqual(["previousRange", "range", "reports", "series", "summary", "totals"]);
        expect(res.body.range).toEqual({ from: "2026-12-01", to: "2026-12-10", days: 10, granularity: "day" });
        expect(Object.keys(res.body.series)).toEqual(["users", "trips", "posts", "reports"]);
        expect(res.body.series.users).toHaveLength(10);
        expect(res.body.summary.newUsers).toEqual({ value: 0, previous: 0, delta: null });
    });

    it("sends the range to the database as UTC days", async () => {
        await request(app).get("/admin/analytics?from=2026-12-01&to=2026-12-10").set("Authorization", auth(ADMIN_ID)).expect(200);

        expect(adminRepository.usersPerDay).toHaveBeenCalledWith(new Date("2026-12-01T00:00:00Z"), new Date("2026-12-11T00:00:00Z"));
    });

    it("groups by the chosen granularity", async () => {
        const res = await request(app).get("/admin/analytics?from=2026-12-01&to=2026-12-18&granularity=week").set("Authorization", auth(ADMIN_ID)).expect(200);

        expect(res.body.range.granularity).toBe("week");
        expect(res.body.series.users).toHaveLength(3);
    });

    it.each(["from=nope", "granularity=year", "from=2026-01-01&granularity=day", "from=2026-12-10&to=2026-12-01", "to=2999-01-01", "from=2020-01-01"])("answers 400 for ?%s", async (query) => {
        await request(app).get(`/admin/analytics?${query}`).set("Authorization", auth(ADMIN_ID)).expect(400);
        expect(adminRepository.usersPerDay).not.toHaveBeenCalled();
    });
});
