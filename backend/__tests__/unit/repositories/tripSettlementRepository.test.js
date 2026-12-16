import { beforeEach, describe, expect, it, vi } from "vitest";
import TripSettlement from "../../../src/models/TripSettlement.js";
import repo from "../../../src/repositories/tripSettlementRepository.js";

vi.mock("../../../src/models/TripSettlement.js", () => ({
    default: { find: vi.fn(), findOne: vi.fn(), create: vi.fn(), findOneAndUpdate: vi.fn(), aggregate: vi.fn() },
}));

beforeEach(() => vi.resetAllMocks());

describe("tripSettlementRepository", () => {
    it("every lookup is scoped to the trip", () => {
        const lean = vi.fn();
        const sort = vi.fn(() => ({ lean }));
        TripSettlement.find.mockReturnValue({ sort });
        TripSettlement.findOne.mockReturnValue({ lean });

        repo.findByTrip("t");
        repo.findOne("s", "t");

        expect(TripSettlement.find).toHaveBeenCalledWith({ tripId: { $eq: "t" } });
        expect(sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
        expect(TripSettlement.findOne).toHaveBeenCalledWith({ _id: "s", tripId: { $eq: "t" } });
    });

    it("creates a settlement", () => {
        repo.create({ amount: 5 });
        expect(TripSettlement.create).toHaveBeenCalledWith({ amount: 5 });
    });

    it("voids only a payment that is still paid, and stamps who and when", () => {
        const lean = vi.fn();
        TripSettlement.findOneAndUpdate.mockReturnValue({ lean });

        repo.markVoided("s", "u");

        const [filter, update, options] = TripSettlement.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ _id: "s", status: "paid" });
        expect(update.$set).toMatchObject({ status: "voided", voidedBy: "u" });
        expect(update.$set.voidedAt).toBeInstanceOf(Date);
        expect(options).toEqual({ new: true });
    });

    it("counts payments by status for the admin panel", async () => {
        TripSettlement.aggregate.mockResolvedValue([{ _id: "paid", n: 3, amount: 900 }, { _id: "voided", n: 1, amount: 50 }]);
        await expect(repo.statsAll()).resolves.toEqual({ paid: 3, voided: 1, paidAmount: 900 });

        TripSettlement.aggregate.mockResolvedValue([]);
        await expect(repo.statsAll()).resolves.toEqual({ paid: 0, voided: 0, paidAmount: 0 });
    });
});
