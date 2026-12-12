// HTTP-level tests of the community activity notifications (COMMUNITY-010): a like, a comment, a reply, a
// follow, a mention, a comment like and a save create the right notification for the right account, never
// for the person who acted, never twice, and never for a kind the recipient turned off.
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
    default: { findById: vi.fn(), updateById: vi.fn(), findCardsByIds: vi.fn(), findActiveByUsernames: vi.fn(), findPeopleByIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({
    default: { findPublicById: vi.fn(), listPublic: vi.fn(), countPublic: vi.fn(), countPostsByUser: vi.fn(), countActiveByUser: vi.fn(), countActiveIn: vi.fn() },
}));
vi.mock("../../src/repositories/favoriteTripRepository.js", () => ({ default: { tripIdsByUser: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/postCommentRepository.js", () => ({
    default: {
        create: vi.fn(), findById: vi.fn(), repliesCounts: vi.fn(), countByTrip: vi.fn(), countByTrips: vi.fn(),
        setReaction: vi.fn(), removeLike: vi.fn(), deleteById: vi.fn(), replyIds: vi.fn(), updateContent: vi.fn(),
    },
}));
vi.mock("../../src/repositories/postReactionRepository.js", () => ({ default: { statsByTrips: async () => ({}), typesByUser: async () => ({}) } }));
vi.mock("../../src/repositories/postLikeRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), countByTrip: vi.fn(), countByTrips: vi.fn(), likedTripIds: vi.fn() },
}));
vi.mock("../../src/repositories/savedPostRepository.js", () => ({ default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), savedTripIds: vi.fn() } }));
vi.mock("../../src/repositories/followRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), countFollowers: vi.fn(), countFollowing: vi.fn(), followingIds: async () => [] },
}));
vi.mock("../../src/repositories/notificationRepository.js", () => ({
    default: { createOnce: vi.fn(), removeByComments: vi.fn(), countUnread: vi.fn(), listByUser: vi.fn(), countByUser: vi.fn() },
}));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: commentRepository } = await import("../../src/repositories/postCommentRepository.js");
const { default: postLikeRepository } = await import("../../src/repositories/postLikeRepository.js");
const { default: followRepository } = await import("../../src/repositories/followRepository.js");
const { default: notificationRepository } = await import("../../src/repositories/notificationRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const ME = "64b000000000000000000001"; // the one who acts
const OWNER = "64b000000000000000000002"; // owner of the post
const FRIEND = "64b000000000000000000003"; // writer of another comment / mentioned
const POST = "64b0000000000000000000a1";
const COMMENT = "64b0000000000000000000c1"; // a comment of FRIEND
const NEW_COMMENT = "64b0000000000000000000c9";
const auth = (id = ME) => `Bearer ${generateAccessToken({ _id: id })}`;
let accounts;
let stored; // dedupeKey -> row, standing in for the unique index

const created = () => [...stored.values()];

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    const account = (id, username, extra = {}) => ({ _id: id, username, isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: id }), ...extra });
    accounts = { [ME]: account(ME, "me"), [OWNER]: account(OWNER, "owner"), [FRIEND]: account(FRIEND, "friend_x") };
    userRepository.findById.mockImplementation(async (id) => accounts[String(id)] ?? null);
    userRepository.findCardsByIds.mockResolvedValue([]);
    userRepository.findActiveByUsernames.mockImplementation(async (names) => Object.values(accounts).filter((a) => names.includes(a.username)));
    tripPlanRepository.findPublicById.mockImplementation(async (id) => (id === POST ? { _id: POST, userId: OWNER, nameTrip: "Da Lat", visibility: "public" } : null));
    tripPlanRepository.countPostsByUser.mockResolvedValue(0);
    tripPlanRepository.countActiveByUser.mockResolvedValue(0);
    tripPlanRepository.countActiveIn.mockResolvedValue(0);
    stored = new Map();
    notificationRepository.createOnce.mockImplementation(async (row) => {
        const key = `${row.userId}:${row.dedupeKey}`;
        if (stored.has(key)) {
            return false;
        }
        stored.set(key, row);
        return true;
    });
    postLikeRepository.exists.mockResolvedValue(true);
    postLikeRepository.countByTrip.mockResolvedValue(1);
    commentRepository.findById.mockImplementation(async (id) => (id === COMMENT ? { _id: COMMENT, tripId: POST, userId: FRIEND, content: "Đẹp quá", likesCount: 1 } : null));
    commentRepository.create.mockImplementation(async (tripId, userId, content, parentId) => ({ _id: NEW_COMMENT, tripId, userId, content, parentId, createdAt: new Date() }));
    commentRepository.repliesCounts.mockResolvedValue({});
    commentRepository.countByTrip.mockResolvedValue(2);
    commentRepository.replyIds.mockResolvedValue([]);
    followRepository.exists.mockResolvedValue(true);
    followRepository.countFollowers.mockResolvedValue(1);
    followRepository.countFollowing.mockResolvedValue(0);
});

