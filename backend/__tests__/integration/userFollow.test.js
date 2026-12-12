// HTTP-level tests of following users: authorization, follow / unfollow, duplicates, self follow, missing and blocked accounts.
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
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn(), searchPeople: vi.fn(), findPeopleByIds: vi.fn() } }));
vi.mock("../../src/repositories/followRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), countFollowers: vi.fn(), countFollowing: vi.fn(), followedAmong: vi.fn(), followerCounts: vi.fn(), listIds: vi.fn(), followingIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({
    default: { countPostsByUser: vi.fn(), countActiveByUser: vi.fn(), countActiveIn: vi.fn(), listPublic: vi.fn(), countPublic: vi.fn() },
}));
vi.mock("../../src/repositories/favoriteTripRepository.js", () => ({ default: { tripIdsByUser: vi.fn() } }));
vi.mock("../../src/repositories/contentRepository.js", () => ({ default: { listPublishedShowcase: vi.fn(), listPublishedVideos: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: followRepository } = await import("../../src/repositories/followRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: favoriteTripRepository } = await import("../../src/repositories/favoriteTripRepository.js");
const { default: contentRepository } = await import("../../src/repositories/contentRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const auth = `Bearer ${generateAccessToken({ _id: USER })}`;
let accounts;
// in-memory relation set standing in for the collection
let relations;
let trips;
let favoriteIds;

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    contentRepository.listPublishedShowcase.mockResolvedValue([]);
    contentRepository.listPublishedVideos.mockResolvedValue([]);
    accounts = {
        [USER]: { _id: USER, username: "me", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: USER }) },
        [OTHER]: { _id: OTHER, username: "other", fullname: "Other", email: "o@x.com", isActive: "active", role: "user", experience: 10 },
    };
    userRepository.findById.mockImplementation(async (id) => accounts[id] ?? null);
    userRepository.updateById.mockResolvedValue({});
    relations = new Set();
    // in-memory trips standing in for the collection: { id, userId, visibility, status }
    trips = [];
    favoriteIds = {};
    tripPlanRepository.countPostsByUser.mockImplementation(async (id) => trips.filter((t) => t.userId === id && t.visibility === "public" && t.status !== "delete").length);
    tripPlanRepository.countActiveByUser.mockImplementation(async (id) => trips.filter((t) => t.userId === id && t.status !== "delete").length);
    tripPlanRepository.countActiveIn.mockImplementation(async (ids) => trips.filter((t) => ids.includes(t.id) && t.status !== "delete").length);
    favoriteTripRepository.tripIdsByUser.mockImplementation(async (id) => favoriteIds[id] ?? []);
    followRepository.add.mockImplementation(async (a, b) => relations.add(`${a}>${b}`));
    followRepository.remove.mockImplementation(async (a, b) => relations.delete(`${a}>${b}`));
    followRepository.exists.mockImplementation(async (a, b) => relations.has(`${a}>${b}`));
    followRepository.countFollowers.mockImplementation(async (id) => [...relations].filter((r) => r.endsWith(`>${id}`)).length);
    followRepository.countFollowing.mockImplementation(async (id) => [...relations].filter((r) => r.startsWith(`${id}>`)).length);
});

describe("follow endpoints", () => {
    it("require sign-in", async () => {
        expect((await request(app).get(`/user/${OTHER}/profile`)).status).toBe(401);
        expect((await request(app).post(`/user/${OTHER}/follow`)).status).toBe(401);
        expect((await request(app).delete(`/user/${OTHER}/follow`)).status).toBe(401);
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it("follows an account, shows Following and updates the followers count", async () => {
        const before = await request(app).get(`/user/${OTHER}/profile`).set("Authorization", auth);
        expect(before.body.user).toMatchObject({ following: false, followersCount: 0, isSelf: false });

        const res = await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ following: true, followersCount: 1 });
        expect(followRepository.add).toHaveBeenCalledWith(USER, OTHER);

        const after = await request(app).get(`/user/${OTHER}/profile`).set("Authorization", auth);
        expect(after.body.user).toMatchObject({ following: true, followersCount: 1 });
        expect(after.body.user).not.toHaveProperty("email");
    });

    it("never counts a duplicate follow twice", async () => {
        await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth);
        const again = await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth);

        expect(again.status).toBe(200);
        expect(again.body.followersCount).toBe(1);
        expect(relations.size).toBe(1);
    });

    it("unfollows and updates the count", async () => {
        await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth);
        const res = await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ following: false, followersCount: 0 });
    });

    it("unfollow twice is idempotent and never errors", async () => {
        await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth);
        await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth);
        const res = await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ following: false, followersCount: 0 });
    });

    it("unfollowing someone you never followed changes nothing", async () => {
        relations.add(`${OTHER}>${USER}`);
        const res = await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ following: false, followersCount: 0, followingCount: 1 });
        expect(relations.has(`${OTHER}>${USER}`)).toBe(true);
    });

    it("unfollow keeps the other relations and updates both counts", async () => {
        const THIRD = "64b000000000000000000003";
        accounts[THIRD] = { _id: THIRD, username: "third", isActive: "active", role: "user" };
        relations.add(`${USER}>${OTHER}`);
        relations.add(`${USER}>${THIRD}`);
        relations.add(`${THIRD}>${OTHER}`);

        const res = await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth);

        expect(res.body).toMatchObject({ following: false, followersCount: 1 });
        expect([...relations].sort()).toEqual([`${THIRD}>${OTHER}`, `${USER}>${THIRD}`].sort());
        const mine = await request(app).get("/user/me/profile").set("Authorization", auth);
        expect(mine.body.user.followingCount).toBe(1);
    });

    it("never removes another account's relation, whatever the client sends", async () => {
        relations.add(`${OTHER}>${USER}`);
        await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth).send({ followerId: OTHER, userId: OTHER });

        expect(followRepository.remove).toHaveBeenCalledWith(USER, OTHER);
        expect(relations.has(`${OTHER}>${USER}`)).toBe(true);
    });

    it("answers 404 when unfollowing a missing account or a malformed id", async () => {
        expect((await request(app).delete("/user/64b0000000000000000000ff/follow").set("Authorization", auth)).status).toBe(404);
        expect((await request(app).delete("/user/abc/follow").set("Authorization", auth)).status).toBe(404);
    });

    it("can still unfollow a suspended account", async () => {
        relations.add(`${USER}>${OTHER}`);
        accounts[OTHER].isActive = "suspended";

        const res = await request(app).delete(`/user/${OTHER}/follow`).set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(relations.size).toBe(0);
    });

    it("returns your own profile with your followers at /user/me/profile", async () => {
        relations.add(`${OTHER}>${USER}`);
        relations.add(`${USER}>${OTHER}`);

        const res = await request(app).get("/user/me/profile").set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.body.user).toMatchObject({ id: USER, isSelf: true, followersCount: 1, followingCount: 1 });
    });

    it("returns the activity numbers of your own profile, computed from the real data", async () => {
        trips = [
            { id: "t1", userId: USER, visibility: "public" },
            { id: "t2", userId: USER, visibility: "private" },
            { id: "t3", userId: USER, visibility: "public", status: "delete" },
            { id: "t4", userId: OTHER, visibility: "public" },
        ];
        favoriteIds[USER] = ["t1", "t3", "t4"]; // t3 was deleted since
        relations.add(`${OTHER}>${USER}`);

        const res = await request(app).get("/user/me/profile").set("Authorization", auth);

        expect(res.body.user.stats).toEqual({ trips: 2, posts: 1, favorites: 2, followers: 1, following: 0 });
    });

    it("changes the numbers as soon as the data changes", async () => {
        const read = async () => (await request(app).get("/user/me/profile").set("Authorization", auth)).body.user.stats;
        expect(await read()).toEqual({ trips: 0, posts: 0, favorites: 0, followers: 0, following: 0 });

        trips.push({ id: "t1", userId: USER, visibility: "private" });
        expect(await read()).toMatchObject({ trips: 1, posts: 0 });
        trips[0].visibility = "public";
        expect(await read()).toMatchObject({ trips: 1, posts: 1 });
        trips[0].status = "delete";
        expect(await read()).toMatchObject({ trips: 0, posts: 0 });
    });

    it("shows another account only its public posts and followers, never its private trips or favorites", async () => {
        trips = [
            { id: "t1", userId: OTHER, visibility: "public" },
            { id: "t2", userId: OTHER, visibility: "private" },
            { id: "t3", userId: OTHER, visibility: "private" },
        ];
        favoriteIds[OTHER] = ["t1", "t2"];
        relations.add(`${USER}>${OTHER}`);

        const res = await request(app).get(`/user/${OTHER}/profile`).set("Authorization", auth);

        expect(res.body.user.stats).toEqual({ posts: 1, followers: 1, following: 0 });
        expect(favoriteTripRepository.tripIdsByUser).not.toHaveBeenCalled();
        expect(JSON.stringify(res.body)).not.toContain("o@x.com");
    });

    it("refuses to follow yourself", async () => {
        const res = await request(app).post(`/user/${USER}/follow`).set("Authorization", auth);

        expect(res.status).toBe(400);
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it("answers 404 for an account that does not exist, is deleted or has a malformed id", async () => {
        accounts["64b000000000000000000003"] = { _id: "64b000000000000000000003", isActive: "delete" };
        for (const id of ["64b0000000000000000000ff", "64b000000000000000000003", "not-an-id"]) {
            expect((await request(app).post(`/user/${id}/follow`).set("Authorization", auth)).status).toBe(404);
            expect((await request(app).get(`/user/${id}/profile`).set("Authorization", auth)).status).toBe(404);
        }
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it("answers 403 for a suspended account", async () => {
        accounts[OTHER].isActive = "suspended";

        expect((await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth)).status).toBe(403);
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it("always follows as the caller, whatever the client sends", async () => {
        await request(app).post(`/user/${OTHER}/follow`).set("Authorization", auth).send({ followerId: OTHER, userId: OTHER });

        expect(followRepository.add).toHaveBeenCalledWith(USER, OTHER);
    });
});

describe("GET /user/search", () => {
    beforeEach(() => {
        userRepository.searchPeople.mockResolvedValue({ items: [{ _id: OTHER, fullname: "Other", image: "o.png", experience: 10, email: "o@x.com", username: "other" }], total: 1 });
        followRepository.followedAmong.mockResolvedValue(new Set([OTHER]));
        followRepository.followerCounts.mockResolvedValue(new Map([[OTHER, 2]]));
    });

    it("requires sign-in", async () => {
        expect((await request(app).get("/user/search?q=ot")).status).toBe(401);
        expect(userRepository.searchPeople).not.toHaveBeenCalled();
    });

    it("is not mistaken for a profile (:id)", async () => {
        const res = await request(app).get("/user/search?q=ot").set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(userRepository.findById).not.toHaveBeenCalledWith("search");
    });

    it("finds people by name with the follow state, and never leaks private fields", async () => {
        const res = await request(app).get("/user/search?q=ot&page=1&limit=5").set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            items: [{ id: OTHER, fullname: "Other", image: "o.png", experience: 10, followersCount: 2, following: true }],
            page: 1,
            limit: 5,
            total: 1,
        });
        expect(userRepository.searchPeople).toHaveBeenCalledWith({ keyword: "ot", excludeId: USER, skip: 0, limit: 5 });
    });

    it("answers 400 for a missing, too short or non-text keyword", async () => {
        for (const url of ["/user/search", "/user/search?q=a", "/user/search?q[]=a&q[]=b"]) {
            expect((await request(app).get(url).set("Authorization", auth)).status).toBe(400);
        }
        expect(userRepository.searchPeople).not.toHaveBeenCalled();
    });
});

describe("GET /user/:id/followers and /following", () => {
    beforeEach(() => {
        followRepository.listIds.mockResolvedValue([OTHER]);
        userRepository.findPeopleByIds.mockResolvedValue([{ _id: OTHER, fullname: "Other", image: "o.png", experience: 10, email: "o@x.com" }]);
        followRepository.followedAmong.mockResolvedValue(new Set());
        followRepository.followerCounts.mockResolvedValue(new Map([[OTHER, 1]]));
    });

    it.each(["followers", "following"])("%s requires sign-in", async (kind) => {
        expect((await request(app).get(`/user/${OTHER}/${kind}`)).status).toBe(401);
    });

    it("lists the followers of another account, never leaking private fields", async () => {
        const res = await request(app).get(`/user/${OTHER}/followers?limit=5`).set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            items: [{ id: OTHER, fullname: "Other", image: "o.png", experience: 10, followersCount: 1, following: false }],
            page: 1,
            limit: 5,
            total: 0,
        });
        expect(followRepository.listIds).toHaveBeenCalledWith(OTHER, "followers", { skip: 0, limit: 5 });
    });

    it("lists whom I follow with 'me'", async () => {
        const res = await request(app).get("/user/me/following").set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(followRepository.listIds).toHaveBeenCalledWith(USER, "following", { skip: 0, limit: 10 });
    });

    it("answers 404 for a missing account", async () => {
        const res = await request(app).get("/user/64b0000000000000000000ff/followers").set("Authorization", auth);
        expect(res.status).toBe(404);
    });
});

describe("GET /user/:id/posts", () => {
    beforeEach(() => {
        tripPlanRepository.listPublic.mockResolvedValue([]);
        tripPlanRepository.countPublic.mockResolvedValue(0);
    });

    it("requires sign-in", async () => {
        expect((await request(app).get(`/user/${OTHER}/posts`)).status).toBe(401);
        expect(tripPlanRepository.listPublic).not.toHaveBeenCalled();
    });

    it("lists only the public posts of that account, and is never cached", async () => {
        const res = await request(app).get(`/user/${OTHER}/posts?limit=5`).set("Authorization", auth);

        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body).toMatchObject({ page: 1, limit: 5, total: 0, items: [] });
        expect(tripPlanRepository.listPublic).toHaveBeenCalledWith(0, 5, "", OTHER, expect.anything());
    });

    it("answers 404 for a missing account and 403 for a suspended one", async () => {
        expect((await request(app).get("/user/64b0000000000000000000ff/posts").set("Authorization", auth)).status).toBe(404);
        accounts[OTHER].isActive = "suspended";
        expect((await request(app).get(`/user/${OTHER}/posts`).set("Authorization", auth)).status).toBe(403);
    });
});
