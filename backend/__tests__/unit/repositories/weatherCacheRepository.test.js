import { beforeEach, describe, expect, it, vi } from "vitest";
import WeatherCache from "../../../src/models/WeatherCache.js";
import repo from "../../../src/repositories/weatherCacheRepository.js";

vi.mock("../../../src/models/WeatherCache.js", async (importOriginal) => {
    const original = await importOriginal();
    Object.assign(original.default, { findOne: vi.fn(), findOneAndUpdate: vi.fn(), aggregate: vi.fn(), deleteMany: vi.fn() });
    return original;
});

const lean = (value) => ({ lean: () => Promise.resolve(value) });

beforeEach(() => vi.clearAllMocks());

describe("weatherCacheRepository", () => {
    it("never returns an entry whose time has passed, even before MongoDB removed it", async () => {
        const now = new Date("2026-12-16T10:00:00Z");
        WeatherCache.findOne.mockReturnValue(lean({ key: "k" }));

        await expect(repo.findFresh("k", now)).resolves.toEqual({ key: "k" });

        expect(WeatherCache.findOne).toHaveBeenCalledWith({ key: { $eq: "k" }, expiresAt: { $gt: now } });
    });

    it("saves (replaces) an entry by key with its kind, data and expiry", async () => {
        const expiresAt = new Date("2026-12-16T11:00:00Z");
        const fetchedAt = new Date("2026-12-16T10:00:00Z");
        WeatherCache.findOneAndUpdate.mockReturnValue(lean({}));

        await repo.save("k", "forecast", { days: [] }, expiresAt, fetchedAt);

        expect(WeatherCache.findOneAndUpdate).toHaveBeenCalledWith(
            { key: { $eq: "k" } },
            { $set: { kind: "forecast", data: { days: [] }, expiresAt, fetchedAt } },
            { upsert: true, new: true },
        );
    });

    it("counts the live entries per kind and empties the cache (admin)", async () => {
        WeatherCache.aggregate.mockResolvedValue([{ _id: "forecast", count: 2 }]);
        WeatherCache.deleteMany.mockResolvedValue({ deletedCount: 3 });

        await expect(repo.countByKind()).resolves.toEqual([{ _id: "forecast", count: 2 }]);
        await expect(repo.removeAll()).resolves.toEqual({ deletedCount: 3 });

        expect(WeatherCache.aggregate.mock.calls[0][0][0].$match.expiresAt.$gt).toBeInstanceOf(Date);
        expect(WeatherCache.deleteMany).toHaveBeenCalledWith({});
    });

    it("lets MongoDB delete an entry when its expiry passes", () => {
        expect(WeatherCache.schema.path("expiresAt").options.index).toEqual({ expires: 0 });
        expect(WeatherCache.schema.path("key").options.unique).toBe(true);
        expect(() => new WeatherCache({ key: "k", kind: "nope", expiresAt: new Date() }).validateSync()).not.toThrow();
        expect(new WeatherCache({ key: "k", kind: "nope", expiresAt: new Date() }).validateSync().errors.kind).toBeDefined();
    });
});
