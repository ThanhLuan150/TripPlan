import { beforeEach, describe, expect, it, vi } from "vitest";
import followService from "../../../src/services/followService.js";
import activityNotificationService from "../../../src/services/activityNotificationService.js";
import followRepository from "../../../src/repositories/followRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import favoriteTripRepository from "../../../src/repositories/favoriteTripRepository.js";

vi.mock("../../../src/services/activityNotificationService.js", () => ({ default: { notify: vi.fn(), postLiked: vi.fn(), postSaved: vi.fn(), followed: vi.fn(), commentLiked: vi.fn(), commentAdded: vi.fn(), commentEdited: vi.fn(), commentsRemoved: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), searchPeople: vi.fn(), findPeopleByIds: vi.fn() } }));
vi.mock("../../../src/repositories/followRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), countFollowers: vi.fn(), countFollowing: vi.fn(), followedAmong: vi.fn(), followerCounts: vi.fn(), listIds: vi.fn() },
}));

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({
    default: { countPostsByUser: vi.fn(), countActiveByUser: vi.fn(), countActiveIn: vi.fn() },
}));
vi.mock("../../../src/repositories/favoriteTripRepository.js", () => ({ default: { tripIdsByUser: vi.fn() } }));

const ME = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const actor = { _id: ME };
const account = (extra = {}) => ({ _id: OTHER, username: "other", fullname: "Other", isActive: "active", experience: 40, ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    userRepository.findById.mockResolvedValue(account());
    followRepository.exists.mockResolvedValue(false);
    followRepository.countFollowers.mockResolvedValue(0);
    followRepository.countFollowing.mockResolvedValue(0);
    tripPlanRepository.countPostsByUser.mockResolvedValue(0);
    tripPlanRepository.countActiveByUser.mockResolvedValue(0);
    tripPlanRepository.countActiveIn.mockResolvedValue(0);
    favoriteTripRepository.tripIdsByUser.mockResolvedValue([]);
});

