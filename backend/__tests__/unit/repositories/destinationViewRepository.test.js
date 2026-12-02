import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/DestinationView.js", () => ({
    default: { updateOne: vi.fn(), find: vi.fn(), deleteOne: vi.fn(), deleteMany: vi.fn() },
}));

const { default: DestinationView } = await import("../../../src/models/DestinationView.js");
const { default: repo } = await import("../../../src/repositories/destinationViewRepository.js");

// find().sort().limit()/skip().select().lean() chain
const chain = (rows) => {
    const q = { sort: vi.fn(() => q), limit: vi.fn(() => q), skip: vi.fn(() => q), select: vi.fn(() => q), lean: vi.fn(async () => rows) };
    return q;
};

beforeEach(() => vi.resetAllMocks());

describe("destinationViewRepository", () => {
    it("touches with an upsert keyed by (user, destination) that only moves viewedAt", async () => {
        const at = new Date("2026-01-01");
        await repo.touch("u", "Hà Nội", at);

        const [filter, update, options] = DestinationView.updateOne.mock.calls[0];
        expect(filter).toEqual({ userId: { $eq: "u" }, destination: { $eq: "Hà Nội" } });
        expect(update).toEqual({ $set: { viewedAt: at } });
        expect(options).toEqual({ upsert: true });
    });

    it("treats a duplicate key error (two requests at once) as fine and rethrows the rest", async () => {
        DestinationView.updateOne.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: 11000 }));
        await expect(repo.touch("u", "Hà Nội")).resolves.toBeUndefined();

        DestinationView.updateOne.mockRejectedValueOnce(new Error("down"));
        await expect(repo.touch("u", "Hà Nội")).rejects.toThrow("down");
    });

    it("lists only the user's rows, newest visit first, limited", async () => {
        const q = chain([{ destination: "A" }]);
        DestinationView.find.mockReturnValue(q);

        expect(await repo.listByUser("u", 20)).toEqual([{ destination: "A" }]);
        expect(DestinationView.find).toHaveBeenCalledWith({ userId: { $eq: "u" } });
        expect(q.sort).toHaveBeenCalledWith({ viewedAt: -1, _id: -1 });
        expect(q.limit).toHaveBeenCalledWith(20);
    });

    it("trims the rows beyond the newest N of the user", async () => {
        const q = chain([{ _id: "x" }, { _id: "y" }]);
        DestinationView.find.mockReturnValue(q);

        await repo.trim("u", 20);

        expect(q.skip).toHaveBeenCalledWith(20);
        expect(DestinationView.deleteMany).toHaveBeenCalledWith({ _id: { $in: ["x", "y"] } });
    });

    it("deletes nothing when there is nothing beyond the limit", async () => {
        DestinationView.find.mockReturnValue(chain([]));

        await repo.trim("u", 20);

        expect(DestinationView.deleteMany).not.toHaveBeenCalled();
    });

    it("removes and clears only the caller's rows", async () => {
        await repo.removeOwned("r", "u");
        await repo.clearByUser("u");

        expect(DestinationView.deleteOne).toHaveBeenCalledWith({ _id: { $eq: "r" }, userId: { $eq: "u" } });
        expect(DestinationView.deleteMany).toHaveBeenCalledWith({ userId: { $eq: "u" } });
    });
});
