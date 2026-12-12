import { beforeEach, describe, expect, it, vi } from "vitest";
import postLikeService from "../../../src/services/postLikeService.js";
import activityNotificationService from "../../../src/services/activityNotificationService.js";
import postLikeRepository from "../../../src/repositories/postLikeRepository.js";
import postReactionRepository from "../../../src/repositories/postReactionRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";

vi.mock("../../../src/services/activityNotificationService.js", () => ({ default: { notify: vi.fn(), postLiked: vi.fn(), postSaved: vi.fn(), followed: vi.fn(), commentLiked: vi.fn(), commentAdded: vi.fn(), commentEdited: vi.fn(), commentsRemoved: vi.fn() } }));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findPublicById: vi.fn() } }));
vi.mock("../../../src/repositories/postReactionRepository.js", () => ({ default: { statsByTrips: vi.fn(), typesByUser: vi.fn(), listByTrip: vi.fn(), countByTripAndType: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findCardsByIds: vi.fn() } }));
vi.mock("../../../src/repositories/postLikeRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), countByTrip: vi.fn(), countByTrips: vi.fn(), likedTripIds: vi.fn() },
}));

const ME = "64b000000000000000000001";
const POST = "64b0000000000000000000a1";
const actor = { _id: ME };

beforeEach(() => {
    vi.resetAllMocks();
    tripPlanRepository.findPublicById.mockResolvedValue({ _id: POST, visibility: "public" });
    postLikeRepository.exists.mockResolvedValue(false);
    postLikeRepository.countByTrip.mockResolvedValue(0);
    postReactionRepository.statsByTrips.mockResolvedValue({});
    postReactionRepository.typesByUser.mockResolvedValue({});
});

describe("like", () => {
    it("stores the like of the caller and returns the new state and count", async () => {
        postLikeRepository.exists.mockResolvedValue(true);
        postLikeRepository.countByTrip.mockResolvedValue(5);

        const result = await postLikeService.like(actor, POST);

        expect(postLikeRepository.add).toHaveBeenCalledWith(ME, POST, "like");
        expect(result).toMatchObject({ liked: true, likesCount: 5 });
    });

    it.each([["malformed id", "abc"], ["undefined id", undefined]])("answers 404 for a %s", async (_n, id) => {
        await expect(postLikeService.like(actor, id)).rejects.toMatchObject({ status: 404 });
        expect(tripPlanRepository.findPublicById).not.toHaveBeenCalled();
        expect(postLikeRepository.add).not.toHaveBeenCalled();
    });

    it("answers 404 for a post that is private, deleted or unknown and writes nothing", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue(null);

        await expect(postLikeService.like(actor, POST)).rejects.toMatchObject({ status: 404 });
        expect(postLikeRepository.add).not.toHaveBeenCalled();
    });
});

describe("unlike", () => {
    it("removes only the caller's like and returns the new state and count", async () => {
        postLikeRepository.countByTrip.mockResolvedValue(2);

        const result = await postLikeService.unlike(actor, POST);

        expect(postLikeRepository.remove).toHaveBeenCalledWith(ME, POST);
        expect(result).toMatchObject({ liked: false, likesCount: 2 });
    });

    it("is idempotent: unliking a post you did not like still answers with the real state", async () => {
        const result = await postLikeService.unlike(actor, POST);

        expect(result).toMatchObject({ liked: false, likesCount: 0 });
    });

    it("answers 404 for a malformed id without touching the database", async () => {
        await expect(postLikeService.unlike(actor, "abc")).rejects.toMatchObject({ status: 404 });
        expect(postLikeRepository.remove).not.toHaveBeenCalled();
    });

    it("still removes the like when the post is gone, then answers 404", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue(null);

        await expect(postLikeService.unlike(actor, POST)).rejects.toMatchObject({ status: 404 });
        expect(postLikeRepository.remove).toHaveBeenCalledWith(ME, POST);
    });
});

describe("getState", () => {
    it("is never liked for a visitor who is not signed in", async () => {
        postLikeRepository.countByTrip.mockResolvedValue(7);

        await expect(postLikeService.getState(null, POST)).resolves.toMatchObject({ liked: false, likesCount: 7, reaction: null });
        expect(postLikeRepository.exists).not.toHaveBeenCalled();
    });

    it("tells a signed-in viewer whether they liked the post", async () => {
        postLikeRepository.exists.mockResolvedValue(true);
        postLikeRepository.countByTrip.mockResolvedValue(1);

        await expect(postLikeService.getState(actor, POST)).resolves.toMatchObject({ liked: true, likesCount: 1 });
    });
});

describe("decorate", () => {
    const items = [{ _id: "a", nameTrip: "A" }, { _id: "b" }, { _id: "c" }];

    it("adds counts and the viewer's likes to every card with two queries", async () => {
        postLikeRepository.countByTrips.mockResolvedValue({ a: 3, c: 1 });
        postLikeRepository.likedTripIds.mockResolvedValue(["c"]);

        const result = await postLikeService.decorate(actor, items);

        expect(result).toMatchObject([
            { _id: "a", nameTrip: "A", likesCount: 3, liked: false, reaction: null, reactions: {} },
            { _id: "b", likesCount: 0, liked: false },
            { _id: "c", likesCount: 1, liked: true },
        ]);
        expect(postLikeRepository.likedTripIds).toHaveBeenCalledWith(ME, ["a", "b", "c"]);
    });

    it("never asks which posts a visitor liked when nobody is signed in", async () => {
        postLikeRepository.countByTrips.mockResolvedValue({ a: 2 });

        const result = await postLikeService.decorate(null, items);

        expect(result.every((item) => item.liked === false)).toBe(true);
        expect(result[0].likesCount).toBe(2);
        expect(postLikeRepository.likedTripIds).not.toHaveBeenCalled();
    });
});