describe("follow", () => {
    it("stores the relation of the caller and returns the new state and followers count", async () => {
        followRepository.exists.mockResolvedValue(true);
        followRepository.countFollowers.mockResolvedValue(5);

        const result = await followService.follow(actor, OTHER);

        expect(followRepository.add).toHaveBeenCalledWith(ME, OTHER);
        expect(result).toMatchObject({ following: true, followersCount: 5 });
    });

    it("refuses to follow yourself", async () => {
        userRepository.findById.mockResolvedValue(account({ _id: ME }));

        userRepository.findById.mockResolvedValueOnce(account({ _id: ME }));
        await expect(followService.follow(actor, ME)).rejects.toMatchObject({ status: 400 });
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it.each([["malformed id", "abc"], ["undefined id", undefined]])("answers 404 for a %s", async (_name, id) => {
        await expect(followService.follow(actor, id)).rejects.toMatchObject({ status: 404 });
        expect(userRepository.findById).not.toHaveBeenCalled();
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it.each(["delete", "notActive"])("answers 404 for an account that is %s", async (isActive) => {
        userRepository.findById.mockResolvedValue(account({ isActive }));

        await expect(followService.follow(actor, OTHER)).rejects.toMatchObject({ status: 404 });
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it("answers 404 when the account does not exist", async () => {
        userRepository.findById.mockResolvedValue(null);

        await expect(followService.follow(actor, OTHER)).rejects.toMatchObject({ status: 404 });
    });

    it("answers 403 for a suspended account", async () => {
        userRepository.findById.mockResolvedValue(account({ isActive: "suspended" }));

        await expect(followService.follow(actor, OTHER)).rejects.toMatchObject({ status: 403 });
        expect(followRepository.add).not.toHaveBeenCalled();
    });
});

describe("unfollow", () => {
    it("removes the relation and returns the new state", async () => {
        const result = await followService.unfollow(actor, OTHER);

        expect(followRepository.remove).toHaveBeenCalledWith(ME, OTHER);
        expect(result).toMatchObject({ following: false, followersCount: 0 });
    });

    it("is idempotent when the relation does not exist", async () => {
        followRepository.remove.mockResolvedValue({ deletedCount: 0 });

        const result = await followService.unfollow(actor, OTHER);

        expect(result).toMatchObject({ message: "Unfollowed", following: false });
    });

    it("only ever removes the relation of the caller", async () => {
        await followService.unfollow(actor, OTHER);

        expect(followRepository.remove).toHaveBeenCalledTimes(1);
        expect(followRepository.remove).toHaveBeenCalledWith(ME, OTHER);
    });

    it("returns the updated followers and following counts", async () => {
        followRepository.countFollowers.mockResolvedValue(2);
        followRepository.countFollowing.mockResolvedValue(7);

        expect(await followService.unfollow(actor, OTHER)).toMatchObject({ followersCount: 2, followingCount: 7 });
    });

    it.each(["suspended", "delete", "notActive"])("still unfollows an account that is %s", async (isActive) => {
        userRepository.findById.mockResolvedValue(account({ isActive }));

        const result = await followService.unfollow(actor, OTHER);

        expect(followRepository.remove).toHaveBeenCalledWith(ME, OTHER);
        expect(result.following).toBe(false);
    });

    it("answers 404 for a missing account but cleans a dangling relation", async () => {
        userRepository.findById.mockResolvedValue(null);

        await expect(followService.unfollow(actor, OTHER)).rejects.toMatchObject({ status: 404 });
        expect(followRepository.remove).toHaveBeenCalledWith(ME, OTHER);
    });

    it.each([["malformed id", "abc"], ["undefined id", undefined]])("answers 404 for a %s", async (_name, id) => {
        await expect(followService.unfollow(actor, id)).rejects.toMatchObject({ status: 404 });
        expect(followRepository.remove).not.toHaveBeenCalled();
    });
});

describe("getProfile", () => {
    it("returns only public fields with the counts and whether the caller follows", async () => {
        userRepository.findById.mockResolvedValue(account({ email: "secret@x.com", phone: "123", address: "somewhere", password: "hash" }));
        followRepository.exists.mockResolvedValue(true);
        followRepository.countFollowers.mockResolvedValue(7);
        followRepository.countFollowing.mockResolvedValue(2);

        const { user } = await followService.getProfile(actor, OTHER);

        expect(user).toMatchObject({ id: OTHER, fullname: "Other", experience: 40, isSelf: false, following: true, followersCount: 7, followingCount: 2 });
        expect(user).not.toHaveProperty("email");
        expect(user).not.toHaveProperty("phone");
        expect(user).not.toHaveProperty("password");
        expect(followRepository.exists).toHaveBeenCalledWith(ME, OTHER);
    });

    it("marks the caller's own profile", async () => {
        userRepository.findById.mockResolvedValue(account({ _id: ME }));

        expect((await followService.getProfile(actor, ME)).user.isSelf).toBe(true);
    });

    it("resolves \"me\" to the caller", async () => {
        userRepository.findById.mockResolvedValue(account({ _id: ME }));
        followRepository.countFollowers.mockResolvedValue(3);

        const { user } = await followService.getProfile(actor, "me");

        expect(userRepository.findById).toHaveBeenCalledWith(ME);
        expect(user).toMatchObject({ id: ME, isSelf: true, followersCount: 3 });
    });

    it("does not accept \"me\" to follow", async () => {
        await expect(followService.follow(actor, "me")).rejects.toMatchObject({ status: 404 });
        expect(followRepository.add).not.toHaveBeenCalled();
    });

    it("falls back to the username and zero experience", async () => {
        userRepository.findById.mockResolvedValue(account({ fullname: undefined, experience: undefined }));

        expect((await followService.getProfile(actor, OTHER)).user).toMatchObject({ fullname: "other", experience: 0 });
    });

    it("answers 404 / 403 for missing or suspended accounts", async () => {
        userRepository.findById.mockResolvedValue(null);
        await expect(followService.getProfile(actor, OTHER)).rejects.toMatchObject({ status: 404 });
        userRepository.findById.mockResolvedValue(account({ isActive: "suspended" }));
        await expect(followService.getProfile(actor, OTHER)).rejects.toMatchObject({ status: 403 });
    });
});

describe("getProfile stats", () => {
    it("gives another viewer only the public numbers and never reads private data", async () => {
        followRepository.countFollowers.mockResolvedValue(7);
        followRepository.countFollowing.mockResolvedValue(2);
        tripPlanRepository.countPostsByUser.mockResolvedValue(4);

        const { user } = await followService.getProfile(actor, OTHER);

        expect(user.stats).toEqual({ posts: 4, followers: 7, following: 2 });
        expect(user.stats).not.toHaveProperty("trips");
        expect(user.stats).not.toHaveProperty("favorites");
        expect(tripPlanRepository.countPostsByUser).toHaveBeenCalledWith(OTHER);
        expect(tripPlanRepository.countActiveByUser).not.toHaveBeenCalled();
        expect(favoriteTripRepository.tripIdsByUser).not.toHaveBeenCalled();
    });

    it("gives the owner trips (private included), posts, favorites, followers and following", async () => {
        userRepository.findById.mockResolvedValue(account({ _id: ME }));
        tripPlanRepository.countActiveByUser.mockResolvedValue(9);
        tripPlanRepository.countPostsByUser.mockResolvedValue(3);
        favoriteTripRepository.tripIdsByUser.mockResolvedValue(["t1", "t2", "t3"]);
        tripPlanRepository.countActiveIn.mockResolvedValue(2); // one favorite points to a deleted trip
        followRepository.countFollowers.mockResolvedValue(5);
        followRepository.countFollowing.mockResolvedValue(6);

        const { user } = await followService.getProfile(actor, "me");

        expect(user.stats).toEqual({ trips: 9, posts: 3, favorites: 2, followers: 5, following: 6 });
        expect(tripPlanRepository.countActiveIn).toHaveBeenCalledWith(["t1", "t2", "t3"]);
    });

    it("returns zeros for a brand new account without failing", async () => {
        userRepository.findById.mockResolvedValue(account({ _id: ME }));

        const { user } = await followService.getProfile(actor, "me");

        expect(user.stats).toEqual({ trips: 0, posts: 0, favorites: 0, followers: 0, following: 0 });
    });
});

describe("searchUsers", () => {
    const person = (id, extra = {}) => ({ _id: id, fullname: `Name ${id}`, image: "i.png", experience: 5, ...extra });

    it.each([
        [{}, "q must be at least 2 characters"],
        [{ q: "a" }, "q must be at least 2 characters"],
        [{ q: "   " }, "q must be at least 2 characters"],
        [{ q: ["x", "y"] }, "q must be text"],
        [{ q: "x".repeat(101) }, "q must be at most 100 characters"],
    ])("rejects the keyword %j", async (query, message) => {
        await expect(followService.searchUsers(actor, query)).rejects.toMatchObject({ status: 400, message });
        expect(userRepository.searchPeople).not.toHaveBeenCalled();
    });

    it("searches as the caller (never in the result) and returns only public card fields", async () => {
        userRepository.searchPeople.mockResolvedValue({ items: [person("a1"), person("b2", { experience: undefined })], total: 2 });
        followRepository.followedAmong.mockResolvedValue(new Set(["a1"]));
        followRepository.followerCounts.mockResolvedValue(new Map([["a1", 3]]));

        const result = await followService.searchUsers(actor, { q: "  Name  " });

        expect(userRepository.searchPeople).toHaveBeenCalledWith({ keyword: "Name", excludeId: ME, skip: 0, limit: 10 });
        expect(followRepository.followedAmong).toHaveBeenCalledWith(ME, ["a1", "b2"]);
        expect(result).toEqual({
            items: [
                { id: "a1", fullname: "Name a1", image: "i.png", experience: 5, followersCount: 3, following: true },
                { id: "b2", fullname: "Name b2", image: "i.png", experience: 0, followersCount: 0, following: false },
            ],
            page: 1,
            limit: 10,
            total: 2,
        });
    });

    it("pages the result and caps the page size", async () => {
        userRepository.searchPeople.mockResolvedValue({ items: [], total: 0 });

        await followService.searchUsers(actor, { q: "ab", page: "3", limit: "500" });
        expect(userRepository.searchPeople).toHaveBeenLastCalledWith({ keyword: "ab", excludeId: ME, skip: 60, limit: 30 });

        await followService.searchUsers(actor, { q: "ab", page: "-4", limit: "abc" });
        expect(userRepository.searchPeople).toHaveBeenLastCalledWith({ keyword: "ab", excludeId: ME, skip: 0, limit: 10 });
        expect(followRepository.followedAmong).not.toHaveBeenCalled();
    });
});

describe("listFollows", () => {
    const card = (id, extra = {}) => ({ _id: id, fullname: `Name ${id}`, image: "i.png", experience: 7, ...extra });

    it("lists the followers of an account as people cards with the caller's follow state", async () => {
        followRepository.listIds.mockResolvedValue(["a1", "b2"]);
        followRepository.countFollowers.mockResolvedValue(12);
        userRepository.findPeopleByIds.mockResolvedValue([card("a1"), card("b2")]);
        followRepository.followedAmong.mockResolvedValue(new Set(["b2"]));
        followRepository.followerCounts.mockResolvedValue(new Map([["a1", 2]]));

        const result = await followService.listFollows(actor, OTHER, "followers", { page: "2", limit: "5" });

        expect(followRepository.listIds).toHaveBeenCalledWith(OTHER, "followers", { skip: 5, limit: 5 });
        expect(followRepository.countFollowers).toHaveBeenCalledWith(OTHER);
        expect(result).toEqual({
            items: [
                { id: "a1", fullname: "Name a1", image: "i.png", experience: 7, followersCount: 2, following: false },
                { id: "b2", fullname: "Name b2", image: "i.png", experience: 7, followersCount: 0, following: true },
            ],
            page: 2,
            limit: 5,
            total: 12,
        });
    });

    it("lists whom an account follows, and 'me' is the caller", async () => {
        followRepository.listIds.mockResolvedValue([]);
        followRepository.countFollowing.mockResolvedValue(0);
        userRepository.findById.mockResolvedValue(account({ _id: ME }));

        const result = await followService.listFollows(actor, "me", "following");

        expect(userRepository.findById).toHaveBeenCalledWith(ME);
        expect(followRepository.listIds).toHaveBeenCalledWith(ME, "following", { skip: 0, limit: 10 });
        expect(userRepository.findPeopleByIds).not.toHaveBeenCalled();
        expect(result).toEqual({ items: [], page: 1, limit: 10, total: 0 });
    });

    it("refuses a missing, malformed or suspended account", async () => {
        userRepository.findById.mockResolvedValue(null);
        await expect(followService.listFollows(actor, OTHER, "followers")).rejects.toMatchObject({ status: 404 });
        await expect(followService.listFollows(actor, "nope", "following")).rejects.toMatchObject({ status: 404 });
        userRepository.findById.mockResolvedValue(account({ isActive: "suspended" }));
        await expect(followService.listFollows(actor, OTHER, "followers")).rejects.toMatchObject({ status: 403 });
        expect(followRepository.listIds).not.toHaveBeenCalled();
    });
});

describe("activity notification (COMMUNITY-010)", () => {
    it("tells the followed account, and nothing when the follow is refused", async () => {
        await followService.follow(actor, OTHER);
        expect(activityNotificationService.followed).toHaveBeenCalledWith(actor, expect.objectContaining({ _id: OTHER }));

        activityNotificationService.followed.mockClear();
        userRepository.findById.mockResolvedValueOnce(account({ _id: ME }));
        await expect(followService.follow(actor, ME)).rejects.toMatchObject({ status: 400 });
        await expect(followService.follow(actor, "abc")).rejects.toMatchObject({ status: 404 });
        expect(activityNotificationService.followed).not.toHaveBeenCalled();
    });
});
