import { beforeEach, describe, expect, it, vi } from "vitest";
import tripChangeService from "../../../src/services/tripChangeService.js";
import tripChangeRepository from "../../../src/repositories/tripChangeRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";

vi.mock("../../../src/repositories/tripChangeRepository.js", () => ({ default: { create: vi.fn(), listByTrip: vi.fn(), countByTrip: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findCardsByIds: vi.fn() } }));

const ACTOR = "64b000000000000000000002";
beforeEach(() => vi.resetAllMocks());

describe("record", () => {
    it("stores who did what", async () => {
        expect(await tripChangeService.record({ tripId: "t", actor: { _id: ACTOR }, actorRole: "edit", action: "addPlace", summary: "Hồ Xuân Hương" })).toBe(true);
        expect(tripChangeRepository.create).toHaveBeenCalledWith({ tripId: "t", actorId: ACTOR, actorRole: "edit", action: "addPlace", summary: "Hồ Xuân Hương" });
    });

    it("cuts a long summary and defaults the actor role to owner", async () => {
        await tripChangeService.record({ tripId: "t", actor: { _id: ACTOR }, action: "addPlace", summary: "x".repeat(500) });
        const data = tripChangeRepository.create.mock.calls[0][0];
        expect(data.summary).toHaveLength(300);
        expect(data.actorRole).toBe("owner");
    });

    it("never throws: a failing write is only logged", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        tripChangeRepository.create.mockRejectedValue(new Error("db"));
        expect(await tripChangeService.record({ tripId: "t", actor: { _id: ACTOR }, action: "addPlace" })).toBe(false);
        expect(error).toHaveBeenCalled();
    });
});

describe("list", () => {
    it("pages the history and shows the current name of the actor", async () => {
        tripChangeRepository.listByTrip.mockResolvedValue([
            { _id: "c1", action: "addPlace", summary: "x", actorRole: "edit", actorId: ACTOR, createdAt: "d" },
            { _id: "c2", action: "applyRoute", actorId: undefined },
        ]);
        tripChangeRepository.countByTrip.mockResolvedValue(2);
        userRepository.findCardsByIds.mockResolvedValue([{ _id: ACTOR, username: "lan", fullname: "Lan", image: "i.jpg" }]);

        const result = await tripChangeService.list({ _id: "t" }, { page: "2", limit: "500" });

        expect(tripChangeRepository.listByTrip).toHaveBeenCalledWith("t", 50, 50); // limit is capped at 50
        expect(result).toMatchObject({ page: 2, limit: 50, total: 2 });
        expect(result.items[0]).toMatchObject({ id: "c1", action: "addPlace", actorRole: "edit", actor: { id: ACTOR, fullname: "Lan", image: "i.jpg" } });
        expect(result.items[1]).toMatchObject({ actor: null, actorRole: "owner", summary: "" });
    });

    it("falls back to defaults for a bad page / limit and skips the user lookup when empty", async () => {
        tripChangeRepository.listByTrip.mockResolvedValue([]);
        tripChangeRepository.countByTrip.mockResolvedValue(0);
        const result = await tripChangeService.list({ _id: "t" }, { page: "x", limit: "-3" });
        expect(result).toMatchObject({ page: 1, limit: 1, items: [] });
        expect(userRepository.findCardsByIds).not.toHaveBeenCalled();
    });
});
