// AI-008: the Travel Copilot repositories build the right queries: every one is scoped to the person, and the admin
// statistics count in the database and never select a title, a question or an answer.
import { beforeEach, describe, expect, it, vi } from "vitest";
import TravelConversation from "../../../src/models/TravelConversation.js";
import TravelMessage from "../../../src/models/TravelMessage.js";
import TravelAssistantUsage from "../../../src/models/TravelAssistantUsage.js";
import TravelAssistantSettings from "../../../src/models/TravelAssistantSettings.js";
import conversations from "../../../src/repositories/travelConversationRepository.js";
import messages from "../../../src/repositories/travelMessageRepository.js";
import usage from "../../../src/repositories/travelAssistantUsageRepository.js";
import settings from "../../../src/repositories/travelAssistantSettingsRepository.js";

vi.mock("../../../src/models/TravelConversation.js", () => ({
    default: { findOne: vi.fn(), create: vi.fn(), find: vi.fn(), countDocuments: vi.fn(), findByIdAndUpdate: vi.fn(), findByIdAndDelete: vi.fn() },
    MAX_TITLE: 120,
}));
vi.mock("../../../src/models/TravelMessage.js", () => ({
    default: { find: vi.fn(), insertMany: vi.fn(), deleteMany: vi.fn(), countDocuments: vi.fn() },
}));
vi.mock("../../../src/models/TravelAssistantUsage.js", () => ({
    default: { create: vi.fn(), find: vi.fn(), aggregate: vi.fn(), distinct: vi.fn() },
}));
vi.mock("../../../src/models/TravelAssistantSettings.js", () => ({
    default: { findOne: vi.fn(), findOneAndUpdate: vi.fn() },
    TRAVEL_ASSISTANT_KEY: "travelAssistant",
}));

// a Mongoose query: chainable, and awaiting it gives `result`
const query = (result) => {
    const q = {};
    for (const method of ["sort", "limit", "select", "lean"]) {
        q[method] = vi.fn(() => q);
    }
    q.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
    return q;
};

const from = new Date("2026-12-01T00:00:00Z");
const to = new Date("2026-12-08T00:00:00Z");

beforeEach(() => vi.resetAllMocks());

