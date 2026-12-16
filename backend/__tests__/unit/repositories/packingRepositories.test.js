import { beforeEach, describe, expect, it, vi } from "vitest";
import PackingList from "../../../src/models/PackingList.js";
import PackingItem from "../../../src/models/PackingItem.js";
import listRepo from "../../../src/repositories/packingListRepository.js";
import itemRepo from "../../../src/repositories/packingItemRepository.js";

vi.mock("../../../src/models/PackingList.js", () => ({
    default: { findOne: vi.fn(), findOneAndUpdate: vi.fn(), findByIdAndUpdate: vi.fn(), findByIdAndDelete: vi.fn(), countDocuments: vi.fn() },
}));
vi.mock("../../../src/models/PackingItem.js", () => ({
    default: {
        find: vi.fn(), findOne: vi.fn(), create: vi.fn(), insertMany: vi.fn(), findByIdAndUpdate: vi.fn(), findByIdAndDelete: vi.fn(),
        deleteMany: vi.fn(), updateMany: vi.fn(), countDocuments: vi.fn(),
    },
}));

const lean = vi.fn();
beforeEach(() => {
    vi.resetAllMocks();
    lean.mockResolvedValue("doc");
});

describe("packingListRepository", () => {
    it("finds the list of one person for one trip, and nobody else's", async () => {
        PackingList.findOne.mockReturnValue({ lean });
        await listRepo.findByTripUser("t", "u");
        expect(PackingList.findOne).toHaveBeenCalledWith({ tripId: { $eq: "t" }, userId: { $eq: "u" } });
    });

    it("creates the list only when there is none, and says which happened", async () => {
        PackingList.findOneAndUpdate.mockResolvedValueOnce({ value: { toObject: () => ({ _id: "l" }) }, lastErrorObject: { updatedExisting: false } });
        await expect(listRepo.ensure("t", "u")).resolves.toEqual({ list: { _id: "l" }, created: true });

        PackingList.findOneAndUpdate.mockResolvedValueOnce({ value: { toObject: () => ({ _id: "l" }) }, lastErrorObject: { updatedExisting: true } });
        await expect(listRepo.ensure("t", "u")).resolves.toEqual({ list: { _id: "l" }, created: false });

        const [filter, update, options] = PackingList.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ tripId: { $eq: "t" }, userId: { $eq: "u" } });
        expect(update.$setOnInsert).toMatchObject({ tripId: "t", userId: "u", customCategories: [], aiNotes: [] });
        expect(options).toMatchObject({ new: true, upsert: true, includeResultMetadata: true });
    });

    it("adds, renames and removes a custom category inside the list", async () => {
        PackingList.findByIdAndUpdate.mockReturnValue({ lean });
        PackingList.findOneAndUpdate.mockReturnValue({ lean });

        await listRepo.addCategory("l", "Beach");
        expect(PackingList.findByIdAndUpdate.mock.calls[0][1].$push).toEqual({ customCategories: { name: "Beach" } });

        await listRepo.renameCategory("l", "c", "Pool");
        expect(PackingList.findOneAndUpdate.mock.calls[0][0]).toEqual({ _id: "l", "customCategories._id": "c" });
        expect(PackingList.findOneAndUpdate.mock.calls[0][1].$set["customCategories.$.name"]).toBe("Pool");

        await listRepo.removeCategory("l", "c");
        expect(PackingList.findOneAndUpdate.mock.calls[1][1].$pull).toEqual({ customCategories: { _id: "c" } });
    });

    it("stores what the AI said and when, and deletes a list", async () => {
        PackingList.findByIdAndUpdate.mockReturnValue({ lean });
        await listRepo.setAi("l", ["note"]);
        const { $set } = PackingList.findByIdAndUpdate.mock.calls[0][1];
        expect($set.aiNotes).toEqual(["note"]);
        expect($set.aiGeneratedAt).toBeInstanceOf(Date);

        await listRepo.remove("l");
        expect(PackingList.findByIdAndDelete).toHaveBeenCalledWith("l");
    });

    it("counts the lists and the ones the AI worked on", async () => {
        PackingList.countDocuments.mockResolvedValueOnce(5).mockResolvedValueOnce(2);
        await expect(listRepo.statsAll()).resolves.toEqual({ lists: 5, withAi: 2 });
        expect(PackingList.countDocuments.mock.calls[1][0]).toEqual({ aiGeneratedAt: { $exists: true, $ne: null } });
    });
});

