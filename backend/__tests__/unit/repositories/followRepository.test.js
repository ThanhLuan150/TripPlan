import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/Follow.js", () => ({
    default: { updateOne: vi.fn(), deleteOne: vi.fn(), exists: vi.fn(), countDocuments: vi.fn(), find: vi.fn(), aggregate: vi.fn() },
}));

const { default: Follow } = await import("../../../src/models/Follow.js");
const { default: followRepository } = await import("../../../src/repositories/followRepository.js");

beforeEach(() => vi.resetAllMocks());

describe("followRepository", () => {
    it("adds with an upsert keyed by (follower, following) so there is never a duplicate", () => {
        followRepository.add("a", "b");

        const [filter, update, options] = Follow.updateOne.mock.calls[0];
        expect(filter).toEqual({ followerId: "a", followingId: "b" });
        expect(update.$setOnInsert).toMatchObject({ followerId: "a", followingId: "b" });
        expect(options).toEqual({ upsert: true });
    });

    it("lists the ids a user follows", async () => {
        const limit = vi.fn(() => ({ select: () => ({ lean: async () => [{ followingId: "b" }, { followingId: "c" }] }) }));
        Follow.find.mockReturnValue({ limit });

        await expect(followRepository.followingIds("a")).resolves.toEqual(["b", "c"]);
        expect(Follow.find).toHaveBeenCalledWith({ followerId: "a" });
        expect(limit).toHaveBeenCalledWith(5000);
    });

    it("removes only that relation", () => {
        followRepository.remove("a", "b");
        expect(Follow.deleteOne).toHaveBeenCalledWith({ followerId: "a", followingId: "b" });
    });

    it("tells whether a relation exists", async () => {
        Follow.exists.mockResolvedValueOnce({ _id: "x" }).mockResolvedValueOnce(null);

        await expect(followRepository.exists("a", "b")).resolves.toBe(true);
        await expect(followRepository.exists("a", "c")).resolves.toBe(false);
        expect(Follow.exists).toHaveBeenCalledWith({ followerId: "a", followingId: "b" });
    });

    it("counts followers and following", async () => {
        Follow.countDocuments.mockResolvedValue(3);

        await expect(followRepository.countFollowers("u")).resolves.toBe(3);
        expect(Follow.countDocuments).toHaveBeenCalledWith({ followingId: "u" });
        await followRepository.countFollowing("u");
        expect(Follow.countDocuments).toHaveBeenLastCalledWith({ followerId: "u" });
    });

    it("tells which of these accounts the follower follows", async () => {
        Follow.find.mockReturnValue({ select: () => ({ lean: async () => [{ followingId: "b" }, { followingId: "c" }] }) });

        const set = await followRepository.followedAmong("a", ["b", "c", "d"]);

        expect(Follow.find).toHaveBeenCalledWith({ followerId: "a", followingId: { $in: ["b", "c", "d"] } });
        expect([...set]).toEqual(["b", "c"]);
    });

    it("counts the followers of many accounts in one query", async () => {
        Follow.aggregate.mockResolvedValue([{ _id: "b", count: 4 }]);

        const counts = await followRepository.followerCounts(["b", "c"]);

        expect(Follow.aggregate.mock.calls[0][0][0]).toEqual({ $match: { followingId: { $in: ["b", "c"] } } });
        expect(counts.get("b")).toBe(4);
        expect(counts.get("c")).toBeUndefined();
    });

    it.each([
        ["followers", { followingId: "u" }, "followerId"],
        ["following", { followerId: "u" }, "followingId"],
    ])("lists a page of %s, newest first, as the ids of the other accounts", async (direction, filter, pick) => {
        const lean = vi.fn(async () => [{ [pick]: "x" }, { [pick]: "y" }]);
        const select = vi.fn(() => ({ lean }));
        const limit = vi.fn(() => ({ select }));
        const skip = vi.fn(() => ({ limit }));
        const sort = vi.fn(() => ({ skip }));
        Follow.find.mockReturnValue({ sort });

        await expect(followRepository.listIds("u", direction, { skip: 20, limit: 10 })).resolves.toEqual(["x", "y"]);

        expect(Follow.find).toHaveBeenCalledWith(filter);
        expect(sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
        expect(skip).toHaveBeenCalledWith(20);
        expect(limit).toHaveBeenCalledWith(10);
        expect(select).toHaveBeenCalledWith(pick);
    });
});
