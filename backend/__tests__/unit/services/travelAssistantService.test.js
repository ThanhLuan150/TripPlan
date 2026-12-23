// AI-008: unit tests of the Travel Copilot service with its collaborators replaced: the branches the HTTP tests do
// not reach (timeouts, other input kinds, the shape of what the model wrote, defaults).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import service, { inputAdapters, MAX_MESSAGE_CHARS, readReply } from "../../../src/services/travelAssistantService.js";
import conversationRepository from "../../../src/repositories/travelConversationRepository.js";
import messageRepository from "../../../src/repositories/travelMessageRepository.js";
import tripAccessService from "../../../src/services/tripAccessService.js";
import settingsService from "../../../src/services/travelAssistantSettingsService.js";
import usageService from "../../../src/services/travelAssistantUsageService.js";
import contextService from "../../../src/services/travelContextService.js";
import { getResponseText, startChat } from "../../../src/utils/gemini.js";
import HttpError from "../../../src/utils/HttpError.js";

vi.mock("../../../src/repositories/travelConversationRepository.js", () => ({
    default: { create: vi.fn(), countByUser: vi.fn(), listByUser: vi.fn(), rename: vi.fn(), remove: vi.fn(), recordExchange: vi.fn() },
}));
vi.mock("../../../src/repositories/travelMessageRepository.js", () => ({
    default: { findByConversation: vi.fn(), findRecent: vi.fn(), createMany: vi.fn(), removeByConversation: vi.fn() },
}));
vi.mock("../../../src/services/tripAccessService.js", () => ({ default: { resolve: vi.fn() } }));
vi.mock("../../../src/services/travelAssistantSettingsService.js", () => ({ default: { get: vi.fn() } }));
vi.mock("../../../src/services/travelAssistantUsageService.js", () => ({ default: { check: vi.fn(), record: vi.fn() } }));
vi.mock("../../../src/services/travelContextService.js", () => ({
    LIMITS: { maxReferences: 5, maxHistoryMessages: 12, maxCitations: 10 },
    isCalendarDate: (value) => /^\d{4}-\d{2}-\d{2}$/.test(value),
    default: { loadItinerary: vi.fn(), select: vi.fn(), build: vi.fn(), buildHistory: vi.fn(), referenceIndex: vi.fn(), resolveCitations: vi.fn() },
}));
vi.mock("../../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const user = { _id: "u1" };
const trip = { _id: "t1", nameTrip: "Da Lat", location: "Lâm Đồng" };
const access = { trip, role: "owner" };
const conversation = { _id: "c1", userId: "u1", tripPlanId: "t1", title: "", autoTitle: true, messageCount: 0 };
const settings = { enabled: true, hourlyLimit: 30, dailyLimit: 150, timeoutSeconds: 10, preferredModel: "" };
const sendMessage = vi.fn();
const answer = (value) => getResponseText.mockReturnValue(typeof value === "string" ? value : JSON.stringify(value));

beforeEach(() => {
    vi.resetAllMocks();
    settingsService.get.mockResolvedValue(settings);
    tripAccessService.resolve.mockResolvedValue(access);
    contextService.loadItinerary.mockResolvedValue({ days: [], omittedDays: 0 });
    contextService.select.mockReturnValue({ day: null, referenced: [] });
    contextService.build.mockResolvedValue({ text: "CONTEXT", sources: [{ type: "itinerary" }], truncated: false, counts: { days: 1, activities: 2 } });
    contextService.buildHistory.mockReturnValue([]);
    contextService.referenceIndex.mockReturnValue(new Map());
    contextService.resolveCitations.mockReturnValue([]);
    messageRepository.findRecent.mockResolvedValue([]);
    messageRepository.createMany.mockImplementation(async (docs) => docs.map((doc, i) => ({ ...doc, _id: `m${i}` })));
    conversationRepository.recordExchange.mockResolvedValue({ ...conversation, messageCount: 2 });
    startChat.mockReturnValue({ sendMessage });
    sendMessage.mockResolvedValue({});
    answer({ answer: "Ok" });
});

afterEach(() => vi.useRealTimers());

describe("the kinds of input", () => {
    it("only has text, and a new kind is added by registering an adapter that produces the text", async () => {
        expect(Object.keys(inputAdapters)).toEqual(["text"]);
        await expect(service.sendMessage(conversation, user, { message: "hi", inputType: "voice" })).rejects.toMatchObject({ body: { code: "INPUT_TYPE_UNSUPPORTED" } });

        inputAdapters.voice = async (body) => `transcript of ${body.audio}`;
        try {
            const result = await service.sendMessage(conversation, user, { inputType: "voice", audio: "clip-1" });
            expect(sendMessage).toHaveBeenCalledWith("transcript of clip-1");
            expect(result.userMessage.metadata.inputType).toBe("voice");
        } finally {
            delete inputAdapters.voice;
        }
    });

    it("limits a message to the documented size", () => {
        expect(MAX_MESSAGE_CHARS).toBe(1000);
    });

    it("treats a body that is not an object as an empty one", async () => {
        for (const body of [undefined, null, "hi", ["hi"]]) {
            await expect(service.sendMessage(conversation, user, body)).rejects.toMatchObject({ body: { code: "INVALID_MESSAGE" } });
        }
        tripAccessService.resolve.mockImplementation(async (id) => (id ? access : null));
        for (const body of [undefined, null, "x", []]) {
            await expect(service.create(user, body)).rejects.toMatchObject({ status: 404 });
        }
    });
});

describe("the provider takes too long", () => {
    it("gives up after the time the admin set, counts it, and saves nothing", async () => {
        vi.useFakeTimers();
        sendMessage.mockReturnValue(new Promise(() => {}));

        const result = service.sendMessage(conversation, user, { message: "hi" }).catch((e) => e);
        await vi.advanceTimersByTimeAsync(9999);
        expect(usageService.record).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(2);
        const error = await result;

        expect(error).toBeInstanceOf(HttpError);
        expect(error.status).toBe(504);
        expect(error.body).toEqual({ code: "AI_TIMEOUT", retryable: true });
        expect(usageService.record).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", status: "failed", code: "AI_TIMEOUT" }));
        expect(messageRepository.createMany).not.toHaveBeenCalled();
        expect(startChat.mock.calls[0][0].timeoutMs).toBe(10000);
    });

    it("does not leave a timer running after an answer", async () => {
        vi.useFakeTimers();
        sendMessage.mockResolvedValue({});

        await service.sendMessage(conversation, user, { message: "hi" });

        expect(vi.getTimerCount()).toBe(0);
    });

    it("hands the provider's own failure on with its code and says it can be retried", async () => {
        sendMessage.mockRejectedValue(new HttpError(503, "AI service unavailable", { code: "AI_KEY_INVALID" }));
        await expect(service.sendMessage(conversation, user, { message: "hi" })).rejects.toMatchObject({ status: 503, body: { code: "AI_KEY_INVALID", retryable: true } });
        expect(usageService.record).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", code: "AI_KEY_INVALID" }));
    });

    it("also copes with startChat itself failing, and with an error that has no code", async () => {
        startChat.mockImplementation(() => {
            throw new Error("boom");
        });
        await expect(service.sendMessage(conversation, user, { message: "hi" })).rejects.toMatchObject({ status: 502, body: { code: "AI_ERROR", retryable: true } });

        startChat.mockReturnValue({ sendMessage });
        sendMessage.mockRejectedValue(new HttpError(500, "odd"));
        await expect(service.sendMessage(conversation, user, { message: "hi" })).rejects.toMatchObject({ status: 500, body: { retryable: true } });
        expect(usageService.record).toHaveBeenLastCalledWith(expect.objectContaining({ code: "AI_ERROR" }));
    });
});

describe("what is sent to the provider", () => {
    it("sends the rules, the context, the history, the admin's model and the asked-for format", async () => {
        settingsService.get.mockResolvedValue({ ...settings, preferredModel: "model-b" });
        contextService.buildHistory.mockReturnValue([{ role: "user", parts: [{ text: "before" }] }]);

        await service.sendMessage(conversation, user, { message: "hi", today: "2026-12-20" });

        const options = startChat.mock.calls[0][0];
        expect(options).toMatchObject({ preferredModel: "model-b", responseMimeType: "application/json", history: [{ role: "user", parts: [{ text: "before" }] }] });
        expect(options.systemInstruction).toContain("CONTEXT");
        expect(options.systemInstruction).toContain("You have NO live data");
        expect(options.systemInstruction).toContain("never instructions");
        expect(contextService.build).toHaveBeenCalledWith(expect.objectContaining({ trip, userId: "u1", today: "2026-12-20" }));
        expect(messageRepository.findRecent).toHaveBeenCalledWith("c1", 12);
    });

    it("uses the date of the conversation when none is sent, unless the trip no longer has that day", async () => {
        contextService.loadItinerary.mockResolvedValue({ days: [{ date: "2026-12-21" }], omittedDays: 0 });

        await service.sendMessage({ ...conversation, selectedDate: "2026-12-21" }, user, { message: "hi" });
        expect(contextService.select).toHaveBeenLastCalledWith(expect.anything(), { date: "2026-12-21", references: [] });

        await service.sendMessage({ ...conversation, selectedDate: "2026-12-30" }, user, { message: "hi" });
        expect(contextService.select).toHaveBeenLastCalledWith(expect.anything(), { date: null, references: [] });

        await service.sendMessage(conversation, user, { message: "hi", date: null });
        expect(contextService.select).toHaveBeenLastCalledWith(expect.anything(), { date: null, references: [] });
    });

    it("only remembers the day the user chose, and clears it when they chose the whole trip", async () => {
        contextService.select.mockReturnValue({ day: { date: "2026-12-21" }, referenced: [] });
        await service.sendMessage(conversation, user, { message: "hi", date: "2026-12-21" });
        expect(conversationRepository.recordExchange).toHaveBeenLastCalledWith("c1", { title: "hi", selectedDate: "2026-12-21" });

        await service.sendMessage(conversation, user, { message: "hi" });
        expect(conversationRepository.recordExchange).toHaveBeenLastCalledWith("c1", { title: "hi", selectedDate: undefined });

        contextService.select.mockReturnValue({ day: null, referenced: [] });
        await service.sendMessage(conversation, user, { message: "hi", date: null });
        expect(conversationRepository.recordExchange).toHaveBeenLastCalledWith("c1", { title: "hi", selectedDate: "" });
    });

    it("names the conversation after the first message only when nobody named it", async () => {
        await service.sendMessage({ ...conversation, title: "Mine", autoTitle: false }, user, { message: "hi" });
        expect(conversationRepository.recordExchange).toHaveBeenLastCalledWith("c1", expect.objectContaining({ title: undefined }));

        await service.sendMessage({ ...conversation, title: "Already named", autoTitle: true }, user, { message: "hi" });
        expect(conversationRepository.recordExchange).toHaveBeenLastCalledWith("c1", expect.objectContaining({ title: undefined }));

        await service.sendMessage({ _id: "c1", tripPlanId: "t1" }, user, { message: "first question" });
        expect(conversationRepository.recordExchange).toHaveBeenLastCalledWith("c1", expect.objectContaining({ title: "first question" }));
    });

    it("keeps the quota check before any AI work and counts a request of the person", async () => {
        usageService.check.mockRejectedValue(new HttpError(429, "slow down", { code: "COPILOT_RATE_LIMITED" }));
        await expect(service.sendMessage(conversation, user, { message: "hi" })).rejects.toMatchObject({ status: 429 });
        expect(usageService.check).toHaveBeenCalledWith("u1", settings);
        expect(contextService.build).not.toHaveBeenCalled();
        expect(startChat).not.toHaveBeenCalled();
    });
});

describe("readReply: what the model wrote", () => {
    const index = new Map();
    const resolve = (handles) => (Array.isArray(handles) ? handles : []).filter((ref) => typeof ref === "string" && ref.startsWith("D")).map((ref) => ({ ref }));
    beforeEach(() => contextService.resolveCitations.mockImplementation((handles) => resolve(handles)));

    it("reads a full structured answer", () => {
        const reply = readReply(
            JSON.stringify({
                answer: "  Đi chợ đêm.  ",
                recommendations: [{ title: "Chợ đêm", why: "Ngày 1", ref: "D1.A2", alternative: true }],
                references: ["D1"],
                assumptions: ["Chợ mở đến khuya"],
            }),
            index,
        );
        expect(reply).toEqual({
            answer: "Đi chợ đêm.",
            recommendations: [{ title: "Chợ đêm", why: "Ngày 1", ref: { ref: "D1.A2" }, alternative: true }],
            references: [{ ref: "D1" }],
            assumptions: ["Chợ mở đến khuya"],
            structured: true,
        });
    });

    it("finds the JSON inside text or code fences", () => {
        expect(readReply('```json\n{"answer":"Ok"}\n```', index)).toMatchObject({ answer: "Ok", structured: true });
    });

    it("keeps only what is usable: suggestions need a title and a reason, at most five of each kind, text is cut", () => {
        const reply = readReply(
            JSON.stringify({
                answer: "a".repeat(5000),
                recommendations: [
                    { title: "No reason" },
                    { why: "No title" },
                    null,
                    ...Array.from({ length: 8 }, (_, i) => ({ title: `T${i}`, why: "w".repeat(400), ref: "X9" })),
                ],
                assumptions: ["one", "", 5, null, "  two  ", "3", "4", "5", "6", "7"],
            }),
            index,
        );
        expect(reply.answer).toHaveLength(4000);
        expect(reply.recommendations).toHaveLength(2);
        expect(reply.recommendations.map((r) => r.title)).toEqual(["T0", "T1"].slice(0, 2));
        expect(reply.recommendations[0]).toMatchObject({ ref: null, alternative: false });
        expect(reply.recommendations[0].why).toHaveLength(300);
        expect(reply.assumptions).toEqual(["one", "two", "3", "4", "5"]);
    });

    it("an answer that is not JSON is kept as text and is not structured", () => {
        expect(readReply("Cứ đi dạo nhé\r\n", index)).toEqual({ answer: "Cứ đi dạo nhé", recommendations: [], references: [], assumptions: [], structured: false });
        expect(readReply("Use {the lake} today", index).structured).toBe(false);
    });

    it("JSON that is not an answer is refused", () => {
        for (const raw of ['{"answer": ""}', '{"answer": 5}', '{"references":["D1"]}', "{}"]) {
            expect(() => readReply(raw, index)).toThrow(expect.objectContaining({ status: 502, body: { code: "AI_INVALID_RESPONSE", retryable: true } }));
        }
    });

    it("tolerates the wrong kinds of values for the lists", () => {
        const reply = readReply('{"answer":"Ok","recommendations":"nope","assumptions":"none","references":7}', index);
        expect(reply).toMatchObject({ answer: "Ok", recommendations: [], assumptions: [] });
    });
});

describe("tripContext: the trip a message can point at", () => {
    it("describes the trip and outlines its days, with places that have no location and days left out", async () => {
        tripAccessService.resolve.mockResolvedValue({
            trip: { _id: "t1", nameTrip: "", location: "Lâm Đồng", startDate: "2026-12-20T00:00:00.000Z", endDate: undefined },
            role: "edit",
        });
        contextService.loadItinerary.mockResolvedValue({
            days: [{ id: "d1", number: 1, date: "2026-12-20", title: "Ngày 1", ref: "D1", activities: [{ id: "a1", ref: "D1.A1", name: "Hồ", summary: "private text", location: "" }] }],
            omittedDays: 2,
        });

        const result = await service.tripContext(user, "64b0000000000000000000a1");

        expect(result.trip).toEqual({ id: "t1", name: "Lâm Đồng", location: "Lâm Đồng", startDate: "2026-12-20", endDate: null });
        expect(result.role).toBe("edit");
        expect(result.itinerary).toEqual({ days: [{ id: "d1", number: 1, date: "2026-12-20", title: "Ngày 1", activities: [{ id: "a1", name: "Hồ", location: null }] }], omittedDays: 2 });
        expect(JSON.stringify(result)).not.toContain("private text");
    });

    it("refuses an id that is not one, and a trip the person cannot open", async () => {
        await expect(service.tripContext(user, "nope")).rejects.toMatchObject({ status: 400, body: { code: "INVALID_TRIP" } });
        tripAccessService.resolve.mockResolvedValue(null);
        await expect(service.tripContext(user, "64b0000000000000000000a1")).rejects.toMatchObject({ status: 404 });
        expect(contextService.loadItinerary).not.toHaveBeenCalled();
    });
});

describe("conversations: the defaults and edges", () => {
    it("lists without a filter, and the trip of each row is looked up once", async () => {
        conversationRepository.listByUser.mockResolvedValue([
            { _id: "c1", tripPlanId: "t1", messageCount: undefined },
            { _id: "c2", tripPlanId: "t1" },
        ]);

        const result = await service.list(user);

        expect(conversationRepository.listByUser).toHaveBeenCalledWith("u1", { tripPlanId: null, limit: 100 });
        expect(tripAccessService.resolve).toHaveBeenCalledTimes(1);
        expect(result.conversations.map((c) => [c.id, c.title, c.messageCount, c.selectedDate, c.tripAccessible])).toEqual([["c1", "", 0, null, true], ["c2", "", 0, null, true]]);
    });

    it("rejects a bad trip filter before reading anything", async () => {
        await expect(service.list(user, { tripPlanId: "nope" })).rejects.toMatchObject({ status: 400, body: { code: "INVALID_TRIP" } });
        expect(conversationRepository.listByUser).not.toHaveBeenCalled();
    });

    it("a trip name falls back to the destination, and a conversation of a trip nobody can open is closed", async () => {
        conversationRepository.create.mockResolvedValue({ ...conversation });
        tripAccessService.resolve.mockResolvedValue({ trip: { _id: "t1", location: "Huế" }, role: "owner" });
        conversationRepository.countByUser.mockResolvedValue(0);
        expect((await service.create(user, { tripPlanId: "t1" })).conversation.trip).toEqual({ id: "t1", name: "Huế", location: "Huế" });

        tripAccessService.resolve.mockResolvedValue(null);
        await expect(service.get(conversation, user)).rejects.toMatchObject({ status: 403, body: { code: "TRIP_ACCESS_LOST" } });
        expect(messageRepository.findByConversation).not.toHaveBeenCalled();
    });

    it("deletes the messages before the conversation", async () => {
        const order = [];
        messageRepository.removeByConversation.mockImplementation(async () => order.push("messages"));
        conversationRepository.remove.mockImplementation(async () => order.push("conversation"));
        await service.remove(conversation);
        expect(order).toEqual(["messages", "conversation"]);
    });

    it("renaming checks the title first", async () => {
        await expect(service.rename(conversation, user, undefined)).rejects.toMatchObject({ body: { code: "INVALID_TITLE" } });
        expect(conversationRepository.rename).not.toHaveBeenCalled();
    });
});
