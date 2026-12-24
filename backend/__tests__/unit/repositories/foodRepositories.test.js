// AI-010: the repositories always name the owner, ids never become operators, and the models hold only what they should.
import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MenuAnalysis from "../../../src/models/MenuAnalysis.js";
import RecognizedDish from "../../../src/models/RecognizedDish.js";
import FoodPreference from "../../../src/models/FoodPreference.js";
import SavedDish from "../../../src/models/SavedDish.js";
import Settings from "../../../src/models/FoodIntelligenceSettings.js";
import Usage from "../../../src/models/FoodIntelligenceUsage.js";
import menu from "../../../src/repositories/menuAnalysisRepository.js";
import preferences from "../../../src/repositories/foodPreferenceRepository.js";
import saved from "../../../src/repositories/savedDishRepository.js";
import food from "../../../src/repositories/foodIntelligenceRepository.js";
import menuImages from "../../../src/repositories/menuImageRepository.js";

const query = (result) => {
    const q = {};
    for (const method of ["sort", "skip", "limit", "select", "lean"]) q[method] = vi.fn(() => q);
    q.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
    return q;
};
const id = () => new mongoose.Types.ObjectId();
const plainDoc = (value) => ({ toObject: () => value });
const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-08T00:00:00Z");

beforeEach(() => vi.restoreAllMocks());

describe("models", () => {
    it("check what they keep", () => {
        const owner = { userId: id() };
        expect(new MenuAnalysis(owner)).toMatchObject({ status: "processing", imageReference: null, tripPlanId: null });
        const base = { ...owner, analysisId: id(), name: "Pho" };
        expect(new RecognizedDish(base).validateSync()).toBeUndefined();
        expect(new RecognizedDish(base).estimatedPrice).toBeNull();
        expect(new RecognizedDish({ ...base, ingredients: [{ name: "a", source: "guess" }] }).validateSync()).toBeDefined();
        expect(new FoodPreference({ ...owner, preferenceType: ["x"] }).validateSync()).toBeDefined();
        expect(new SavedDish(owner).validateSync().errors.dish).toBeDefined();
        expect(new Settings({})).toMatchObject({ key: "foodIntelligence", enabled: true, maxImageMb: 5, retentionDays: 30 });
        expect(new Usage({ ...owner, kind: "analyze", status: "unreadable" }).validateSync()).toBeUndefined();
    });
});

describe("menuAnalysisRepository", () => {
    it("reads by owner and deletes dishes with the analysis", async () => {
        vi.spyOn(MenuAnalysis, "create").mockResolvedValue(plainDoc("a"));
        vi.spyOn(MenuAnalysis, "findByIdAndUpdate").mockReturnValue(query("updated"));
        const findOne = vi.spyOn(MenuAnalysis, "findOne").mockReturnValue(query("one"));
        const find = vi.spyOn(MenuAnalysis, "find").mockReturnValue(query([]));
        const count = vi.spyOn(MenuAnalysis, "countDocuments").mockResolvedValue(3);
        const deleteOne = vi.spyOn(MenuAnalysis, "deleteOne").mockResolvedValue({});
        const deleteMany = vi.spyOn(RecognizedDish, "deleteMany").mockResolvedValue({});

        expect(await menu.create({})).toBe("a");
        expect(await menu.update("i", { a: 1 })).toBe("updated");
        expect(await menu.findOwned("i", "u")).toBe("one");
        expect(findOne).toHaveBeenCalledWith({ _id: { $eq: "i" }, userId: { $eq: "u" } });
        await menu.listByUser("u", { skip: 20, limit: 20 });
        expect(find).toHaveBeenLastCalledWith({ userId: { $eq: "u" } });
        expect(await menu.countByUser("u")).toBe(3);
        await menu.listImagesOlderThan(from, 5);
        expect(find).toHaveBeenLastCalledWith({ imageReference: { $ne: null }, createdAt: { $lt: from } });
        await menu.countImages();
        expect(count).toHaveBeenLastCalledWith({ imageReference: { $ne: null } });
        await menu.remove("i");
        expect(deleteMany).toHaveBeenCalledWith({ analysisId: { $eq: "i" } });
        expect(deleteOne).toHaveBeenCalledWith({ _id: { $eq: "i" } });
    });

    it("stores and reads dishes and their questions", async () => {
        vi.spyOn(RecognizedDish, "insertMany").mockResolvedValue([plainDoc("d")]);
        vi.spyOn(RecognizedDish, "find").mockReturnValue(query(["d"]));
        const findOne = vi.spyOn(RecognizedDish, "findOne").mockReturnValue(query("one"));
        const push = vi.spyOn(RecognizedDish, "findByIdAndUpdate").mockReturnValue(query("saved"));
        expect(await menu.createDishes([{}])).toEqual(["d"]);
        expect(await menu.listDishes("a")).toEqual(["d"]);
        expect(await menu.findDishOwned("d", "u")).toBe("one");
        expect(findOne).toHaveBeenCalledWith({ _id: { $eq: "d" }, userId: { $eq: "u" } });
        await menu.addQuestion("d", "entry", 20);
        expect(push).toHaveBeenCalledWith("d", { $push: { "metadata.questions": { $each: ["entry"], $slice: -20 } } }, { new: true });
    });
});

