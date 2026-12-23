// AI-009: the repositories build the right queries (ids never become operators, a claim is one atomic step, the admin
// statistics count in the database) and the models hold only what they should.
import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TravelDisruption from "../../../src/models/TravelDisruption.js";
import RecoverySuggestion from "../../../src/models/RecoverySuggestion.js";
import RecoveryHistory from "../../../src/models/RecoveryHistory.js";
import Settings from "../../../src/models/DisruptionAssistantSettings.js";
import Usage from "../../../src/models/DisruptionAssistantUsage.js";
import Challenge from "../../../src/models/Challenge.js";
import UserChallengeProgress from "../../../src/models/UserChallengeProgress.js";
import disruptions from "../../../src/repositories/travelDisruptionRepository.js";
import suggestions from "../../../src/repositories/recoverySuggestionRepository.js";
import history from "../../../src/repositories/recoveryHistoryRepository.js";
import assistant from "../../../src/repositories/disruptionAssistantRepository.js";
import challenges from "../../../src/repositories/challengeRepository.js";
import progress from "../../../src/repositories/challengeProgressRepository.js";

// a Mongoose query: chainable, and awaiting it gives `result`
const query = (result) => {
    const q = {};
    for (const method of ["sort", "limit", "select", "lean"]) q[method] = vi.fn(() => q);
    q.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
    return q;
};
const id = () => new mongoose.Types.ObjectId();
const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-08T00:00:00Z");
const plainDoc = (value) => ({ toObject: () => value });

beforeEach(() => vi.restoreAllMocks());

describe("models", () => {
    it("need a trip, a reporter, a known category and a description", () => {
        const base = { tripPlanId: id(), reportedBy: id(), category: "flight", description: "late" };
        const ok = new TravelDisruption(base);
        expect(ok.validateSync()).toBeUndefined();
        expect(ok).toMatchObject({ status: "reported", source: "user_reported", date: null, analysis: null });
        expect(new TravelDisruption({ ...base, category: "x" }).validateSync().errors.category).toBeDefined();
        expect(new TravelDisruption({ ...base, source: "verified" }).validateSync().errors.source).toBeDefined();
    });

    it("keep scenarios, history, settings and usage", () => {
        const link = { disruptionId: id(), tripPlanId: id() };
        expect(new RecoverySuggestion({ ...link, scenario: "move", baseFingerprint: "x" }).validateSync()).toBeUndefined();
        expect(new RecoverySuggestion({ ...link, scenario: "rebook", baseFingerprint: "x" }).validateSync().errors.scenario).toBeDefined();
        expect(new RecoveryHistory({ ...link, previousSnapshot: { days: [] }, appliedBy: id() }).validateSync()).toBeUndefined();
        expect(new RecoveryHistory(link).validateSync().errors.previousSnapshot).toBeDefined();
        expect(new Settings({})).toMatchObject({ key: "disruptionAssistant", enabled: true, hourlyLimit: 10 });
        expect(new Usage({ userId: id(), kind: "analysis", status: "ok" }).validateSync()).toBeUndefined();
        expect(new Usage({ userId: id(), kind: "chat", status: "ok" }).validateSync().errors.kind).toBeDefined();
    });
});

describe("travelDisruptionRepository", () => {
    it("creates, reads and lists as plain data", async () => {
        vi.spyOn(TravelDisruption, "create").mockResolvedValue(plainDoc({ _id: "d" }));
        vi.spyOn(TravelDisruption, "findById").mockReturnValue(query("one"));
        const find = vi.spyOn(TravelDisruption, "find").mockReturnValue(query([]));
        const count = vi.spyOn(TravelDisruption, "countDocuments").mockResolvedValue(2);
        await expect(disruptions.create({})).resolves.toEqual({ _id: "d" });
        await expect(disruptions.findById("d")).resolves.toBe("one");
        await disruptions.listByTrip("t", 5);
        expect(find).toHaveBeenCalledWith({ tripPlanId: { $eq: "t" } });
        await expect(disruptions.countByTrip("t")).resolves.toBe(2);
        expect(count).toHaveBeenCalledWith({ tripPlanId: { $eq: "t" } });
    });

    it("updates, and claims a status in one step", async () => {
        const update = vi.spyOn(TravelDisruption, "findByIdAndUpdate").mockReturnValue(query("u"));
        const claim = vi.spyOn(TravelDisruption, "findOneAndUpdate").mockReturnValue(query(null));
        await expect(disruptions.update("d", { status: "applied" })).resolves.toBe("u");
        expect(update.mock.calls[0][1].$set).toMatchObject({ status: "applied", updatedAt: expect.any(Date) });
        await expect(disruptions.claim("d", ["options_ready"], "applying")).resolves.toBeNull();
        expect(claim.mock.calls[0][0]).toEqual({ _id: "d", status: { $in: ["options_ready"] } });
    });

    it("counts categories and statuses of a date range", async () => {
        const aggregate = vi.spyOn(TravelDisruption, "aggregate").mockResolvedValue([]);
        await disruptions.countByCategory(from, to);
        await disruptions.countByStatus(from, to);
        expect(aggregate.mock.calls[0][0][1].$group._id).toBe("$category");
        expect(aggregate.mock.calls[1][0][1].$group._id).toBe("$status");
    });
});

