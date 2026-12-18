import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/PostComment.js", () => ({
    default: { create: vi.fn(), findById: vi.fn(), find: vi.fn(), countDocuments: vi.fn(), aggregate: vi.fn(), findByIdAndUpdate: vi.fn(), updateOne: vi.fn(), deleteMany: vi.fn() },
}));

const { default: PostComment } = await import("../../../src/models/PostComment.js");
const { default: repo } = await import("../../../src/repositories/postCommentRepository.js");

const listChain = () => {
    const lean = vi.fn().mockResolvedValue([]);
    const limit = vi.fn(() => ({ lean }));
    const skip = vi.fn(() => ({ limit }));
    const sort = vi.fn(() => ({ skip }));
    PostComment.find.mockReturnValue({ sort });
    return { sort, skip, limit };
};

beforeEach(() => vi.resetAllMocks());

describe("postCommentRepository", () => {
    it("creates a comment, or a reply when a parent is given", async () => {
        PostComment.create.mockResolvedValue({ toObject: () => ({ _id: "c" }) });

        await repo.create("t", "u", "hi");
        await repo.create("t", "u", "hi", "p");

        expect(PostComment.create).toHaveBeenNthCalledWith(1, { tripId: "t", userId: "u", content: "hi", parentId: null, mentions: [] });
        expect(PostComment.create).toHaveBeenNthCalledWith(2, { tripId: "t", userId: "u", content: "hi", parentId: "p", mentions: [] });
    });

    it("lists the comments of the post itself in the chosen order (oldest by default and for an unknown order)", async () => {
        const { sort, skip, limit } = listChain();

        await repo.listByTrip("t", 5, 10);
        await repo.listByTrip("t", 0, 10, "newest");
        await repo.listByTrip("t", 0, 10, "relevant");
        await repo.listByTrip("t", 0, 10, "nope");

        expect(PostComment.find).toHaveBeenCalledWith({ tripId: "t", parentId: null });
        expect(sort.mock.calls.map((call) => call[0])).toEqual([
            { createdAt: 1, _id: 1 },
            { createdAt: -1, _id: -1 },
            { likesCount: -1, createdAt: -1, _id: -1 },
            { createdAt: 1, _id: 1 },
        ]);
        expect(skip).toHaveBeenCalledWith(5);
        expect(limit).toHaveBeenCalledWith(10);
    });

    it("lists the replies of a comment, oldest first", async () => {
        const { sort } = listChain();

        await repo.listReplies("p", 0, 5);

        expect(PostComment.find).toHaveBeenCalledWith({ parentId: "p" });
        expect(sort).toHaveBeenCalledWith({ createdAt: 1, _id: 1 });
    });

    it("counts comments of the post, replies of a comment and everything of a post", () => {
        repo.countTopByTrip("t");
        repo.countReplies("p");
        repo.countByTrip("t");

        expect(PostComment.countDocuments.mock.calls).toEqual([[{ tripId: "t", parentId: null }], [{ parentId: "p" }], [{ tripId: "t", hidden: { $ne: true } }]]);
    });

    it("counts replies and comments per id in one query, and nothing without ids", async () => {
        PostComment.aggregate.mockResolvedValueOnce([{ _id: "p1", count: 2 }]).mockResolvedValueOnce([{ _id: "t1", count: 4 }]);

        expect(await repo.repliesCounts(["p1"])).toEqual({ p1: 2 });
        expect(await repo.countByTrips(["t1"])).toEqual({ t1: 4 });
        expect(await repo.repliesCounts([])).toEqual({});
        expect(await repo.countByTrips([])).toEqual({});
        expect(PostComment.aggregate).toHaveBeenCalledTimes(2);
    });

    it("edits the text and stamps the time", () => {
        const lean = vi.fn();
        PostComment.findByIdAndUpdate.mockReturnValue({ lean });

        repo.updateContent("c", "new");

        const [id, update, options] = PostComment.findByIdAndUpdate.mock.calls[0];
        expect(id).toBe("c");
        expect(update.$set).toMatchObject({ content: "new", editedAt: expect.any(Date) });
        expect(options).toEqual({ new: true });
        expect(lean).toHaveBeenCalled();
    });

    it("a like counts once and an unlike only removes the caller's own like", () => {
        repo.addLike("c", "u");
        repo.removeLike("c", "u");

        expect(PostComment.updateOne).toHaveBeenNthCalledWith(1, { _id: "c", likedBy: { $ne: "u" } }, { $addToSet: { likedBy: "u" }, $inc: { likesCount: 1 } });
        expect(PostComment.updateOne).toHaveBeenNthCalledWith(2, { _id: "c", likedBy: "u" }, { $pull: { likedBy: "u", reactions: { userId: "u" } }, $inc: { likesCount: -1 } });
    });

    it("a reaction changes the type of who already reacted, else adds it, else only gives an old like its entry", async () => {
        PostComment.updateOne.mockResolvedValueOnce({ matchedCount: 1 });
        await repo.setReaction("c", "u", "love");
        expect(PostComment.updateOne).toHaveBeenLastCalledWith({ _id: "c", "reactions.userId": "u" }, { $set: { "reactions.$.type": "love" } });

        PostComment.updateOne.mockResolvedValueOnce({ matchedCount: 0 }).mockResolvedValueOnce({ matchedCount: 1 });
        await repo.setReaction("c", "u", "haha");
        expect(PostComment.updateOne).toHaveBeenLastCalledWith(
            { _id: "c", likedBy: { $ne: "u" } },
            { $addToSet: { likedBy: "u" }, $push: { reactions: { userId: "u", type: "haha" } }, $inc: { likesCount: 1 } },
        );

        PostComment.updateOne.mockResolvedValueOnce({ matchedCount: 0 }).mockResolvedValueOnce({ matchedCount: 0 }).mockResolvedValueOnce({});
        await repo.setReaction("c", "u", "wow");
        expect(PostComment.updateOne).toHaveBeenLastCalledWith({ _id: "c", likedBy: "u", "reactions.userId": { $ne: "u" } }, { $push: { reactions: { userId: "u", type: "wow" } } });
    });

    it("deleting a comment deletes its replies", () => {
        repo.deleteById("c");
        expect(PostComment.deleteMany).toHaveBeenCalledWith({ $or: [{ _id: "c" }, { parentId: "c" }] });
    });

    it("finds a comment by id", () => {
        const lean = vi.fn();
        PostComment.findById.mockReturnValue({ lean });
        repo.findById("c");
        expect(PostComment.findById).toHaveBeenCalledWith("c");
    });
});