describe("preferences and collection", () => {
    it("upsert one document per person", async () => {
        vi.spyOn(FoodPreference, "findOne").mockReturnValue(query("p"));
        const update = vi.spyOn(FoodPreference, "findOneAndUpdate").mockReturnValue(query("saved"));
        expect(await preferences.findByUser("u")).toBe("p");
        expect(await preferences.save("u", { preferenceType: [] })).toBe("saved");
        expect(update.mock.calls[0][2]).toEqual({ new: true, upsert: true });
    });

    it("saves a dish once and removes only the owner's", async () => {
        vi.spyOn(SavedDish, "find").mockReturnValue(query([]));
        vi.spyOn(SavedDish, "countDocuments").mockResolvedValue(1);
        const upsert = vi.spyOn(SavedDish, "findOneAndUpdate").mockReturnValue(query("row"));
        const remove = vi.spyOn(SavedDish, "deleteOne").mockResolvedValueOnce({ deletedCount: 1 }).mockResolvedValueOnce({ deletedCount: 0 });
        expect(await saved.listByUser("u")).toEqual([]);
        expect(await saved.countByUser("u")).toBe(1);
        expect(await saved.save("u", "d", {})).toBe("row");
        expect(upsert.mock.calls[0][1].$setOnInsert).toMatchObject({ userId: "u", dishId: "d" });
        expect(await saved.findByDishIds("u", ["d"])).toEqual([]);
        expect(await saved.removeOwned("s", "u")).toBe(true);
        expect(await saved.removeOwned("s", "u")).toBe(false);
        expect(remove).toHaveBeenCalledWith({ _id: { $eq: "s" }, userId: { $eq: "u" } });
    });
});

describe("settings, usage and the photo bucket", () => {
    it("query the database", async () => {
        vi.spyOn(Settings, "findOne").mockReturnValue(query("s"));
        vi.spyOn(Settings, "findOneAndUpdate").mockReturnValue(query("saved"));
        vi.spyOn(Usage, "create").mockResolvedValue("row");
        vi.spyOn(Usage, "find").mockReturnValue(query([{ createdAt: from }]));
        const aggregate = vi.spyOn(Usage, "aggregate").mockResolvedValue([]);
        const distinct = vi.spyOn(Usage, "distinct").mockResolvedValue([]);
        expect(await food.getSettings()).toBe("s");
        expect(await food.saveSettings({ enabled: false })).toBe("saved");
        expect(await food.recordUsage({})).toBe("row");
        expect(await food.latestCountedSince("u", from, 3)).toEqual([from]);
        await food.countUsage(from, to);
        await food.countByDay(from, to);
        await food.countFailures(from, to);
        await food.distinctUsers(from, to);
        expect(aggregate).toHaveBeenCalledTimes(3);
        expect(distinct).toHaveBeenCalledWith("userId", { createdAt: { $gte: from, $lt: to } });
    });

    it("keeps menu photos out of the public bucket", async () => {
        const bucket = vi.spyOn(mongoose.mongo, "GridFSBucket").mockImplementation(function () {
            return { delete: vi.fn() };
        });
        mongoose.connection.db = {};
        await menuImages.remove(id());
        expect(bucket).toHaveBeenCalledWith({}, { bucketName: "menuImages" });
    });
});
