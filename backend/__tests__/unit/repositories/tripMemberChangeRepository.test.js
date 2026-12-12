import { beforeEach, describe, expect, it, vi } from "vitest";
import TripMember from "../../../src/models/TripMember.js";
import TripChange from "../../../src/models/TripChange.js";
import members from "../../../src/repositories/tripMemberRepository.js";
import changes from "../../../src/repositories/tripChangeRepository.js";

vi.mock("../../../src/models/TripMember.js", () => ({
    default: { find: vi.fn(), findOne: vi.fn(), countDocuments: vi.fn(), create: vi.fn(), findOneAndUpdate: vi.fn(), deleteOne: vi.fn(), deleteMany: vi.fn(), aggregate: vi.fn() },
}));
vi.mock("../../../src/models/TripChange.js", () => ({ default: { find: vi.fn(), countDocuments: vi.fn(), create: vi.fn() } }));

const chain = (result) => {
    const q = { sort: vi.fn(() => q), skip: vi.fn(() => q), limit: vi.fn(() => q), lean: vi.fn(() => result) };
    return q;
};

beforeEach(() => vi.resetAllMocks());

describe("tripMemberRepository", () => {
    it("scopes every lookup to the trip (and the person)", () => {
        TripMember.find.mockReturnValue(chain([]));
        TripMember.findOne.mockReturnValue(chain(null));
        members.findByTrip("t");
        members.findOne("t", "u");
        members.countByTrip("t");
        members.findByUser("u");

        expect(TripMember.find).toHaveBeenNthCalledWith(1, { tripId: "t" });
        expect(TripMember.findOne).toHaveBeenCalledWith({ tripId: "t", userId: "u" });
        expect(TripMember.countDocuments).toHaveBeenCalledWith({ tripId: "t" });
        expect(TripMember.find).toHaveBeenNthCalledWith(2, { userId: "u" });
    });

    it("changes the role of one membership only", () => {
        TripMember.findOneAndUpdate.mockReturnValue(chain({}));
        members.setRole("t", "u", "edit");
        const [filter, update, options] = TripMember.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ tripId: "t", userId: "u" });
        expect(update.$set.role).toBe("edit");
        expect(options).toEqual({ new: true });
    });

    it("tells whether a membership was removed", async () => {
        TripMember.deleteOne.mockResolvedValueOnce({ deletedCount: 1 }).mockResolvedValueOnce({ deletedCount: 0 });
        expect(await members.remove("t", "u")).toBe(true);
        expect(await members.remove("t", "u")).toBe(false);
        expect(TripMember.deleteOne).toHaveBeenCalledWith({ tripId: "t", userId: "u" });
    });

    it("counts members per trip with one aggregate (none: no query)", async () => {
        expect(await members.countByTrips([])).toEqual({});
        expect(TripMember.aggregate).not.toHaveBeenCalled();
        TripMember.aggregate.mockResolvedValue([{ _id: "t1", n: 3 }]);
        expect(await members.countByTrips(["t1"])).toEqual({ t1: 3 });
    });

    it("creates and drops every member of a trip", () => {
        members.create({ a: 1 });
        members.removeAllByTrip("t");
        expect(TripMember.create).toHaveBeenCalledWith({ a: 1 });
        expect(TripMember.deleteMany).toHaveBeenCalledWith({ tripId: "t" });
    });
});

describe("tripChangeRepository", () => {
    it("lists one trip's history newest first, paged", () => {
        const q = chain([]);
        TripChange.find.mockReturnValue(q);
        changes.listByTrip("t", 20, 10);
        changes.countByTrip("t");
        changes.create({ x: 1 });

        expect(TripChange.find).toHaveBeenCalledWith({ tripId: "t" });
        expect(q.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
        expect(q.skip).toHaveBeenCalledWith(20);
        expect(q.limit).toHaveBeenCalledWith(10);
        expect(TripChange.countDocuments).toHaveBeenCalledWith({ tripId: "t" });
        expect(TripChange.create).toHaveBeenCalledWith({ x: 1 });
    });
});
