// HTTP-level tests of COMMUNITY-009: reporting a comment, the @mention suggestions and the admin's comment moderation.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/services/activityNotificationService.js", () => ({ default: { commentAdded: vi.fn(), commentEdited: vi.fn(), commentLiked: vi.fn(), commentsRemoved: vi.fn() } }));
vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({
    default: { findById: vi.fn(), updateById: vi.fn(), findCardsByIds: vi.fn(), findActiveByUsernames: vi.fn(), findMentionable: vi.fn(), findMentionableByIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { findPublicById: vi.fn(), findActiveByIds: vi.fn() } }));
vi.mock("../../src/repositories/postCommentRepository.js", () => ({
    default: { findById: vi.fn(), listByIds: vi.fn(), setHidden: vi.fn(), recentWriterIds: vi.fn(), create: vi.fn(), countByTrip: vi.fn(), repliesCounts: vi.fn() },
}));
vi.mock("../../src/repositories/contentRepository.js", () => ({
    default: { reportExists: vi.fn(), createReport: vi.fn(), listReportsByType: vi.fn(), settleReportsOfTarget: vi.fn(), createLog: vi.fn() },
}));
vi.mock("../../src/repositories/followRepository.js", () => ({ default: { exists: vi.fn(), followingIds: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: commentRepository } = await import("../../src/repositories/postCommentRepository.js");
const { default: contentRepository } = await import("../../src/repositories/contentRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const OWNER = "64b000000000000000000001";
const WRITER = "64b000000000000000000002";
const READER = "64b000000000000000000003";
const ADMIN = "64b000000000000000000004";
const POST = "64b0000000000000000000a1";
const COMMENT = "64b0000000000000000000c1";
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const account = (id, role = "user") => ({ _id: id, username: `user_${id.slice(-1)}`, isActive: "active", role, refreshToken: generateRefreshToken({ _id: id }) });
const stored = (extra = {}) => ({ _id: COMMENT, tripId: POST, userId: WRITER, content: "Hay quá", createdAt: new Date(0), hidden: false, moderation: [], ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    const accounts = { [OWNER]: account(OWNER), [WRITER]: account(WRITER), [READER]: account(READER), [ADMIN]: account(ADMIN, "admin") };
    userRepository.findById.mockImplementation(async (id) => accounts[id] ?? null);
    userRepository.findCardsByIds.mockResolvedValue([{ _id: WRITER, fullname: "Lan Anh", username: "lan_anh" }]);
    tripPlanRepository.findPublicById.mockImplementation(async (id) => (id === POST ? { _id: POST, userId: OWNER, nameTrip: "Da Lat" } : null));
    tripPlanRepository.findActiveByIds.mockResolvedValue([{ _id: POST, nameTrip: "Da Lat" }]);
    commentRepository.findById.mockResolvedValue(stored());
    contentRepository.reportExists.mockResolvedValue(false);
});

describe("POST /public-trip/:id/comments/:commentId/report", () => {
    const url = `/public-trip/${POST}/comments/${COMMENT}/report`;

    it("a signed-in user reports a comment (201) and the report is stored for the admins", async () => {
        const res = await request(app).post(url).set("Authorization", auth(READER)).send({ reason: "spam" });

        expect(res.status).toBe(201);
        expect(res.body).toEqual({ message: "Report sent successfully" });
        expect(contentRepository.createReport).toHaveBeenCalledWith(expect.objectContaining({ type: "comment", reason: "spam", reporterId: READER, targetId: COMMENT }));
    });

    it("needs signing in, a valid reason, and refuses your own comment and a repeated report", async () => {
        expect((await request(app).post(url).send({ reason: "spam" })).status).toBe(401);
        expect((await request(app).post(url).set("Authorization", auth(READER)).send({ reason: "bored" })).status).toBe(400);
        expect((await request(app).post(url).set("Authorization", auth(WRITER)).send({ reason: "spam" })).status).toBe(400);
        contentRepository.reportExists.mockResolvedValue(true);
        expect((await request(app).post(url).set("Authorization", auth(READER)).send({ reason: "spam" })).status).toBe(409);
    });

    it("404 for a private post", async () => {
        const res = await request(app).post(`/public-trip/64b0000000000000000000ff/comments/${COMMENT}/report`).set("Authorization", auth(READER)).send({ reason: "spam" });

        expect(res.status).toBe(404);
    });
});

describe("GET /public-trip/:id/mention-suggestions", () => {
    it("suggests active accounts by prefix for a signed-in user", async () => {
        userRepository.findMentionable.mockResolvedValue([{ _id: OWNER, username: "minh_tran", fullname: "Minh", image: "" }]);

        const res = await request(app).get(`/public-trip/${POST}/mention-suggestions?q=min`).set("Authorization", auth(READER));

        expect(res.status).toBe(200);
        expect(res.body.items).toEqual([{ id: OWNER, username: "minh_tran", fullname: "Minh", image: "" }]);
    });

    it("needs signing in", async () => {
        expect((await request(app).get(`/public-trip/${POST}/mention-suggestions?q=min`)).status).toBe(401);
    });
});

describe("admin comment moderation", () => {
    it("lists the reported comments for an admin only", async () => {
        contentRepository.listReportsByType.mockResolvedValue([{ _id: "r1", type: "comment", targetId: COMMENT, reason: "spam", status: "pending", createdAt: new Date(5) }]);
        commentRepository.listByIds.mockResolvedValue([stored()]);

        const ok = await request(app).get("/admin/comments/reported").set("Authorization", auth(ADMIN));
        const denied = await request(app).get("/admin/comments/reported").set("Authorization", auth(READER));

        expect(ok.status).toBe(200);
        expect(ok.body.items[0]).toMatchObject({ id: COMMENT, reportsCount: 1, hidden: false });
        expect(denied.status).toBe(403);
        expect((await request(app).get("/admin/comments/reported")).status).toBe(401);
    });

    it("hides, then restores a comment, keeping the history", async () => {
        commentRepository.setHidden.mockResolvedValue(stored({ hidden: true, moderation: [{ action: "hide", byName: "x", at: new Date(1) }] }));
        const hidden = await request(app).post(`/admin/comments/${COMMENT}/hide`).set("Authorization", auth(ADMIN)).send({ note: "abuse" });

        commentRepository.findById.mockResolvedValue(stored({ hidden: true }));
        commentRepository.setHidden.mockResolvedValue(stored({ hidden: false }));
        const restored = await request(app).post(`/admin/comments/${COMMENT}/restore`).set("Authorization", auth(ADMIN)).send({});

        expect(hidden.status).toBe(200);
        expect(hidden.body).toMatchObject({ message: "Comment hidden", hidden: true });
        expect(restored.status).toBe(200);
        expect(restored.body).toMatchObject({ message: "Comment restored", hidden: false });
    });

    it("a normal user cannot hide a comment", async () => {
        const res = await request(app).post(`/admin/comments/${COMMENT}/hide`).set("Authorization", auth(READER)).send({});

        expect(res.status).toBe(403);
        expect(commentRepository.setHidden).not.toHaveBeenCalled();
    });
});
