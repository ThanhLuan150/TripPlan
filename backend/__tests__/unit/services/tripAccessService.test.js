import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import tripAccessService from "../../../src/services/tripAccessService.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import tripMemberRepository from "../../../src/repositories/tripMemberRepository.js";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findOwnedById: vi.fn(), findById: vi.fn() } }));
vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn() } }));

const TRIP = "64b0000000000000000000aa";
const trip = { _id: TRIP, userId: "64b000000000000000000001", status: "active" };

beforeEach(() => vi.resetAllMocks());

describe("tripAccessService.resolve", () => {
    it("gives the owner their trip with the owner role, without looking at members", async () => {
        tripPlanRepository.findOwnedById.mockResolvedValue(trip);
        await expect(tripAccessService.resolve(TRIP, "u1")).resolves.toEqual({ trip, role: "owner" });
        expect(tripMemberRepository.findOne).not.toHaveBeenCalled();
    });

    it.each(["view", "edit"])("gives a %s member the trip with their role", async (role) => {
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        tripMemberRepository.findOne.mockResolvedValue({ role });
        tripPlanRepository.findById.mockResolvedValue(trip);
        await expect(tripAccessService.resolve(TRIP, "u2")).resolves.toEqual({ trip, role });
    });

    it("gives nobody else anything: a stranger, a deleted trip, a missing trip, a bad id", async () => {
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        tripMemberRepository.findOne.mockResolvedValue(null);
        await expect(tripAccessService.resolve(TRIP, "u3")).resolves.toBeNull();

        tripMemberRepository.findOne.mockResolvedValue({ role: "edit" });
        tripPlanRepository.findById.mockResolvedValue({ ...trip, status: "delete" });
        await expect(tripAccessService.resolve(TRIP, "u2")).resolves.toBeNull();

        tripPlanRepository.findById.mockResolvedValue(null);
        await expect(tripAccessService.resolve(TRIP, "u2")).resolves.toBeNull();

        tripPlanRepository.findOwnedById.mockClear();
        await expect(tripAccessService.resolve("not-an-id", "u2")).resolves.toBeNull();
        await expect(tripAccessService.resolve(undefined, "u2")).resolves.toBeNull();
        expect(tripPlanRepository.findOwnedById).not.toHaveBeenCalled();
    });

    it("never builds a query from anything but the text of an id: an object, an array, a number or a 12-character text is no trip", async () => {
        for (const value of [{ $ne: null }, { $gt: "" }, [TRIP], 42, true, null, "abcdefghijkl", ` ${TRIP}`, `${TRIP}0`]) {
            await expect(tripAccessService.resolve(value, "u1")).resolves.toBeNull();
        }
        expect(tripPlanRepository.findOwnedById).not.toHaveBeenCalled();
        expect(tripMemberRepository.findOne).not.toHaveBeenCalled();
        expect(tripPlanRepository.findById).not.toHaveBeenCalled();
    });

    it("asks the repositories with the id as text, also when it is given as an ObjectId", async () => {
        tripPlanRepository.findOwnedById.mockResolvedValue(trip);

        await tripAccessService.resolve(new mongoose.Types.ObjectId(TRIP), "u1");
        await tripAccessService.resolve(TRIP.toUpperCase(), "u1");

        expect(tripPlanRepository.findOwnedById).toHaveBeenNthCalledWith(1, TRIP, "u1");
        expect(tripPlanRepository.findOwnedById).toHaveBeenNthCalledWith(2, TRIP.toUpperCase(), "u1");
        expect(typeof tripPlanRepository.findOwnedById.mock.calls[0][0]).toBe("string");
    });
});