describe("likes and saves", () => {
    it("a reaction notifies the owner of the post, with the actor and the reaction", async () => {
        const res = await request(app).post(`/public-trip/${POST}/like`).set("Authorization", auth()).send({ type: "love" });
        expect(res.status).toBe(200);
        expect(created()).toHaveLength(1);
        expect(created()[0]).toMatchObject({ userId: OWNER, type: "post_like", actorId: ME, tripId: POST, data: { postTitle: "Da Lat", reaction: "love" } });
    });

    it("liking again, or liking then unliking then liking, notifies once", async () => {
        const like = () => request(app).post(`/public-trip/${POST}/like`).set("Authorization", auth());
        await like();
        await like();
        await request(app).delete(`/public-trip/${POST}/like`).set("Authorization", auth());
        await like();
        expect(created()).toHaveLength(1);
    });

    it("the owner liking their own post notifies nobody", async () => {
        const res = await request(app).post(`/public-trip/${POST}/like`).set("Authorization", auth(OWNER));
        expect(res.status).toBe(200);
        expect(created()).toHaveLength(0);
    });

    it("an owner who turned likes off gets nothing, but still gets saves", async () => {
        accounts[OWNER].notificationPreferences = { likes: false };
        await request(app).post(`/public-trip/${POST}/like`).set("Authorization", auth());
        expect(created()).toHaveLength(0);
        await request(app).post(`/public-trip/${POST}/save`).set("Authorization", auth());
        expect(created().map((row) => row.type)).toEqual(["post_save"]);
    });

    it("a post that cannot be liked creates no notification", async () => {
        const res = await request(app).post("/public-trip/64b0000000000000000000ff/like").set("Authorization", auth());
        expect(res.status).toBe(404);
        expect(created()).toHaveLength(0);
    });

    it("a notification problem never breaks the like", async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        notificationRepository.createOnce.mockRejectedValue(new Error("db down"));
        const res = await request(app).post(`/public-trip/${POST}/like`).set("Authorization", auth());
        expect(res.status).toBe(200);
        spy.mockRestore();
    });
});

