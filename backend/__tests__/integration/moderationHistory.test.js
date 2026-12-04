// ADMIN-004: HTTP-level tests of the content moderation history: only admins read it, the filters
// reach the query, the detail shows who decided and when, and nothing is invented for old reports.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({
    default: { findById: vi.fn(), updateById: vi.fn() },
}));
vi.mock("../../src/repositories/contentRepository.js", () => ({
    default: { listDecidedReports: vi.fn(), findDecidedReport: vi.fn(), listDecisionLogs: vi.fn() },
}));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: contentRepository } = await import("../../src/repositories/contentRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER_ID = "64b000000000000000000001";
const ADMIN_ID = "64b0000000000000000000a1";
const REPORT_ID = "64b0000000000000000000c1";

const account = (id, role) => ({ _id: id, username: role, isActive: "active", role, refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;

const report = (extra = {}) => ({
    _id: REPORT_ID,
    type: "video",
    reason: "spam",
    content: "Clip lạ",
    authorName: "Bình",
    reporterId: "64b0000000000000000000d9",
    status: "rejected",
    createdAt: new Date("2026-12-01T08:00:00Z"),
    decidedAt: new Date("2026-12-02T09:30:00Z"),
    decidedBy: { _id: ADMIN_ID, fullname: "Admin An", username: "admin" },
    ...extra,
});

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    userRepository.findById.mockImplementation(async (id) => (String(id) === ADMIN_ID ? account(ADMIN_ID, "admin") : account(USER_ID, "user")));
});

describe("GET /admin/moderation/history", () => {
    it("needs a token", async () => {
        await request(app).get("/admin/moderation/history").expect(401);
        await request(app).get(`/admin/moderation/history/${REPORT_ID}`).expect(401);
    });

    it("is forbidden for a normal user: no data is read", async () => {
        await request(app).get("/admin/moderation/history").set("Authorization", auth(USER_ID)).expect(403, { message: "Permission denied" });
        await request(app).get(`/admin/moderation/history/${REPORT_ID}`).set("Authorization", auth(USER_ID)).expect(403);
        expect(contentRepository.listDecidedReports).not.toHaveBeenCalled();
        expect(contentRepository.findDecidedReport).not.toHaveBeenCalled();
    });

    it("lists the decided reports with reason, status, admin and time, and never the reporter", async () => {
        contentRepository.listDecidedReports.mockResolvedValue([report(), report({ _id: "64b0000000000000000000c2", status: "approved", decidedBy: undefined, decidedAt: undefined })]);

        const res = await request(app).get("/admin/moderation/history").set("Authorization", auth(ADMIN_ID)).expect(200);

        expect(res.body).toHaveLength(2);
        expect(res.body[0]).toMatchObject({
            id: REPORT_ID,
            content: "Clip lạ",
            reason: "spam",
            status: "rejected",
            decidedAt: "2026-12-02T09:30:00.000Z",
            decidedBy: { id: ADMIN_ID, name: "Admin An" },
        });
        // an old decision keeps no admin / time: nothing is made up
        expect(res.body[1]).toMatchObject({ status: "approved", decidedBy: null, decidedAt: null });
        expect(JSON.stringify(res.body)).not.toContain("64b0000000000000000000d9");
    });

    it("passes the status and date filters to the query", async () => {
        contentRepository.listDecidedReports.mockResolvedValue([]);

        await request(app)
            .get("/admin/moderation/history?status=approved&from=2026-12-01&to=2026-12-03")
            .set("Authorization", auth(ADMIN_ID))
            .expect(200, []);

        expect(contentRepository.listDecidedReports).toHaveBeenCalledWith({
            status: "approved",
            from: new Date("2026-12-01"),
            to: new Date("2026-12-03T23:59:59.999Z"),
            limit: 1000,
        });
    });

    it("rejects a status that is not a decision and bad dates with 400", async () => {
        await request(app).get("/admin/moderation/history?status=pending").set("Authorization", auth(ADMIN_ID)).expect(400);
        await request(app).get("/admin/moderation/history?from=nope").set("Authorization", auth(ADMIN_ID)).expect(400);
        await request(app).get("/admin/moderation/history?from=2026-12-05&to=2026-12-01").set("Authorization", auth(ADMIN_ID)).expect(400);
        expect(contentRepository.listDecidedReports).not.toHaveBeenCalled();
    });
});

describe("GET /admin/moderation/history/:id", () => {
    it("opens one decided report with what its decision wrote to the activity log", async () => {
        contentRepository.findDecidedReport.mockResolvedValue(report({ details: "Quảng cáo" }));
        contentRepository.listDecisionLogs.mockResolvedValue([
            { createdAt: new Date("2026-12-02T09:30:01Z"), action: "moderate", target: "rejected: Clip lạ", level: "info" },
            { createdAt: new Date("2026-12-02T09:30:02Z"), action: "moderate", target: "approved: Another report", level: "info" },
        ]);

        const res = await request(app).get(`/admin/moderation/history/${REPORT_ID}`).set("Authorization", auth(ADMIN_ID)).expect(200);

        expect(res.body).toMatchObject({ id: REPORT_ID, details: "Quảng cáo", decidedBy: { name: "Admin An" } });
        expect(res.body.activity).toEqual([{ at: "2026-12-02T09:30:01.000Z", action: "moderate", target: "rejected: Clip lạ", level: "info" }]);
    });

    it("404 for a pending / unknown report and for a bad id", async () => {
        contentRepository.findDecidedReport.mockResolvedValue(null);

        await request(app).get(`/admin/moderation/history/${REPORT_ID}`).set("Authorization", auth(ADMIN_ID)).expect(404);
        await request(app).get("/admin/moderation/history/not-an-id").set("Authorization", auth(ADMIN_ID)).expect(404);
    });
});