describe("recovery repositories", () => {
    it("stores and lists scenarios, and removes only unused ones", async () => {
        vi.spyOn(RecoverySuggestion, "insertMany").mockResolvedValue([plainDoc({ n: 1 })]);
        vi.spyOn(RecoverySuggestion, "find").mockReturnValue(query([]));
        const set = vi.spyOn(RecoverySuggestion, "findByIdAndUpdate").mockReturnValue(query(null));
        const remove = vi.spyOn(RecoverySuggestion, "deleteMany").mockResolvedValue({});
        await expect(suggestions.createMany([{}])).resolves.toEqual([{ n: 1 }]);
        await suggestions.listByDisruption("d");
        await suggestions.setStatus("s", "applied");
        expect(set.mock.calls[0][1]).toEqual({ $set: { status: "applied" } });
        await suggestions.removeProposed("d");
        expect(remove).toHaveBeenCalledWith({ disruptionId: "d", status: "proposed" });
    });

    it("writes, changes and removes history", async () => {
        vi.spyOn(RecoveryHistory, "create").mockResolvedValue(plainDoc({ _id: "h" }));
        vi.spyOn(RecoveryHistory, "findByIdAndUpdate").mockReturnValue(query("u"));
        const remove = vi.spyOn(RecoveryHistory, "deleteOne").mockResolvedValue({});
        vi.spyOn(RecoveryHistory, "find").mockReturnValue(query([]));
        await expect(history.create({})).resolves.toEqual({ _id: "h" });
        await expect(history.update("h", {})).resolves.toBe("u");
        await history.remove("h");
        expect(remove).toHaveBeenCalledWith({ _id: "h" });
        await expect(history.listByDisruption("d")).resolves.toEqual([]);
    });
});

describe("disruptionAssistantRepository", () => {
    it("reads and saves the one settings document", async () => {
        vi.spyOn(Settings, "findOne").mockReturnValue(query(null));
        const save = vi.spyOn(Settings, "findOneAndUpdate").mockReturnValue(query({}));
        await expect(assistant.getSettings()).resolves.toBeNull();
        await assistant.saveSettings({ enabled: false });
        expect(save.mock.calls[0][0]).toEqual({ key: "disruptionAssistant" });
        expect(save.mock.calls[0][2]).toEqual({ new: true, upsert: true });
    });

    it("records usage and finds a person's answered requests", async () => {
        const create = vi.spyOn(Usage, "create").mockResolvedValue({});
        const find = vi.spyOn(Usage, "find").mockReturnValue(query([{ createdAt: from }]));
        await assistant.recordUsage({ status: "ok" });
        expect(create).toHaveBeenCalledWith({ status: "ok" });
        await expect(assistant.latestOkSince("u", from, 3)).resolves.toEqual([from]);
        expect(find).toHaveBeenCalledWith({ userId: { $eq: "u" }, status: "ok", createdAt: { $gte: from } });
    });

    it("counts in the database", async () => {
        const aggregate = vi.spyOn(Usage, "aggregate").mockResolvedValue([]);
        const distinct = vi.spyOn(Usage, "distinct").mockResolvedValue([]);
        await assistant.countUsage(from, to);
        await assistant.countByDay(from, to);
        await assistant.countFailures(from, to);
        await assistant.distinctUsers(from, to);
        expect(aggregate).toHaveBeenCalledTimes(3);
        expect(distinct).toHaveBeenCalledWith("userId", { createdAt: { $gte: from, $lt: to } });
    });
});

describe("places and progress", () => {
    it("restores a place with its own id and handles progress rows", async () => {
        const replace = vi.spyOn(Challenge, "replaceOne").mockResolvedValue({});
        await challenges.restore({ _id: "c", nameLocation: "x" });
        expect(replace).toHaveBeenCalledWith({ _id: "c" }, { _id: "c", nameLocation: "x" }, { upsert: true });
        vi.spyOn(UserChallengeProgress, "find").mockReturnValue(query([]));
        const insert = vi.spyOn(UserChallengeProgress, "insertMany").mockResolvedValue([]);
        await expect(progress.findByChallengeIds(["c"])).resolves.toEqual([]);
        await progress.insertRows([{}]);
        expect(insert).toHaveBeenCalledWith([{}]);
    });
});
