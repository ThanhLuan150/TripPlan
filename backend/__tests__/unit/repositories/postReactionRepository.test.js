import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/PostLike.js", () => ({ default: { aggregate: vi.fn(), find: vi.fn(), countDocuments: vi.fn() } }));

const { default: PostLike } = await import("../../../src/models/PostLike.js");
const { default: repo } = await import("../../../src/repositories/postReactionRepository.js");

beforeEach(() => vi.resetAllMocks());

describe("postReactionRepository", () => {
    it("counts every type per trip in one query, rows without a type as likes", async () => {
        PostLike.aggregate.mockResolvedValue([
            { _id: { tripId: "a", type: "like" }, count: 2 },
            { _id: { tripId: "a", type: "haha" }, count: 1 },
            { _id: { tripId: "b", type: "angry" }, count: 4 },
        ]);

        expect(await repo.statsByTrips(["a", "b"])).toEqual({ a: { like: 2, haha: 1 }, b: { angry: 4 } });
        expect(PostLike.aggregate.mock.calls[0][0][1].$group._id.type).toEqual({ $ifNull: ["$type", "like"] });
    });

    it("asks nothing for no trips", async () => {
        expect(await repo.statsByTrips([])).toEqual({});
        expect(await repo.typesByUser("u", [])).toEqual({});
        expect(PostLike.aggregate).not.toHaveBeenCalled();
        expect(PostLike.find).not.toHaveBeenCalled();
    });

    it("tells what the user reacted with on each trip", async () => {
        PostLike.find.mockReturnValue({ select: () => ({ lean: async () => [{ tripId: "a", type: "love" }, { tripId: "b" }] }) });

        expect(await repo.typesByUser("u", ["a", "b"])).toEqual({ a: "love", b: "like" });
    });
});

describe("who reacted", () => {
    it("lists newest first, rows without a type as likes, and a type filter that keeps old likes in 'like'", async () => {
        PostLike.find.mockReturnValue({ sort: () => ({ skip: () => ({ limit: () => ({ select: () => ({ lean: async () => [{ userId: "u", type: "love" }, { userId: "v" }] }) }) }) }) });
        PostLike.countDocuments = vi.fn().mockResolvedValue(5);

        expect(await repo.listByTrip("t", undefined, 0, 20)).toEqual([{ userId: "u", type: "love" }, { userId: "v", type: "like" }]);
        expect(PostLike.find).toHaveBeenLastCalledWith({ tripId: "t" });
        await repo.listByTrip("t", "like", 0, 20);
        expect(PostLike.find).toHaveBeenLastCalledWith({ tripId: "t", type: { $in: ["like", null] } });
        await repo.listByTrip("t", "wow", 0, 20);
        expect(PostLike.find).toHaveBeenLastCalledWith({ tripId: "t", type: "wow" });
        expect(await repo.countByTripAndType("t", "wow")).toBe(5);
        expect(PostLike.countDocuments).toHaveBeenCalledWith({ tripId: "t", type: "wow" });
    });
});
