import { beforeEach, describe, expect, it, vi } from "vitest";
import service from "../../../src/services/searchHistoryService.js";
import repo from "../../../src/repositories/searchHistoryRepository.js";

vi.mock("../../../src/repositories/searchHistoryRepository.js", () => ({
    default: { touch: vi.fn(), listByUser: vi.fn(), trim: vi.fn(), removeOwned: vi.fn(), clearByUser: vi.fn() },
}));

const ME = "64b000000000000000000001";
const ROW = "64b0000000000000000000a1";
const actor = { _id: ME };

beforeEach(() => vi.resetAllMocks());

describe("record", () => {
    it("stores the trimmed keyword of the caller under an accent / case free key and trims to the limit", async () => {
        const result = await service.record(actor, { keyword: "  Đà   Lạt  " });

        expect(repo.touch).toHaveBeenCalledWith(ME, "da lat", "Đà Lạt");
        expect(repo.trim).toHaveBeenCalledWith(ME, 20);
        expect(result.message).toBeDefined();
    });

    it("takes the user from the token, never from the body", async () => {
        await service.record(actor, { keyword: "huế", userId: "someone-else" });

        expect(repo.touch.mock.calls[0][0]).toBe(ME);
    });

    it.each([
        ["empty", { keyword: "" }],
        ["only spaces", { keyword: "    " }],
        ["only control characters", { keyword: "\u0000\n\t" }],
        ["only symbols", { keyword: "!!! ???" }],
        ["missing", {}],
        ["not text", { keyword: 5 }],
        ["an object", { keyword: { $ne: "" } }],
        ["too long", { keyword: "a".repeat(101) }],
    ])("answers 400 for a %s keyword and writes nothing", async (_n, body) => {
        await expect(service.record(actor, body)).rejects.toMatchObject({ status: 400 });
        expect(repo.touch).not.toHaveBeenCalled();
        expect(repo.trim).not.toHaveBeenCalled();
    });

    it("answers 400 when there is no body at all", async () => {
        await expect(service.record(actor)).rejects.toMatchObject({ status: 400 });
    });

    it("accepts exactly 100 characters and a keyword with digits only", async () => {
        await service.record(actor, { keyword: "a".repeat(100) });
        await service.record(actor, { keyword: "2026" });

        expect(repo.touch).toHaveBeenCalledTimes(2);
    });
});

describe("list", () => {
    it("returns the caller's rows as given (newest first), without the user id or key", async () => {
        const at = new Date();
        repo.listByUser.mockResolvedValue([
            { _id: ROW, userId: ME, key: "da lat", keyword: "Đà Lạt", searchedAt: at },
            { _id: "64b0000000000000000000a2", userId: ME, key: "hue", keyword: "Huế", searchedAt: new Date(0) },
        ]);

        const result = await service.list(actor);

        expect(repo.listByUser).toHaveBeenCalledWith(ME, 20);
        expect(result.items).toEqual([
            { id: ROW, keyword: "Đà Lạt", searchedAt: at },
            { id: "64b0000000000000000000a2", keyword: "Huế", searchedAt: new Date(0) },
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

    it("clears the history of the caller only", async () => {
        const result = await service.clear(actor);

        expect(repo.clearByUser).toHaveBeenCalledWith(ME);
        expect(result.message).toBeDefined();
    });
});
