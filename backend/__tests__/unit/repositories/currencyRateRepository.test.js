import { beforeEach, describe, expect, it, vi } from "vitest";
import CurrencyRateCache from "../../../src/models/CurrencyRateCache.js";
import repo from "../../../src/repositories/currencyRateRepository.js";

vi.mock("../../../src/models/CurrencyRateCache.js", async (importOriginal) => {
    const original = await importOriginal();
    Object.assign(original.default, { findOne: vi.fn(), findOneAndUpdate: vi.fn(), countDocuments: vi.fn(), deleteMany: vi.fn() });
    return original;
});

const lean = (value) => ({ lean: () => Promise.resolve(value) });

beforeEach(() => vi.clearAllMocks());

describe("currencyRateRepository", () => {
    it("finds the table of a base even when it is no longer current (the service decides)", async () => {
        CurrencyRateCache.findOne.mockReturnValue(lean({ base: "USD" }));
        await expect(repo.find("USD")).resolves.toEqual({ base: "USD" });
        expect(CurrencyRateCache.findOne).toHaveBeenCalledWith({ base: { $eq: "USD" } });
    });

    it("replaces the table of a base (upsert) and never lets a value become an operator", async () => {
        const data = { rates: { VND: 1 } };
        CurrencyRateCache.findOneAndUpdate.mockReturnValue(lean({}));
        await repo.save("USD", data);
        expect(CurrencyRateCache.findOneAndUpdate).toHaveBeenCalledWith({ base: { $eq: "USD" } }, { $set: { base: "USD", ...data } }, { upsert: true, new: true });
    });

    it("counts and removes the stored tables", async () => {
        CurrencyRateCache.countDocuments.mockResolvedValue(1);
        CurrencyRateCache.deleteMany.mockResolvedValue({ deletedCount: 1 });
        await expect(repo.count()).resolves.toBe(1);
        await expect(repo.removeAll()).resolves.toEqual({ deletedCount: 1 });
        expect(CurrencyRateCache.deleteMany).toHaveBeenCalledWith({});
    });
});

describe("CurrencyRateCache model", () => {
    it("is removed by MongoDB at deleteAt and needs rates and times", () => {
        const paths = CurrencyRateCache.schema.paths;
        expect(paths.deleteAt.options.index).toEqual({ expires: 0 });
        expect(paths.base.options.unique).toBe(true);
        const error = new CurrencyRateCache({}).validateSync();
        expect(Object.keys(error.errors).sort()).toEqual(["base", "deleteAt", "expiresAt", "providerUpdatedAt", "rates"]);
    });
});