describe("packingItemRepository", () => {
    it("reads items only inside their list, oldest first", () => {
        const sort = vi.fn(() => ({ lean }));
        PackingItem.find.mockReturnValue({ sort });
        PackingItem.findOne.mockReturnValue({ lean });

        itemRepo.findByList("l");
        itemRepo.findOne("i", "l");

        expect(PackingItem.find).toHaveBeenCalledWith({ listId: { $eq: "l" } });
        expect(sort).toHaveBeenCalledWith({ createdAt: 1, _id: 1 });
        expect(PackingItem.findOne).toHaveBeenCalledWith({ _id: "i", listId: { $eq: "l" } });
    });

    it("creates one or many items (nothing to insert is not an error)", async () => {
        itemRepo.create({ name: "a" });
        expect(PackingItem.create).toHaveBeenCalledWith({ name: "a" });

        await itemRepo.createMany([{ name: "a" }]);
        expect(PackingItem.insertMany).toHaveBeenCalledWith([{ name: "a" }]);
        await expect(itemRepo.createMany([])).resolves.toEqual([]);
        expect(PackingItem.insertMany).toHaveBeenCalledTimes(1);
    });

    it("updates an item and stamps the time", () => {
        PackingItem.findByIdAndUpdate.mockReturnValue({ lean });
        itemRepo.update("i", { name: "b" });
        const [id, update, options] = PackingItem.findByIdAndUpdate.mock.calls[0];
        expect(id).toBe("i");
        expect(update.$set).toMatchObject({ name: "b" });
        expect(update.$set.updatedAt).toBeInstanceOf(Date);
        expect(options).toEqual({ new: true });
    });

    it("marking sets the time, unmarking takes it away", () => {
        PackingItem.findByIdAndUpdate.mockReturnValue({ lean });

        itemRepo.setPacked("i", true);
        itemRepo.setPacked("i", false);

        const [, marked] = PackingItem.findByIdAndUpdate.mock.calls[0];
        expect(marked.$set).toMatchObject({ packed: true });
        expect(marked.$set.packedAt).toBeInstanceOf(Date);
        const [, unmarked] = PackingItem.findByIdAndUpdate.mock.calls[1];
        expect(unmarked.$set.packed).toBe(false);
        expect(unmarked.$unset).toEqual({ packedAt: 1 });
    });

    it("deletes one item, several items (none is a no-op) or a whole list", async () => {
        itemRepo.remove("i");
        expect(PackingItem.findByIdAndDelete).toHaveBeenCalledWith("i");

        await itemRepo.removeMany(["a", "b"]);
        expect(PackingItem.deleteMany).toHaveBeenCalledWith({ _id: { $in: ["a", "b"] } });
        await expect(itemRepo.removeMany([])).resolves.toEqual({ deletedCount: 0 });
        expect(PackingItem.deleteMany).toHaveBeenCalledTimes(1);

        itemRepo.removeByList("l");
        expect(PackingItem.deleteMany).toHaveBeenLastCalledWith({ listId: { $eq: "l" } });
    });

    it("moves the items of a category to another one inside the list", () => {
        itemRepo.moveCategory("l", "c", "other");
        const [filter, update] = PackingItem.updateMany.mock.calls[0];
        expect(filter).toEqual({ listId: { $eq: "l" }, category: "c" });
        expect(update.$set.category).toBe("other");
    });

    it("counts items and packed items", async () => {
        PackingItem.countDocuments.mockResolvedValueOnce(9).mockResolvedValueOnce(4);
        await expect(itemRepo.statsAll()).resolves.toEqual({ items: 9, packed: 4 });
        expect(PackingItem.countDocuments.mock.calls[1][0]).toEqual({ packed: true });
    });
});
