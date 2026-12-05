// HTTP-level tests of comments on posts: reading without signing in, writing, who may delete, and 404s.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { findPublicById: vi.fn() } }));
vi.mock("../../src/repositories/postCommentRepository.js", () => ({
    default: { create: vi.fn(), findById: vi.fn(), listByTrip: vi.fn(), countByTrip: vi.fn(), countByTrips: vi.fn(), deleteById: vi.fn() },
}));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: commentRepository } = await import("../../src/repositories/postCommentRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const OWNER = "64b000000000000000000001";
const WRITER = "64b000000000000000000002";
const STRANGER = "64b000000000000000000003";
const ADMIN = "64b000000000000000000004";
const POST = "64b0000000000000000000a1";
const COMMENT = "64b0000000000000000000c1";
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const account = (id, role = "user") => ({ _id: id, username: "u", isActive: "active", role, refreshToken: generateRefreshToken({ _id: id }) });
const stored = { _id: COMMENT, tripId: POST, userId: WRITER, content: "Hay quá", createdAt: new Date(0) };

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    const accounts = { [OWNER]: account(OWNER), [WRITER]: account(WRITER), [STRANGER]: account(STRANGER), [ADMIN]: account(ADMIN, "admin") };
    userRepository.findById.mockImplementation(async (id) => accounts[id] ?? null);
    userRepository.findCardsByIds.mockResolvedValue([{ _id: WRITER, fullname: "Lan Anh", image: "" }]);
    tripPlanRepository.findPublicById.mockImplementation(async (id) => (id === POST ? { _id: POST, userId: OWNER, nameTrip: "Da Lat" } : null));
    commentRepository.listByTrip.mockResolvedValue([stored]);
    commentRepository.countByTrip.mockResolvedValue(1);
    commentRepository.create.mockResolvedValue(stored);
    commentRepository.findById.mockResolvedValue(stored);
});

describe("GET /public-trip/:id/comments", () => {
    it("anybody can read them, with the writer's card and no user id", async () => {
        const res = await request(app).get(`/public-trip/${POST}/comments`).expect(200);

        expect(res.body.total).toBe(1);
        expect(res.body.items[0]).toMatchObject({ content: "Hay quá", author: { id: WRITER, fullname: "Lan Anh" }, canDelete: false });
        expect(JSON.stringify(res.body)).not.toContain("userId");
    });

    it("404 for a private or unknown post", async () => {
        await request(app).get("/public-trip/64b0000000000000000000b9/comments").expect(404);
        await request(app).get("/public-trip/not-an-id/comments").expect(404);
    });
});

describe("POST /public-trip/:id/comments", () => {
    const write = (body, id = WRITER) => request(app).post(`/public-trip/${POST}/comments`).set("Authorization", auth(id)).send(body);

    it("a signed-in user comments", async () => {
        const res = await write({ content: "Hay quá" }).expect(201);

        expect(commentRepository.create).toHaveBeenCalledWith(POST, WRITER, "Hay quá");
        expect(res.body).toMatchObject({ message: "Comment added", commentsCount: 1, item: { content: "Hay quá" } });
    });

    it.each([[{}], [{ content: "  " }], [{ content: 5 }], [{ content: "a".repeat(501) }]])("rejects %j with 400", async (body) => {
        await write(body).expect(400);
        expect(commentRepository.create).not.toHaveBeenCalled();
    });

    it("needs signing in", async () => {
        await request(app).post(`/public-trip/${POST}/comments`).send({ content: "x" }).expect(401);
    });
});

describe("DELETE /public-trip/:id/comments/:commentId", () => {
    const del = (id) => request(app).delete(`/public-trip/${POST}/comments/${COMMENT}`).set("Authorization", auth(id));

    it.each([[WRITER], [OWNER], [ADMIN]])("%s may delete it", async (id) => {
        await del(id).expect(200);
        expect(commentRepository.deleteById).toHaveBeenCalled();
    });

    it("a stranger gets 403 and the comment stays", async () => {
        await del(STRANGER).expect(403);
        expect(commentRepository.deleteById).not.toHaveBeenCalled();
    });

    it("needs signing in", async () => {
        await request(app).delete(`/public-trip/${POST}/comments/${COMMENT}`).expect(401);
    });
});
