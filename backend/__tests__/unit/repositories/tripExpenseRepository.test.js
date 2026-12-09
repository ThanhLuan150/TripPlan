import { beforeEach, describe, expect, it, vi } from "vitest";
import TripExpense from "../../../src/models/TripExpense.js";
import repo from "../../../src/repositories/tripExpenseRepository.js";

vi.mock("../../../src/models/TripExpense.js", () => ({
    default: { find: vi.fn(), countDocuments: vi.fn(), findOne: vi.fn(), create: vi.fn(), findByIdAndUpdate: vi.fn(), findByIdAndDelete: vi.fn(), distinct: vi.fn() },
}));

beforeEach(() => vi.resetAllMocks());

describe("tripExpenseRepository", () => {
    it("every lookup is scoped to the trip and the user", () => {
        const sort = vi.fn();
        TripExpense.find.mockReturnValue({ sort });

        repo.findByTrip("t", "u");
        repo.countByTrip("t", "u");
        repo.findOwned("e", "t", "u");

        expect(TripExpense.find).toHaveBeenCalledWith({ tripId: { $eq: "t" }, userId: { $eq: "u" } });
        expect(sort).toHaveBeenCalledWith({ date: -1, createdAt: -1, _id: -1 });
        expect(TripExpense.countDocuments).toHaveBeenCalledWith({ tripId: { $eq: "t" }, userId: { $eq: "u" } });
        expect(TripExpense.findOne).toHaveBeenCalledWith({ _id: "e", tripId: { $eq: "t" }, userId: { $eq: "u" } });
    });

    it("filters by day range and category (values as literals, never operators)", () => {
        TripExpense.find.mockReturnValue({ sort: vi.fn() });
        const from = new Date("2026-03-01");
        const to = new Date("2026-03-03");

        repo.findByTrip("t", "u", { from, to, category: "food" });

        expect(TripExpense.find).toHaveBeenCalledWith({
            tripId: { $eq: "t" }, userId: { $eq: "u" }, date: { $gte: from, $lte: to }, category: { $eq: "food" },
        });
    });

    it("creates, updates (and stamps the update date) and removes", () => {
        repo.create({ name: "x" });
        repo.update("e", { name: "y" });
        repo.remove("e");

        expect(TripExpense.create).toHaveBeenCalledWith({ name: "x" });
        const [id, update, options] = TripExpense.findByIdAndUpdate.mock.calls[0];
        expect(id).toBe("e");
        expect(update.$set.name).toBe("y");
        expect(update.$set.updatedAt).toBeInstanceOf(Date);
        expect(options).toEqual({ new: true });
        expect(TripExpense.findByIdAndDelete).toHaveBeenCalledWith("e");
    });

    it("counts expenses and the people tracking them for the admin panel", async () => {
        TripExpense.countDocuments.mockResolvedValue(9);
        TripExpense.distinct.mockResolvedValue(["a", "b"]);

        await expect(repo.statsAll()).resolves.toEqual({ count: 9, users: 2 });
    });
});
