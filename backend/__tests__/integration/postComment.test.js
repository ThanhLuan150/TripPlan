// HTTP-level tests of comments on posts: reading without signing in, writing, who may delete, and 404s.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/services/activityNotificationService.js", () => ({ default: { notify: vi.fn(), postLiked: vi.fn(), postSaved: vi.fn(), followed: vi.fn(), commentLiked: vi.fn(), commentAdded: vi.fn(), commentEdited: vi.fn(), commentsRemoved: vi.fn() } }));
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
    default: {
        create: vi.fn(), findById: vi.fn(), listByTrip: vi.fn(), listReplies: vi.fn(), countTopByTrip: vi.fn(), countReplies: vi.fn(), repliesCounts: vi.fn(),
        countByTrip: vi.fn(), countByTrips: vi.fn(), updateContent: vi.fn(), setReaction: vi.fn(), removeLike: vi.fn(), deleteById: vi.fn(), replyIds: vi.fn(),
    },
}));
vi.mock("../../src/repositories/followRepository.js", () => ({ default: { exists: vi.fn(), followingIds: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: followRepository } = await import("../../src/repositories/followRepository.js");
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
    commentRepository.replyIds.mockResolvedValue([]);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    const accounts = { [OWNER]: account(OWNER), [WRITER]: account(WRITER), [STRANGER]: account(STRANGER), [ADMIN]: account(ADMIN, "admin") };
    userRepository.findById.mockImplementation(async (id) => accounts[id] ?? null);
    userRepository.findCardsByIds.mockResolvedValue([{ _id: WRITER, fullname: "Lan Anh", image: "" }]);
    tripPlanRepository.findPublicById.mockImplementation(async (id) => (id === POST ? { _id: POST, userId: OWNER, nameTrip: "Da Lat" } : null));
    commentRepository.listByTrip.mockResolvedValue([stored]);
    commentRepository.countByTrip.mockResolvedValue(1);
    commentRepository.countTopByTrip.mockResolvedValue(1);
    commentRepository.repliesCounts.mockResolvedValue({});
    followRepository.exists.mockResolvedValue(false);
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

        expect(commentRepository.create).toHaveBeenCalledWith(POST, WRITER, "Hay quá", null, []);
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

describe("replies, likes, edits and the audience of the post", () => {
    const as = (id) => ({ Authorization: auth(id) });

    it("anybody reads the replies of a comment", async () => {
        commentRepository.listReplies.mockResolvedValue([{ ...stored, _id: "64b0000000000000000000c2", parentId: COMMENT }]);
        commentRepository.countReplies.mockResolvedValue(1);

        const res = await request(app).get(`/public-trip/${POST}/comments/${COMMENT}/replies`).expect(200);

        expect(res.body).toMatchObject({ total: 1, items: [{ parentId: COMMENT }] });
    });

    it("lists with a sort and a comment replied to", async () => {
        await request(app).get(`/public-trip/${POST}/comments?sort=relevant`).expect(200);
        expect(commentRepository.listByTrip).toHaveBeenCalledWith(POST, 0, 20, "relevant");

        const res = await request(app).post(`/public-trip/${POST}/comments`).set(as(STRANGER)).send({ content: "Đồng ý", parentId: COMMENT }).expect(201);
        expect(commentRepository.create).toHaveBeenCalledWith(POST, STRANGER, "Đồng ý", COMMENT, []);
        expect(res.body.message).toBe("Reply added");
    });

    it("only the writer edits; anybody signed in likes and unlikes", async () => {
        commentRepository.updateContent.mockResolvedValue({ ...stored, content: "Mới", editedAt: new Date(1) });

        await request(app).put(`/public-trip/${POST}/comments/${COMMENT}`).set(as(WRITER)).send({ content: "Mới" }).expect(200);
        await request(app).put(`/public-trip/${POST}/comments/${COMMENT}`).set(as(OWNER)).send({ content: "Mới" }).expect(403);
        await request(app).put(`/public-trip/${POST}/comments/${COMMENT}`).send({ content: "Mới" }).expect(401);

        const liked = await request(app).post(`/public-trip/${POST}/comments/${COMMENT}/like`).set(as(STRANGER)).expect(200);
        await request(app).delete(`/public-trip/${POST}/comments/${COMMENT}/like`).set(as(STRANGER)).expect(200);
        await request(app).post(`/public-trip/${POST}/comments/${COMMENT}/like`).expect(401);
        expect(liked.body).toMatchObject({ liked: true });
        expect(commentRepository.setReaction).toHaveBeenCalledWith(COMMENT, STRANGER, "like");
        expect(commentRepository.removeLike).toHaveBeenCalledWith(COMMENT, STRANGER);
    });

    it("a followers-only post answers 404 to a visitor and to a stranger, and works for the owner and a follower", async () => {
        tripPlanRepository.findPublicById.mockImplementation(async () => ({ _id: POST, userId: OWNER, nameTrip: "Da Lat", postAudience: "followers" }));
        const url = `/public-trip/${POST}/comments`;

        await request(app).get(url).expect(404);
        await request(app).get(url).set(as(STRANGER)).expect(404);
        await request(app).post(url).set(as(STRANGER)).send({ content: "x" }).expect(404);
        await request(app).get(url).set(as(OWNER)).expect(200);
        followRepository.exists.mockResolvedValue(true);
        await request(app).get(url).set(as(WRITER)).expect(200);
        await request(app).post(url).set(as(WRITER)).send({ content: "x" }).expect(201);
    });

    it("an only-me post is read by its owner alone, even for a follower", async () => {
        tripPlanRepository.findPublicById.mockImplementation(async () => ({ _id: POST, userId: OWNER, nameTrip: "Da Lat", postAudience: "only_me" }));
        followRepository.exists.mockResolvedValue(true);

        await request(app).get(`/public-trip/${POST}/comments`).set(as(WRITER)).expect(404);
        await request(app).get(`/public-trip/${POST}/comments`).set(as(OWNER)).expect(200);
    });
});
