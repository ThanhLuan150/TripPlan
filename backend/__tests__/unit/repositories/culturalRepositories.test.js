// AI-012: the repositories always name the owner, ids never become operators, and the models keep only what they should.
import mongoose from "mongoose";
import { beforeEach, expect, it, vi } from "vitest";
import Guide from "../../../src/models/CulturalGuide.js";
import Query from "../../../src/models/CulturalQuery.js";
import Source from "../../../src/models/CulturalSource.js";
import Settings from "../../../src/models/CulturalSettings.js";
import Usage from "../../../src/models/CulturalUsage.js";
import { LOG_ACTIONS } from "../../../src/models/ActivityLog.js";
import repository from "../../../src/repositories/culturalRepository.js";
import admin from "../../../src/repositories/culturalAdminRepository.js";

const query = (result) => {
    const q = {};
    for (const method of ["sort", "skip", "limit", "select", "lean"]) q[method] = vi.fn(() => q);
    q.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
    return q;
};
const spy = (model, method, result) => vi.spyOn(model, method).mockReturnValue(query(result));
const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-08T00:00:00Z");

beforeEach(() => vi.restoreAllMocks());

it("models check what they keep", () => {
    const userId = new mongoose.Types.ObjectId();
    expect(new Guide({ userId }).validateSync().errors).toHaveProperty("expiresAt");
    expect(new Guide({ userId })).toMatchObject({ saved: false, status: "visible" });
    expect(new Query({ userId, question: "x".repeat(501) }).validateSync().errors).toHaveProperty("question");
    expect(new Source({ name: "s" }).validateSync().errors).toHaveProperty("information");
    expect(new Source({ name: "s", countryCode: "vn" })).toMatchObject({ kind: "reputable", status: "active", countryCode: "VN" });
    expect(new Settings({})).toMatchObject({ key: "cultural", enabled: true, showUnsourced: true, cacheDays: 30 });
    expect(new Usage({ userId, kind: "guide", status: "ok" }).validateSync()).toBeUndefined();
    expect(LOG_ACTIONS).toContain("updateCultural");
});

it("reads and writes a person's data by owner", async () => {
    vi.spyOn(Guide, "create").mockResolvedValue({ toObject: () => "g" });
    vi.spyOn(Query, "create").mockResolvedValue({ toObject: () => "q" });
    const findOne = spy(Guide, "findOne", "one");
    const list = spy(Guide, "find", []);
    const update = spy(Guide, "findOneAndUpdate", "u");
    const remove = spy(Guide, "deleteOne", {});
    spy(Query, "find", []);
    const count = spy(Query, "countDocuments", 3);
    const removeQuery = spy(Query, "deleteOne", {});

    expect(await repository.createGuide({})).toBe("g");
    expect(await repository.createQuery({})).toBe("q");
    await repository.findGuideOwned("id", "u");
    expect(findOne).toHaveBeenLastCalledWith({ _id: { $eq: "id" }, userId: { $eq: "u" }, status: "visible" });
    await repository.findFreshGuide("u", "k", from);
    expect(findOne).toHaveBeenLastCalledWith({ userId: { $eq: "u" }, cacheKey: { $eq: "k" }, status: "visible", expiresAt: { $gt: from } });
    await repository.listGuides("u", { saved: true, limit: 5 });
    expect(list).toHaveBeenLastCalledWith({ userId: { $eq: "u" }, status: "visible", saved: true });
    await repository.listGuides("u", { saved: false, limit: 5 });
    expect(list).toHaveBeenLastCalledWith({ userId: { $eq: "u" }, status: "visible" });
    await repository.setSaved("id", "u", true);
    expect(update).toHaveBeenCalledWith({ _id: { $eq: "id" }, userId: { $eq: "u" }, status: "visible" }, { $set: { saved: true } }, { new: true });
    await repository.removeGuideOwned("id", "u");
    expect(remove).toHaveBeenCalledWith({ _id: { $eq: "id" }, userId: { $eq: "u" } });
    await repository.listQueries("u", { skip: 0, limit: 5 });
    expect(await repository.countQueries("u")).toBe(3);
    expect(count).toHaveBeenCalledWith({ userId: { $eq: "u" } });
    await repository.removeQueryOwned("id", "u");
    expect(removeQuery).toHaveBeenCalledWith({ _id: { $eq: "id" }, userId: { $eq: "u" } });
});

it("gives the admin content without owners", async () => {
    const guides = query([]);
    const find = vi.spyOn(Guide, "find").mockReturnValue(guides);
    const one = query("g");
    vi.spyOn(Guide, "findById").mockReturnValue(one);
    spy(Guide, "findByIdAndUpdate", "u");
    spy(Guide, "deleteOne", {});
    spy(Guide, "countDocuments", 2);
    spy(Query, "countDocuments", 1);
    const answers = query([]);
    vi.spyOn(Query, "find").mockReturnValue(answers);
    spy(Query, "deleteOne", {});

    await repository.adminListGuides({ flagged: true, hidden: true }, 5);
    expect(find).toHaveBeenLastCalledWith({ "flags.0": { $exists: true }, status: "hidden" });
    await repository.adminListGuides({}, 5);
    expect(find).toHaveBeenLastCalledWith({});
    expect(guides.select.mock.calls[0][0]).toContain("-userId");
    await repository.adminFindGuide("id");
    expect(one.select).toHaveBeenCalledWith("-userId");
    await repository.setGuideStatus("id", "hidden");
    await repository.removeGuide("id");
    await repository.listFlaggedAnswers(5);
    expect(answers.select.mock.calls[0][0]).not.toContain("userId");
    await repository.removeQuery("id");
    expect(await repository.countContent()).toEqual({ guides: 2, savedGuides: 2, hiddenGuides: 2, flaggedGuides: 2, questions: 1, flaggedAnswers: 1 });
});

it("manages settings, usage and sources", async () => {
    spy(Settings, "findOne", "s");
    spy(Settings, "findOneAndUpdate", "saved");
    vi.spyOn(Usage, "create").mockResolvedValue("row");
    const counted = spy(Usage, "find", [{ createdAt: from }]);
    const aggregate = vi.spyOn(Usage, "aggregate").mockResolvedValue([]);
    vi.spyOn(Usage, "distinct").mockResolvedValue(["u"]);
    const sources = spy(Source, "find", []);
    spy(Source, "findById", "one");
    vi.spyOn(Source, "create").mockResolvedValue({ toObject: () => "src" });
    spy(Source, "findByIdAndUpdate", "updated");
    spy(Source, "deleteOne", {});

    expect(await admin.getSettings()).toBe("s");
    expect(await admin.saveSettings({})).toBe("saved");
    await admin.recordUsage({});
    expect(await admin.latestCountedSince("u", from, 5)).toEqual([from]);
    expect(counted).toHaveBeenCalledWith({ userId: { $eq: "u" }, status: { $in: ["ok", "blocked"] }, createdAt: { $gte: from } });
    await admin.countUsage(from, to);
    await admin.countByDay(from, to);
    await admin.countFailures(from, to);
    expect(aggregate).toHaveBeenCalledTimes(3);
    expect(await admin.distinctUsers(from, to)).toEqual(["u"]);
    await admin.listSources();
    await admin.findActiveSources("VN");
    expect(sources).toHaveBeenLastCalledWith({ status: "active", countryCode: { $in: ["VN", ""] } });
    expect(await admin.findSource("id")).toBe("one");
    expect(await admin.createSource({})).toBe("src");
    expect(await admin.updateSource("id", {})).toBe("updated");
    await admin.removeSource("id");
});