describe("travelConversationRepository", () => {
    it("finds a conversation only when it is the person's own, and does not let an id become an operator", async () => {
        const q = query({ _id: "c1" });
        TravelConversation.findOne.mockReturnValue(q);

        await expect(conversations.findOwned("c1", "u1")).resolves.toEqual({ _id: "c1" });

        expect(TravelConversation.findOne).toHaveBeenCalledWith({ _id: { $eq: "c1" }, userId: { $eq: "u1" } });
        expect(q.lean).toHaveBeenCalled();
    });

    it("creates a conversation and returns it as plain data", async () => {
        TravelConversation.create.mockResolvedValue({ toObject: () => ({ _id: "c1" }) });
        await expect(conversations.create({ userId: "u1" })).resolves.toEqual({ _id: "c1" });
    });

    it("lists the person's conversations, latest first, optionally of one trip, with a limit", async () => {
        const q = query([]);
        TravelConversation.find.mockReturnValue(q);

        await conversations.listByUser("u1");
        expect(TravelConversation.find).toHaveBeenLastCalledWith({ userId: { $eq: "u1" } });
        expect(q.limit).toHaveBeenLastCalledWith(100);

        await conversations.listByUser("u1", { tripPlanId: "t1", limit: 5 });
        expect(TravelConversation.find).toHaveBeenLastCalledWith({ userId: { $eq: "u1" }, tripPlanId: { $eq: "t1" } });
        expect(q.sort).toHaveBeenLastCalledWith({ updatedAt: -1 });
        expect(q.limit).toHaveBeenLastCalledWith(5);
    });

    it("counts the conversations of one person", async () => {
        TravelConversation.countDocuments.mockResolvedValue(3);
        await expect(conversations.countByUser("u1")).resolves.toBe(3);
        expect(TravelConversation.countDocuments).toHaveBeenCalledWith({ userId: { $eq: "u1" } });
    });

    it("renaming stops the automatic title for good", async () => {
        TravelConversation.findByIdAndUpdate.mockReturnValue(query({ title: "Mine" }));
        await conversations.rename("c1", "Mine");
        const [id, update, options] = TravelConversation.findByIdAndUpdate.mock.calls[0];
        expect(id).toBe("c1");
        expect(update.$set).toMatchObject({ title: "Mine", autoTitle: false });
        expect(options).toEqual({ new: true });
    });

    it("records an exchange: counter up, time moved, title and day only when given", async () => {
        TravelConversation.findByIdAndUpdate.mockReturnValue(query({}));

        await conversations.recordExchange("c1", { title: "Tối nay", selectedDate: "2026-12-20" });
        let [, update] = TravelConversation.findByIdAndUpdate.mock.calls[0];
        expect(update.$inc).toEqual({ messageCount: 2 });
        expect(update.$set).toMatchObject({ title: "Tối nay", selectedDate: "2026-12-20" });
        expect(update.$set.updatedAt).toBeInstanceOf(Date);

        await conversations.recordExchange("c1", {});
        [, update] = TravelConversation.findByIdAndUpdate.mock.calls[1];
        expect(Object.keys(update.$set)).toEqual(["updatedAt"]);

        await conversations.recordExchange("c1", { selectedDate: "" });
        [, update] = TravelConversation.findByIdAndUpdate.mock.calls[2];
        expect(update.$set.selectedDate).toBe("");
    });

    it("removes a conversation and counts them for the admin panel", async () => {
        await conversations.remove("c1");
        expect(TravelConversation.findByIdAndDelete).toHaveBeenCalledWith("c1");

        TravelConversation.countDocuments.mockResolvedValue(7);
        await expect(conversations.countAll()).resolves.toBe(7);
        await conversations.countBetween(from, to);
        expect(TravelConversation.countDocuments).toHaveBeenLastCalledWith({ createdAt: { $gte: from, $lt: to } });
    });
});

describe("travelMessageRepository", () => {
    it("reads the messages of one conversation in order", async () => {
        const q = query([{ _id: "m1" }]);
        TravelMessage.find.mockReturnValue(q);

        await expect(messages.findByConversation("c1")).resolves.toEqual([{ _id: "m1" }]);

        expect(TravelMessage.find).toHaveBeenCalledWith({ conversationId: { $eq: "c1" } });
        expect(q.sort).toHaveBeenCalledWith({ createdAt: 1 });
        expect(q.limit).toHaveBeenCalledWith(400);
    });

    it("reads the latest messages oldest first", async () => {
        const q = query([{ _id: "m2" }, { _id: "m1" }]);
        TravelMessage.find.mockReturnValue(q);

        await expect(messages.findRecent("c1", 12)).resolves.toEqual([{ _id: "m1" }, { _id: "m2" }]);

        expect(q.sort).toHaveBeenCalledWith({ createdAt: -1 });
        expect(q.limit).toHaveBeenCalledWith(12);
    });

    it("stores messages in order and returns plain data", async () => {
        TravelMessage.insertMany.mockResolvedValue([{ toObject: () => ({ _id: "m1" }) }, { _id: "m2" }]);
        await expect(messages.createMany([{}, {}])).resolves.toEqual([{ _id: "m1" }, { _id: "m2" }]);
    });

    it("deletes the messages of one conversation, and counts all of them for the admin panel", async () => {
        await messages.removeByConversation("c1");
        expect(TravelMessage.deleteMany).toHaveBeenCalledWith({ conversationId: { $eq: "c1" } });

        TravelMessage.countDocuments.mockResolvedValue(9);
        await expect(messages.countAll()).resolves.toBe(9);
    });
});

