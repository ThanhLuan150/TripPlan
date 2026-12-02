import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/SearchHistory.js", () => ({
    default: { updateOne: vi.fn(), find: vi.fn(), deleteOne: vi.fn(), deleteMany: vi.fn() },
}));

const { default: SearchHistory } = await import("../../../src/models/SearchHistory.js");
const { default: repo } = await import("../../../src/repositories/searchHistoryRepository.js");

// find().sort().limit()/skip().select().lean() chain
const chain = (rows) => {
    const q = { sort: vi.fn(() => q), limit: vi.fn(() => q), skip: vi.fn(() => q), select: vi.fn(() => q), lean: vi.fn(async () => rows) };
    return q;
};

beforeEach(() => vi.resetAllMocks());

describe("searchHistoryRepository", () => {
    it("touches with an upsert keyed by (user, key) that refreshes the keyword and searchedAt", async () => {
        const at = new Date("2026-01-01");
        await repo.touch("u", "ha noi", "Hà Nội", at);

        const [filter, update, options] = SearchHistory.updateOne.mock.calls[0];
        expect(filter).toEqual({ userId: { $eq: "u" }, key: { $eq: "ha noi" } });
        expect(update).toEqual({ $set: { keyword: "Hà Nội", searchedAt: at } });
        expect(options).toEqual({ upsert: true });
    });

    it("treats a duplicate key error (two requests at once) as fine and rethrows the rest", async () => {
        SearchHistory.updateOne.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: 11000 }));
        await expect(repo.touch("u", "ha noi", "Hà Nội")).resolves.toBeUndefined();

        SearchHistory.updateOne.mockRejectedValueOnce(new Error("down"));
        await expect(repo.touch("u", "ha noi", "Hà Nội")).rejects.toThrow("down");
    });

    it("lists only the user's rows, newest visit first, limited", async () => {
        const q = chain([{ keyword: "A" }]);
        SearchHistory.find.mockReturnValue(q);

        expect(await repo.listByUser("u", 20)).toEqual([{ keyword: "A" }]);
        expect(SearchHistory.find).toHaveBeenCalledWith({ userId: { $eq: "u" } });
        expect(q.sort).toHaveBeenCalledWith({ searchedAt: -1, _id: -1 });
        expect(q.limit).toHaveBeenCalledWith(20);
    });

    it("trims the rows beyond the newest N of the user", async () => {
        const q = chain([{ _id: "x" }, { _id: "y" }]);
        SearchHistory.find.mockReturnValue(q);

        await repo.trim("u", 20);

        expect(q.skip).toHaveBeenCalledWith(20);
        expect(SearchHistory.deleteMany).toHaveBeenCalledWith({ _id: { $in: ["x", "y"] } });
    });

    it("deletes nothing when there is nothing beyond the limit", async () => {
        SearchHistory.find.mockReturnValue(chain([]));

        await repo.trim("u", 20);

        expect(SearchHistory.deleteMany).not.toHaveBeenCalled();
    });

    it("removes and clears only the caller's rows", async () => {
        await repo.removeOwned("r", "u");
        await repo.clearByUser("u");

        expect(SearchHistory.deleteOne).toHaveBeenCalledWith({ _id: { $eq: "r" }, userId: { $eq: "u" } });
        expect(SearchHistory.deleteMany).toHaveBeenCalledWith({ userId: { $eq: "u" } });
    });
});
