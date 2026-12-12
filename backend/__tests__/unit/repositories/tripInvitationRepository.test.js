import { beforeEach, describe, expect, it, vi } from "vitest";
import TripInvitation from "../../../src/models/TripInvitation.js";
import repo from "../../../src/repositories/tripInvitationRepository.js";

vi.mock("../../../src/models/TripInvitation.js", () => ({
    default: { create: vi.fn(), find: vi.fn(), findOne: vi.fn(), findById: vi.fn(), countDocuments: vi.fn(), findOneAndUpdate: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn(), aggregate: vi.fn() },
}));

const ID = "64b0000000000000000000e1";
const chain = (result) => {
    const q = { sort: vi.fn(() => q), limit: vi.fn(() => q), lean: vi.fn(() => result) };
    return q;
};

beforeEach(() => vi.resetAllMocks());

describe("tripInvitationRepository", () => {
    it("looks the open invitation up by trip and person", () => {
        TripInvitation.findOne.mockReturnValue(chain(null));
        repo.findPending("t", "u");
        expect(TripInvitation.findOne).toHaveBeenCalledWith({ tripId: "t", inviteeId: "u", status: "pending" });
    });

    it("lists a trip's invitations newest first, and a person's pending ones", () => {
        TripInvitation.find.mockReturnValue(chain([]));
        repo.listByTrip("t");
        repo.listPendingByInvitee("u");
        expect(TripInvitation.find).toHaveBeenNthCalledWith(1, { tripId: "t" });
        expect(TripInvitation.find).toHaveBeenNthCalledWith(2, { inviteeId: "u", status: "pending" });
    });

    it("counts only invitations that are pending AND not past their date", () => {
        const now = new Date("2026-12-10");
        repo.countPendingByInvitee("u", now);
        repo.countOpenByTrip("t", now);
        expect(TripInvitation.countDocuments).toHaveBeenNthCalledWith(1, { inviteeId: "u", status: "pending", expiresAt: { $gt: now } });
        expect(TripInvitation.countDocuments).toHaveBeenNthCalledWith(2, { tripId: "t", status: "pending", expiresAt: { $gt: now } });
    });

    it("switches the status only while the invitation is still pending (atomic)", () => {
        TripInvitation.findOneAndUpdate.mockReturnValue(chain({}));
        repo.transition(ID, "accepted");
        const [filter, update, options] = TripInvitation.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ _id: ID, status: "pending" });
        expect(update.$set).toMatchObject({ status: "accepted", respondedAt: expect.any(Date) });
        expect(options).toEqual({ new: true });
    });

    it("finds by id only for a valid id, creates and removes by trip", async () => {
        TripInvitation.findById.mockReturnValue(chain({ _id: ID }));
        expect(repo.findById("not-an-id")).toBeNull();
        expect(TripInvitation.findById).not.toHaveBeenCalled();
        repo.findById(ID);
        expect(TripInvitation.findById).toHaveBeenCalledWith(ID);
        repo.create({ a: 1 });
        repo.removeAllByTrip("t");
        expect(TripInvitation.create).toHaveBeenCalledWith({ a: 1 });
        expect(TripInvitation.deleteMany).toHaveBeenCalledWith({ tripId: "t" });
    });

    it("expires every pending invitation past its date and says how many", async () => {
        const now = new Date("2026-12-10");
        TripInvitation.updateMany.mockResolvedValue({ modifiedCount: 3 });
        await expect(repo.expireDue(now)).resolves.toBe(3);
        const [filter, update] = TripInvitation.updateMany.mock.calls[0];
        expect(filter).toEqual({ status: "pending", expiresAt: { $lte: now } });
        expect(update.$set).toMatchObject({ status: "expired", respondedAt: now });
    });

    it("counts per status, a pending one past its date counting as expired", async () => {
        TripInvitation.aggregate.mockResolvedValue([{ _id: "pending", n: 2 }, { _id: "expired", n: 5 }]);
        await expect(repo.countByStatus(new Date())).resolves.toEqual({ pending: 2, expired: 5 });
        expect(JSON.stringify(TripInvitation.aggregate.mock.calls[0][0][0])).toContain("expiresAt");
    });
});
