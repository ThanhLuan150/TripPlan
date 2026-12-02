import { beforeEach, describe, expect, it, vi } from "vitest";
import service from "../../../src/services/destinationViewService.js";
import repo from "../../../src/repositories/destinationViewRepository.js";

vi.mock("../../../src/repositories/destinationViewRepository.js", () => ({
    default: { touch: vi.fn(), listByUser: vi.fn(), trim: vi.fn(), removeOwned: vi.fn(), clearByUser: vi.fn() },
}));

const ME = "64b000000000000000000001";
const ROW = "64b0000000000000000000a1";
const actor = { _id: ME };

beforeEach(() => vi.resetAllMocks());

describe("record", () => {
    it("stores a visit of the caller and trims to the limit", async () => {
        const result = await service.record(actor, { destination: " Đà Nẵng " });

        expect(repo.touch).toHaveBeenCalledWith(ME, "Đà Nẵng");
        expect(repo.trim).toHaveBeenCalledWith(ME, 20);
        expect(result.message).toBeDefined();
    });

    it.each([["unknown", { destination: "Atlantis" }], ["wrong case", { destination: "hà nội" }], ["not a string", { destination: 5 }], ["missing", {}]])(
        "answers 404 for a %s destination and writes nothing",
        async (_n, body) => {
            await expect(service.record(actor, body)).rejects.toMatchObject({ status: 404 });
            expect(repo.touch).not.toHaveBeenCalled();
        },
    );

    it("answers 404 when there is no body at all", async () => {
        await expect(service.record(actor)).rejects.toMatchObject({ status: 404 });
    });
});

describe("list", () => {
    it("returns the caller's rows as given (newest first), without the user id", async () => {
        const at = new Date();
        repo.listByUser.mockResolvedValue([
            { _id: ROW, userId: ME, destination: "Hà Nội", viewedAt: at },
            { _id: "64b0000000000000000000a2", userId: ME, destination: "Huế", viewedAt: new Date(0) },
        ]);

        const result = await service.list(actor);

        expect(repo.listByUser).toHaveBeenCalledWith(ME, 20);
        expect(result.items).toEqual([
            { id: ROW, destination: "Hà Nội", viewedAt: at },
            { id: "64b0000000000000000000a2", destination: "Huế", viewedAt: new Date(0) },
        ]);
        expect(result.limit).toBe(20);
    });

    it("is empty without history", async () => {
        repo.listByUser.mockResolvedValue([]);

        expect((await service.list(actor)).items).toEqual([]);
    });
});

describe("remove / clear", () => {
    it("removes an entry of the caller", async () => {
        repo.removeOwned.mockResolvedValue({ deletedCount: 1 });

        await service.remove(actor, ROW);

        expect(repo.removeOwned).toHaveBeenCalledWith(ROW, ME);
    });

    it("answers 404 for a malformed id without touching the database", async () => {
        await expect(service.remove(actor, "abc")).rejects.toMatchObject({ status: 404 });
        expect(repo.removeOwned).not.toHaveBeenCalled();
    });

    it("answers 404 for a missing entry or somebody else's", async () => {
        repo.removeOwned.mockResolvedValue({ deletedCount: 0 });

        await expect(service.remove(actor, ROW)).rejects.toMatchObject({ status: 404 });
    });

    it("clears only the caller's history", async () => {
        await service.clear(actor);

        expect(repo.clearByUser).toHaveBeenCalledWith(ME);
    });
});