describe("comments, replies, mentions", () => {
    const comment = (body) => request(app).post(`/public-trip/${POST}/comments`).set("Authorization", auth()).send(body);

    it("a comment notifies the owner of the post", async () => {
        const res = await comment({ content: "Chuyến đi tuyệt vời" });
        expect(res.status).toBeLessThan(300);
        expect(created()).toHaveLength(1);
        expect(created()[0]).toMatchObject({ userId: OWNER, type: "post_comment", actorId: ME, tripId: POST, commentId: NEW_COMMENT, data: { snippet: "Chuyến đi tuyệt vời" } });
    });

    it("a reply notifies the writer of the answered comment AND the owner of the post", async () => {
        await comment({ content: "Đồng ý!", parentId: COMMENT });
        expect(created().map((row) => `${row.type}>${row.userId}`).sort()).toEqual([`comment_reply>${FRIEND}`, `post_comment>${OWNER}`].sort());
    });

    it("an @username mention notifies the mentioned account, once, instead of the weaker types", async () => {
        await comment({ content: "Hỏi @friend_x và @owner nhé, @me cũng đi", parentId: COMMENT });
        expect(created().map((row) => `${row.type}>${row.userId}`).sort()).toEqual([`mention>${FRIEND}`, `mention>${OWNER}`].sort());
    });

    it("a mention of somebody who turned mentions off is not delivered", async () => {
        accounts[FRIEND].notificationPreferences = { mentions: false };
        await comment({ content: "Hỏi @friend_x nhé" });
        expect(created().map((row) => `${row.type}>${row.userId}`)).toEqual([`post_comment>${OWNER}`]);
    });

    it("writing on your own post notifies nobody", async () => {
        const res = await request(app).post(`/public-trip/${POST}/comments`).set("Authorization", auth(OWNER)).send({ content: "Cảm ơn mọi người" });
        expect(res.status).toBeLessThan(300);
        expect(created()).toHaveLength(0);
    });

    it("an invalid comment creates nothing", async () => {
        expect((await comment({ content: "  " })).status).toBe(400);
        expect(created()).toHaveLength(0);
    });

    it("liking a comment notifies its writer, once; removing the like notifies nobody", async () => {
        const like = () => request(app).post(`/public-trip/${POST}/comments/${COMMENT}/like`).set("Authorization", auth()).send({ type: "haha" });
        expect((await like()).status).toBe(200);
        await like();
        await request(app).delete(`/public-trip/${POST}/comments/${COMMENT}/like`).set("Authorization", auth());
        expect(created()).toHaveLength(1);
        expect(created()[0]).toMatchObject({ userId: FRIEND, type: "comment_like", commentId: COMMENT, data: { reaction: "haha", snippet: "Đẹp quá" } });
    });

    it("editing a comment to add an @mention notifies only the new name, once", async () => {
        commentRepository.findById.mockResolvedValue({ _id: COMMENT, tripId: POST, userId: ME, content: "Hỏi @friend_x" });
        commentRepository.updateContent.mockImplementation(async (_id, content) => ({ _id: COMMENT, tripId: POST, userId: ME, content, editedAt: new Date() }));
        const edit = (content) => request(app).put(`/public-trip/${POST}/comments/${COMMENT}`).set("Authorization", auth()).send({ content });

        expect((await edit("Hỏi @friend_x")).status).toBe(200);
        expect((await edit("Hỏi @friend_x")).status).toBe(200);
        expect((await edit("Hỏi @friend_x và @owner")).status).toBe(200);
        expect(created().map((row) => `${row.type}>${row.userId}`).sort()).toEqual([`mention>${FRIEND}`, `mention>${OWNER}`].sort());
    });

    it("removing a comment removes the notifications about it and its replies", async () => {
        commentRepository.findById.mockResolvedValue({ _id: COMMENT, tripId: POST, userId: ME, content: "x" });
        commentRepository.replyIds.mockResolvedValue(["64b0000000000000000000c2"]);
        const res = await request(app).delete(`/public-trip/${POST}/comments/${COMMENT}`).set("Authorization", auth());
        expect(res.status).toBe(200);
        expect(notificationRepository.removeByComments).toHaveBeenCalledWith([COMMENT, "64b0000000000000000000c2"]);
    });
});

describe("follows", () => {
    it("a follow notifies the followed account; following again notifies once", async () => {
        const follow = () => request(app).post(`/user/${FRIEND}/follow`).set("Authorization", auth());
        expect((await follow()).status).toBe(200);
        await follow();
        await request(app).delete(`/user/${FRIEND}/follow`).set("Authorization", auth());
        await follow();
        expect(created()).toHaveLength(1);
        expect(created()[0]).toMatchObject({ userId: FRIEND, type: "new_follower", actorId: ME });
        expect(created()[0].tripId).toBeUndefined();
    });

    it("following yourself, a missing or a suspended account notifies nobody", async () => {
        expect((await request(app).post(`/user/${ME}/follow`).set("Authorization", auth())).status).toBe(400);
        expect((await request(app).post("/user/64b0000000000000000000ee/follow").set("Authorization", auth())).status).toBe(404);
        accounts[FRIEND].isActive = "suspended";
        expect((await request(app).post(`/user/${FRIEND}/follow`).set("Authorization", auth())).status).toBe(403);
        expect(created()).toHaveLength(0);
    });

    it("a follower who turned follows off is not told", async () => {
        accounts[FRIEND].notificationPreferences = { follows: false };
        await request(app).post(`/user/${FRIEND}/follow`).set("Authorization", auth());
        expect(created()).toHaveLength(0);
    });
});
