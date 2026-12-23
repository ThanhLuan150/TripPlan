import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import TravelConversation from "../../../src/models/TravelConversation.js";
import TravelMessage from "../../../src/models/TravelMessage.js";
import TravelAssistantUsage from "../../../src/models/TravelAssistantUsage.js";
import TravelAssistantSettings, { TRAVEL_ASSISTANT_BOUNDS, TRAVEL_ASSISTANT_DEFAULTS } from "../../../src/models/TravelAssistantSettings.js";
import { LOG_ACTIONS } from "../../../src/models/ActivityLog.js";

const id = () => new mongoose.Types.ObjectId();

describe("TravelConversation", () => {
    it("belongs to a user and a trip", () => {
        const { errors } = new TravelConversation({}).validateSync();
        expect(errors.userId).toBeDefined();
        expect(errors.tripPlanId).toBeDefined();
    });

    it("starts untitled with an automatic title, no messages and dates", () => {
        const conversation = new TravelConversation({ userId: id(), tripPlanId: id() });
        expect(conversation.validateSync()).toBeUndefined();
        expect(conversation).toMatchObject({ title: "", autoTitle: true, messageCount: 0 });
        expect(conversation.selectedDate).toBeUndefined();
        expect(conversation.createdAt).toBeInstanceOf(Date);
        expect(conversation.updatedAt).toBeInstanceOf(Date);
    });

    it("limits the title to 120 characters", () => {
        expect(new TravelConversation({ userId: id(), tripPlanId: id(), title: "a".repeat(121) }).validateSync().errors.title).toBeDefined();
        expect(new TravelConversation({ userId: id(), tripPlanId: id(), title: "a".repeat(120) }).validateSync()).toBeUndefined();
    });

    it("indexes the conversations of a user (and of a user's trip), latest first", () => {
        const indexes = TravelConversation.schema.indexes().map(([fields]) => Object.keys(fields).join(","));
        expect(indexes).toContain("userId,updatedAt");
        expect(indexes).toContain("userId,tripPlanId,updatedAt");
    });
});

describe("TravelMessage", () => {
    it("needs a conversation, a role and a content, and only knows user and assistant", () => {
        const { errors } = new TravelMessage({}).validateSync();
        expect(errors.conversationId).toBeDefined();
        expect(errors.role).toBeDefined();
        expect(errors.content).toBeDefined();
        expect(new TravelMessage({ conversationId: id(), role: "system", content: "x" }).validateSync().errors.role).toBeDefined();
    });

    it("keeps free-form metadata and gets a date", () => {
        const message = new TravelMessage({ conversationId: id(), role: "assistant", content: "Hi", metadata: { sources: [{ type: "itinerary" }] } });
        expect(message.validateSync()).toBeUndefined();
        expect(message.metadata.sources).toEqual([{ type: "itinerary" }]);
        expect(new TravelMessage({ conversationId: id(), role: "user", content: "Hi" }).metadata).toEqual({});
        expect(message.createdAt).toBeInstanceOf(Date);
    });

    it("limits a message to 8000 characters", () => {
        expect(new TravelMessage({ conversationId: id(), role: "user", content: "a".repeat(8001) }).validateSync().errors.content).toBeDefined();
    });

    it("indexes the messages of a conversation in order", () => {
        expect(TravelMessage.schema.indexes().some(([fields]) => fields.conversationId === 1 && fields.createdAt === 1)).toBe(true);
    });
});

describe("TravelAssistantUsage", () => {
    it("is a row without any content: who, how it ended, how long", () => {
        expect(Object.keys(TravelAssistantUsage.schema.paths).sort()).toEqual(["__v", "_id", "code", "createdAt", "latencyMs", "status", "userId"]);
        const { errors } = new TravelAssistantUsage({}).validateSync();
        expect(errors.userId).toBeDefined();
        expect(errors.status).toBeDefined();
    });

    it("knows four outcomes", () => {
        for (const status of ["ok", "failed", "blocked", "rate_limited"]) {
            expect(new TravelAssistantUsage({ userId: id(), status }).validateSync()).toBeUndefined();
        }
        expect(new TravelAssistantUsage({ userId: id(), status: "weird" }).validateSync().errors.status).toBeDefined();
    });

    it("expires by itself after 90 days and has the index the quota reads", () => {
        const indexes = TravelAssistantUsage.schema.indexes();
        expect(indexes.find(([fields]) => fields.createdAt === 1)[1].expireAfterSeconds).toBe(90 * 24 * 60 * 60);
        expect(indexes.some(([fields]) => fields.userId === 1 && fields.status === 1 && fields.createdAt === -1)).toBe(true);
    });
});

describe("TravelAssistantSettings", () => {
    it("starts with the defaults, which are inside the allowed range", () => {
        const settings = new TravelAssistantSettings({});
        expect(settings).toMatchObject({ key: "travelAssistant", ...TRAVEL_ASSISTANT_DEFAULTS });
        for (const [field, [min, max]] of Object.entries(TRAVEL_ASSISTANT_BOUNDS)) {
            expect(TRAVEL_ASSISTANT_DEFAULTS[field]).toBeGreaterThanOrEqual(min);
            expect(TRAVEL_ASSISTANT_DEFAULTS[field]).toBeLessThanOrEqual(max);
        }
        expect(TRAVEL_ASSISTANT_DEFAULTS.dailyLimit).toBeGreaterThanOrEqual(TRAVEL_ASSISTANT_DEFAULTS.hourlyLimit);
    });

    it("stores no secret: no key, no provider address", () => {
        expect(Object.keys(TravelAssistantSettings.schema.paths).sort()).toEqual(
            ["__v", "_id", "dailyLimit", "enabled", "hourlyLimit", "key", "preferredModel", "timeoutSeconds", "updatedAt", "updatedBy"],
        );
    });
});

describe("the activity log", () => {
    it("knows the admin action of changing the Travel Copilot settings", () => {
        expect(LOG_ACTIONS).toContain("updateTravelAssistant");
    });
});
