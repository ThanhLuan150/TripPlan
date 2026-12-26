// AI-011: the repositories always name the owner, ids never become operators, and the models keep only what they should.
import mongoose from "mongoose";
import { beforeEach, expect, it, vi } from "vitest";
import Preference from "../../../src/models/AccessibilityPreference.js";
import Assessment from "../../../src/models/AccessibilityAssessment.js";
import Destination from "../../../src/models/AccessibilityDestination.js";
import Source from "../../../src/models/AccessibilitySource.js";
import Category from "../../../src/models/AccessibilityCategory.js";
import Settings from "../../../src/models/AccessibilitySettings.js";
import Usage from "../../../src/models/AccessibilityUsage.js";
import repository from "../../../src/repositories/accessibilityRepository.js";
import admin from "../../../src/repositories/accessibilityAdminRepository.js";

const query = (result) => {
    const q = {};
    for (const method of ["sort", "limit", "select", "lean"]) q[method] = vi.fn(() => q);
    q.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
    return q;
};
const id = () => new mongoose.Types.ObjectId();
const plainDoc = (value) => ({ toObject: () => value });
const spy = (model, method, result) => vi.spyOn(model, method).mockReturnValue(query(result));
const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-08T00:00:00Z");

beforeEach(() => vi.restoreAllMocks());

it("models check what they keep", () => {
    const userId = id();
    expect(new Preference({ userId }).requirements).toEqual([]);
    expect(new Assessment({ userId }).validateSync().errors.expiresAt).toBeDefined();
    const bad = new Destination({ name: "a", key: "a", facts: [{ category: "quiet", status: "maybe" }] }).validateSync();
    expect(Object.keys(bad.errors)).toContain("facts.0.sourceId");
    expect(new Source({ name: "s" })).toMatchObject({ validForDays: 180, status: "active" });
    expect(new Category({ key: "k" }).enabled).toBe(true);
    expect(new Settings({})).toMatchObject({ key: "accessibility", enabled: true, cacheDays: 7, openDataEnabled: true });
    expect(new Usage({ userId, kind: "assess", status: "ok" }).validateSync()).toBeUndefined();
});

it("reads and writes a person's data by owner", async () => {
    const findPreference = spy(Preference, "findOne", "p");
    const savePreference = spy(Preference, "findOneAndUpdate", "saved");
    vi.spyOn(Assessment, "create").mockResolvedValue(plainDoc("a"));
    const find = spy(Assessment, "findOne", "one");
    expect(await repository.findPreference("u")).toBe("p");
    expect(await repository.savePreference("u", { requirements: [] })).toBe("saved");
    expect(await repository.createAssessment({})).toBe("a");
    await repository.findFreshAssessment("u", "d", "k", from);
    await repository.findAssessmentOwned("a", "u");
    expect(findPreference).toHaveBeenCalledWith({ userId: { $eq: "u" } });
    expect(savePreference.mock.calls[0][0]).toEqual({ userId: { $eq: "u" } });
    expect(find.mock.calls[0][0]).toMatchObject({ userId: { $eq: "u" }, cacheKey: { $eq: "k" }, expiresAt: { $gt: from } });
    expect(find.mock.calls[1][0]).toEqual({ _id: { $eq: "a" }, userId: { $eq: "u" } });
});

it("keeps typed places to their viewers", async () => {
    const one = spy(Destination, "findOne", "k").mockReturnValueOnce(query("d"));
    spy(Destination, "findOneAndUpdate", "made");
    spy(Destination, "findByIdAndUpdate", "updated");
    const viewer = vi.spyOn(Destination, "updateOne").mockResolvedValue({});
    const find = spy(Destination, "find", []);
    const remove = vi.spyOn(Destination, "deleteOne").mockResolvedValue({});
    const removeAssessments = vi.spyOn(Assessment, "deleteMany").mockResolvedValue({});
    const count = vi.spyOn(Destination, "countDocuments").mockResolvedValue(2);

    expect(await repository.findDestination("1")).toBe("d");
    expect(await repository.findDestinationByKey("x")).toBe("k");
    expect(await repository.ensureDestination("x", { name: "n" })).toBe("made");
    expect(await repository.updateDestination("1", {})).toBe("updated");
    await repository.addViewer("1", "u");
    await repository.searchDestinations({ userId: "u", q: "cho", province: "Huế" });
    await repository.listListed({ q: "" });
    await repository.removeDestination("1");
    expect(await repository.countFactsOfSource("s")).toBe(2);
    expect(await repository.countListed()).toBe(2);
    expect(one.mock.calls.map(([filter]) => filter)).toEqual([{ _id: { $eq: "1" } }, { key: { $eq: "x" } }]);
    expect(viewer).toHaveBeenCalledWith({ _id: { $eq: "1" } }, { $addToSet: { viewers: "u" } });
    expect(find.mock.calls[0][0]).toMatchObject({ province: { $eq: "Huế" }, $or: [{ listed: true }, { viewers: "u" }] });
    expect(find.mock.calls[1][0]).toEqual({ listed: true });
    expect(remove).toHaveBeenCalled();
    expect(removeAssessments).toHaveBeenCalledWith({ destinationId: { $eq: "1" } });
    expect(count).toHaveBeenCalledWith({ listed: true });
});

it("handles settings, usage, categories and sources", async () => {
    spy(Settings, "findOne", "settings");
    spy(Settings, "findOneAndUpdate", "saved");
    vi.spyOn(Usage, "create").mockResolvedValue("row");
    const counted = spy(Usage, "find", [{ createdAt: from }]);
    const aggregate = vi.spyOn(Usage, "aggregate").mockResolvedValue([]);
    vi.spyOn(Usage, "distinct").mockResolvedValue(["u"]);
    spy(Category, "find", []);
    spy(Category, "findOneAndUpdate", "category");
    vi.spyOn(Category, "deleteOne").mockResolvedValue({});
    spy(Source, "find", []);
    spy(Source, "findById", "source");
    vi.spyOn(Source, "create").mockResolvedValue(plainDoc("made"));
    spy(Source, "findByIdAndUpdate", "changed");
    vi.spyOn(Source, "deleteOne").mockResolvedValue({});

    expect(await admin.getSettings()).toBe("settings");
    expect(await admin.saveSettings({})).toBe("saved");
    expect(await admin.recordUsage({})).toBe("row");
    expect(await admin.latestCountedSince("u", from, 2)).toEqual([from]);
    expect(counted.mock.calls[0][0].status).toEqual({ $in: ["ok", "blocked"] });
    await admin.countUsage(from, to);
    await admin.countByDay(from, to);
    await admin.countFailures(from, to);
    expect(aggregate).toHaveBeenCalledTimes(3);
    expect(await admin.distinctUsers(from, to)).toEqual(["u"]);
    expect(await admin.listCategories()).toEqual([]);
    expect(await admin.saveCategory("k", {})).toBe("category");
    await admin.removeCategory("k");
    expect(await admin.listSources()).toEqual([]);
    expect(await admin.findSource("1")).toBe("source");
    expect(await admin.createSource({})).toBe("made");
    expect(await admin.updateSource("1", {})).toBe("changed");
    await admin.removeSource("1");
});