describe("travelAssistantUsageRepository", () => {
    it("writes one row per request", async () => {
        await usage.record({ userId: "u1", status: "ok" });
        expect(TravelAssistantUsage.create).toHaveBeenCalledWith({ userId: "u1", status: "ok" });
    });

    it("reads the times of the latest answered requests of ONE person (never their content)", async () => {
        const t1 = new Date("2026-12-01T10:00:00Z");
        const q = query([{ createdAt: t1 }]);
        TravelAssistantUsage.find.mockReturnValue(q);

        await expect(usage.latestOkSince("u1", from, 5)).resolves.toEqual([t1]);

        expect(TravelAssistantUsage.find).toHaveBeenCalledWith({ userId: { $eq: "u1" }, status: "ok", createdAt: { $gte: from } });
        expect(q.sort).toHaveBeenCalledWith({ createdAt: -1 });
        expect(q.limit).toHaveBeenCalledWith(5);
        expect(q.select).toHaveBeenCalledWith("createdAt");
    });

    it("counts by status, by day and by failure code inside the date range, in the database", async () => {
        TravelAssistantUsage.aggregate.mockResolvedValue(["rows"]);

        await expect(usage.countByStatus(from, to)).resolves.toEqual(["rows"]);
        let pipeline = TravelAssistantUsage.aggregate.mock.calls[0][0];
        expect(pipeline[0]).toEqual({ $match: { createdAt: { $gte: from, $lt: to } } });
        expect(pipeline[1].$group._id).toBe("$status");

        await usage.countByDay(from, to);
        pipeline = TravelAssistantUsage.aggregate.mock.calls[1][0];
        expect(pipeline[1].$group._id.status).toBe("$status");
        expect(pipeline[1].$group._id.day.$dateToString).toMatchObject({ format: "%Y-%m-%d", timezone: "UTC" });

        await usage.countFailures(from, to);
        pipeline = TravelAssistantUsage.aggregate.mock.calls[2][0];
        expect(pipeline[0].$match.status).toEqual({ $in: ["failed", "blocked"] });
        expect(pipeline.at(-1)).toEqual({ $limit: 10 });
    });

    it("lists the people who asked the most, and the people who asked at all", async () => {
        await usage.topUsers(from, to);
        const pipeline = TravelAssistantUsage.aggregate.mock.calls[0][0];
        expect(pipeline[1].$group).toEqual({ _id: "$userId", requests: { $sum: 1 } });
        expect(pipeline.at(-1)).toEqual({ $limit: 5 });

        await usage.topUsers(from, to, 2);
        expect(TravelAssistantUsage.aggregate.mock.calls[1][0].at(-1)).toEqual({ $limit: 2 });

        TravelAssistantUsage.distinct.mockResolvedValue(["u1"]);
        await expect(usage.distinctUsers(from, to)).resolves.toEqual(["u1"]);
        expect(TravelAssistantUsage.distinct).toHaveBeenCalledWith("userId", { createdAt: { $gte: from, $lt: to } });
    });
});

describe("travelAssistantSettingsRepository", () => {
    it("reads the one settings document", async () => {
        TravelAssistantSettings.findOne.mockReturnValue(query({ enabled: true }));
        await expect(settings.get()).resolves.toEqual({ enabled: true });
        expect(TravelAssistantSettings.findOne).toHaveBeenCalledWith({ key: "travelAssistant" });
    });

    it("saves only the fields given, stamps the time and creates the document the first time", async () => {
        TravelAssistantSettings.findOneAndUpdate.mockReturnValue(query({ hourlyLimit: 5 }));

        await expect(settings.save({ hourlyLimit: 5 })).resolves.toEqual({ hourlyLimit: 5 });

        const [filter, update, options] = TravelAssistantSettings.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ key: "travelAssistant" });
        expect(update.$set).toMatchObject({ hourlyLimit: 5 });
        expect(update.$set.updatedAt).toBeInstanceOf(Date);
        expect(options).toEqual({ new: true, upsert: true });
    });
});