describe("reactions", () => {
    it("stores the reaction asked for and answers what the caller reacted with and how many of each", async () => {
        postLikeRepository.exists.mockResolvedValue(true);
        postLikeRepository.countByTrip.mockResolvedValue(3);
        postReactionRepository.statsByTrips.mockResolvedValue({ [POST]: { love: 2, haha: 1 } });
        postReactionRepository.typesByUser.mockResolvedValue({ [POST]: "love" });

        const result = await postLikeService.like(actor, POST, { type: "love" });

        expect(postLikeRepository.add).toHaveBeenCalledWith(ME, POST, "love");
        expect(result).toMatchObject({ liked: true, likesCount: 3, reaction: "love", reactions: { love: 2, haha: 1 } });
    });

    it.each([["care"], ["haha"], ["wow"], ["sad"], ["angry"]])("accepts %s", async (type) => {
        await postLikeService.like(actor, POST, { type });
        expect(postLikeRepository.add).toHaveBeenCalledWith(ME, POST, type);
    });

    it.each([["fire"], [5], [{}]])("rejects the unknown reaction %j with 400 and stores nothing", async (type) => {
        await expect(postLikeService.like(actor, POST, { type })).rejects.toMatchObject({ status: 400 });
        expect(postLikeRepository.add).not.toHaveBeenCalled();
    });

    it("a visitor and a decorated page carry reaction and reactions", async () => {
        postLikeRepository.countByTrips.mockResolvedValue({ [POST]: 2 });
        postLikeRepository.likedTripIds.mockResolvedValue([POST]);
        postReactionRepository.statsByTrips.mockResolvedValue({ [POST]: { wow: 2 } });
        postReactionRepository.typesByUser.mockResolvedValue({ [POST]: "wow" });

        const [item] = await postLikeService.decorate(actor, [{ _id: POST }]);
        expect(item).toMatchObject({ liked: true, likesCount: 2, reaction: "wow", reactions: { wow: 2 } });

        const state = await postLikeService.getState(null, POST);
        expect(state.reaction).toBeNull();
        expect(postReactionRepository.typesByUser).toHaveBeenCalledTimes(1); // only the signed-in call asked
    });
});

describe("listReactions", () => {
    beforeEach(() => {
        postReactionRepository.listByTrip.mockResolvedValue([{ userId: ME, type: "love" }, { userId: "64b000000000000000000009", type: "haha" }]);
        postReactionRepository.countByTripAndType.mockResolvedValue(2);
        postReactionRepository.statsByTrips.mockResolvedValue({ [POST]: { love: 1, haha: 1 } });
        userRepository.findCardsByIds.mockResolvedValue([{ _id: ME, fullname: "Lan Anh", image: "i.png" }]);
    });

    it("lists who reacted with their public card and type, with the count of each type for the tabs", async () => {
        const result = await postLikeService.listReactions(POST, { page: "2", limit: "500" });

        expect(postReactionRepository.listByTrip).toHaveBeenCalledWith(POST, undefined, 50, 50);
        expect(result).toMatchObject({ page: 2, limit: 50, total: 2, type: null, reactions: { love: 1, haha: 1 } });
        expect(result.items).toEqual([
            { type: "love", author: { id: ME, fullname: "Lan Anh", image: "i.png" } },
            { type: "haha", author: null },
        ]);
        expect(JSON.stringify(result)).not.toContain("userId");
    });

    it("can be narrowed to one type, and rejects an unknown one with 400", async () => {
        await postLikeService.listReactions(POST, { type: "haha" });
        expect(postReactionRepository.listByTrip).toHaveBeenCalledWith(POST, "haha", 0, 20);

        await expect(postLikeService.listReactions(POST, { type: "fire" })).rejects.toMatchObject({ status: 400 });
    });

    it("404 for a post that is private, deleted or malformed", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue(null);
        await expect(postLikeService.listReactions(POST)).rejects.toMatchObject({ status: 404 });
        await expect(postLikeService.listReactions("abc")).rejects.toMatchObject({ status: 404 });
    });
});

describe("activity notification (COMMUNITY-010)", () => {
    it("tells the owner about a new reaction, with its type", async () => {
        await postLikeService.like(actor, POST, { type: "love" });
        expect(activityNotificationService.postLiked).toHaveBeenCalledWith(actor, expect.objectContaining({ _id: POST }), "love");
    });

    it("does not notify when the like is refused or removed", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue(null);
        await expect(postLikeService.like(actor, POST)).rejects.toMatchObject({ status: 404 });
        await postLikeService.unlike(actor, POST).catch(() => {});
        expect(activityNotificationService.postLiked).not.toHaveBeenCalled();
    });
});
