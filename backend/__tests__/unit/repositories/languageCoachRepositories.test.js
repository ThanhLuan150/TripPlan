// AI-013: the repositories always name the owner, ids never become operators, and the models keep only what they should.
import mongoose from "mongoose";
import { beforeEach, expect, it, vi } from "vitest";
import Scenario from "../../../src/models/LanguageScenario.js";
import Session from "../../../src/models/LanguagePracticeSession.js";
import Message from "../../../src/models/LanguagePracticeMessage.js";
import Settings from "../../../src/models/LanguageCoachSettings.js";
import Usage from "../../../src/models/LanguageCoachUsage.js";
import { LOG_ACTIONS } from "../../../src/models/ActivityLog.js";
import repository from "../../../src/repositories/languageCoachRepository.js";
import admin from "../../../src/repositories/languageCoachAdminRepository.js";

const query = (result) => {
    const q = {};
    for (const method of ["sort", "skip", "limit", "select", "lean"]) q[method] = vi.fn(() => q);
    q.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
    return q;
};
const spy = (model, method, result) => vi.spyOn(model, method).mockReturnValue(query(result));
const created = (model) => vi.spyOn(model, "create").mockResolvedValue({ toObject: () => "row" });
const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-08T00:00:00Z");

beforeEach(() => vi.restoreAllMocks());

it("models check what they keep", () => {
    const userId = new mongoose.Types.ObjectId();
    expect(new Scenario({}).validateSync().errors).toHaveProperty("promptTemplate");
    expect(new Session({ userId }).validateSync().errors).toHaveProperty("targetLanguage");
    expect(new Session({ userId })).toMatchObject({ status: "active", turnCount: 0 });
    expect(new Message({ role: "system" }).validateSync().errors).toHaveProperty("role");
    expect(new Settings({})).toMatchObject({ key: "language-coach", enabled: true, maxTurns: 20 });
    expect(new Settings({}).targetLanguages).toBeUndefined();
    expect(new Usage({ userId, kind: "reply", status: "ok" }).validateSync()).toBeUndefined();
    expect(LOG_ACTIONS).toContain("updateLanguageCoach");
});

it("keeps scenarios, adding only the missing predefined ones", async () => {
    const bulk = vi.spyOn(Scenario, "bulkWrite").mockResolvedValue({});
    const find = spy(Scenario, "find", []);
    const one = spy(Scenario, "findOne", "one");
    spy(Scenario, "findByIdAndUpdate", "updated");
    const remove = spy(Scenario, "deleteOne", {});
    created(Scenario);

    await repository.insertMissingScenarios([{ key: "hotel" }]);
    expect(bulk).toHaveBeenCalledWith([{ updateOne: { filter: { key: "hotel" }, update: { $setOnInsert: { key: "hotel" } }, upsert: true } }]);
    await repository.listScenarios({ activeOnly: true });
    expect(find).toHaveBeenLastCalledWith({ isActive: true });
    await repository.listScenarios();
    expect(find).toHaveBeenLastCalledWith({});
    expect(await repository.findScenario("id")).toBe("one");
    expect(one).toHaveBeenCalledWith({ _id: { $eq: "id" } });
    expect(await repository.createScenario({})).toBe("row");
    expect(await repository.updateScenario("id", { name: "x" })).toBe("updated");
    await repository.removeScenario("id");
    expect(remove).toHaveBeenCalledWith({ _id: { $eq: "id" } });
});

it("reads and writes a person's sessions and messages by owner", async () => {
    created(Session);
    const findOne = spy(Session, "findOne", "one");
    const find = spy(Session, "find", []);
    const count = spy(Session, "countDocuments", 2);
    const update = spy(Session, "findOneAndUpdate", "u");
    const unlock = spy(Session, "updateOne", {});
    const remove = spy(Session, "deleteOne", {});
    vi.spyOn(Message, "insertMany").mockResolvedValue([{ toObject: () => "m" }]);
    spy(Message, "find", [{ createdAt: from }]);
    const removeMany = spy(Message, "deleteMany", {});
    const owner = { _id: { $eq: "id" }, userId: { $eq: "u" } };

    expect(await repository.createSession({})).toBe("row");
    expect(await repository.findSessionOwned("id", "u")).toBe("one");
    expect(findOne).toHaveBeenCalledWith(owner);
    await repository.listSessions("u", { status: "active", skip: 0, limit: 1 });
    expect(find).toHaveBeenLastCalledWith({ userId: { $eq: "u" }, status: { $eq: "active" } });
    await repository.countSessions("u");
    expect(count).toHaveBeenLastCalledWith({ userId: { $eq: "u" } });
    await repository.listCompleted("u", 5);
    await repository.listWithVocabulary("u", 5);
    await repository.lockSession("id", "u", from, to);
    expect(update.mock.calls.at(-1)[0]).toMatchObject({ ...owner, status: "active" });
    await repository.unlockSession("id");
    expect(unlock).toHaveBeenCalledWith({ _id: { $eq: "id" } }, { $set: { lockedUntil: null } });
    await repository.saveTurn("id", "u", { turnCount: 1, vocabulary: [] });
    await repository.completeSession("id", "u", to);
    await repository.removeSessionOwned("id", "u");
    expect(remove).toHaveBeenCalledWith(owner);
    expect(await repository.addMessages([{}])).toEqual(["m"]);
    await repository.listMessages("s");
    await repository.removeMessages("s");
    expect(removeMany).toHaveBeenCalledWith({ sessionId: { $eq: "s" } });
    expect(await repository.listPracticeTimes("u", from)).toEqual([from]);
});

it("counts for the admin without reading anything said", async () => {
    spy(Session, "countDocuments", 4);
    spy(Message, "countDocuments", 9);
    vi.spyOn(Session, "aggregate").mockResolvedValue(["by"]);
    expect(await repository.countContent()).toEqual({ sessions: 4, completedSessions: 4, answers: 9 });
    expect(await repository.countByScenario()).toEqual(["by"]);
});

it("keeps settings and usage", async () => {
    spy(Settings, "findOne", "s");
    spy(Settings, "findOneAndUpdate", "saved");
    vi.spyOn(Usage, "create").mockResolvedValue("u");
    const find = spy(Usage, "find", [{ createdAt: to }]);
    const aggregate = vi.spyOn(Usage, "aggregate").mockResolvedValue([]);
    vi.spyOn(Usage, "distinct").mockResolvedValue(["a"]);

    expect(await admin.getSettings()).toBe("s");
    expect(await admin.saveSettings({ enabled: false })).toBe("saved");
    expect(await admin.recordUsage({})).toBe("u");
    expect(await admin.latestCountedSince("u", from, 3)).toEqual([to]);
    expect(find.mock.calls[0][0]).toMatchObject({ userId: { $eq: "u" }, status: { $in: ["ok", "blocked"] } });
    await admin.countUsage(from, to);
    await admin.countByDay(from, to);
    await admin.countFailures(from, to);
    expect(aggregate).toHaveBeenCalledTimes(3);
    expect(await admin.distinctUsers(from, to)).toEqual(["a"]);
});
