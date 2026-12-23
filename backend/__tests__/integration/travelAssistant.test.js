// AI-008 Live Travel Copilot: HTTP-level tests of the conversations and messages: who may open which conversation and
// trip (data isolation), what the AI is given (the trip, the caller's own preferences and nothing else), how its answer
// is checked (verified references vs assumptions), quotas, provider failures and the error format. The repositories
// are replaced by a small in-memory store and the AI by a fake, so the real routes, auth, access middleware and
// services run.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTravelStore } from "../helpers/travelStore.js";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { findOwnedById: vi.fn(), findById: vi.fn() } }));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../src/repositories/travelConversationRepository.js", async () => ({ default: (await import("../helpers/travelStore.js")).conversationRepoMock() }));
vi.mock("../../src/repositories/travelMessageRepository.js", async () => ({ default: (await import("../helpers/travelStore.js")).messageRepoMock() }));
vi.mock("../../src/repositories/travelAssistantUsageRepository.js", async () => ({ default: (await import("../helpers/travelStore.js")).usageRepoMock() }));
vi.mock("../../src/repositories/travelAssistantSettingsRepository.js", async () => ({ default: (await import("../helpers/travelStore.js")).settingsRepoMock() }));
vi.mock("../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/services/weatherService.js", () => ({ default: { promptContext: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripDayRepository } = await import("../../src/repositories/tripDayRepository.js");
const { default: challengeRepository } = await import("../../src/repositories/challengeRepository.js");
const { default: conversationRepository } = await import("../../src/repositories/travelConversationRepository.js");
const { default: messageRepository } = await import("../../src/repositories/travelMessageRepository.js");
const { default: usageRepository } = await import("../../src/repositories/travelAssistantUsageRepository.js");
const { default: settingsRepository } = await import("../../src/repositories/travelAssistantSettingsRepository.js");
const { default: permissionRepository } = await import("../../src/repositories/permissionRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { default: weatherService } = await import("../../src/services/weatherService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const OWNER = "64b000000000000000000001";
const EDITOR = "64b000000000000000000002";
const VIEWER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const OTHER = "64b000000000000000000005";
const ADMIN = "64b000000000000000000009";
const TRIP_A = "64b0000000000000000000a1";
const TRIP_B = "64b0000000000000000000b1";
const roleOf = { [ADMIN]: "admin" };
const preferencesOf = { [VIEWER]: { travelStyles: ["relaxation"], notes: "VIEWER-LIKES-SPA" }, [OWNER]: { travelStyles: ["adventure"], notes: "OWNER-LIKES-CLIMBING" } };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", travelPreferences: preferencesOf[id], refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const trips = {
    [TRIP_A]: { _id: TRIP_A, userId: OWNER, nameTrip: "Da Lat", location: "Lâm Đồng", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-22T00:00:00.000Z", status: "active" },
    [TRIP_B]: { _id: TRIP_B, userId: OTHER, nameTrip: "Secret trip", location: "SECRET-CITY", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-20T00:00:00.000Z", status: "active" },
};
let memberships;
const daysOf = {
    [TRIP_A]: [
        { _id: "64e0000000000000000000a1", day: 1, date: "2026-12-20T00:00:00.000Z", title: "Ngày 1 - Trung tâm" },
        { _id: "64e0000000000000000000a2", day: 2, date: "2026-12-21T00:00:00.000Z", title: "Ngày 2 - Thác" },
        { _id: "64e0000000000000000000a3", day: 3, date: "2026-12-22T00:00:00.000Z", title: "Ngày 3 - Chợ" },
    ],
    [TRIP_B]: [{ _id: "64e0000000000000000000b1", day: 1, date: "2026-12-20T00:00:00.000Z", title: "SECRET-DAY-B" }],
};
const placesOf = {
    "64e0000000000000000000a1": [
        { _id: "64f0000000000000000000a1", nameLocation: "Hồ Xuân Hương", challengeSummary: "Đi dạo quanh hồ", location: "Phường 1" },
        { _id: "64f0000000000000000000a2", nameLocation: "Chợ đêm Đà Lạt", challengeSummary: "Ăn tối ở chợ đêm", location: "Phường 1" },
    ],
    "64e0000000000000000000a2": [{ _id: "64f0000000000000000000a3", nameLocation: "Thác Datanla", challengeSummary: "Trượt máng", location: "Phường 3" }],
    "64e0000000000000000000a3": [{ _id: "64f0000000000000000000a4", nameLocation: "Chợ Đà Lạt", challengeSummary: "Mua quà", location: "Phường 1" }],
    "64e0000000000000000000b1": [{ _id: "64f0000000000000000000b1", nameLocation: "SECRET-PLACE-B", challengeSummary: "secret", location: "SECRET" }],
};
const PLACE_A1 = "64f0000000000000000000a1";
const PLACE_B1 = "64f0000000000000000000b1";
const DAY_A2 = "64e0000000000000000000a2";

const sendMessage = vi.fn();
const store = createTravelStore({ conversationRepo: conversationRepository, messageRepo: messageRepository, usageRepo: usageRepository, settingsRepo: settingsRepository });

const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", auth(who));
    return body === undefined ? r : r.send(body);
};
const reply = (extra = {}) => ({
    answer: "Bạn nên đi dạo Hồ Xuân Hương trước khi trời tối.",
    recommendations: [{ title: "Dạo hồ Xuân Hương", why: "Nằm ngay trong ngày 1 của bạn", ref: "D1.A1", alternative: false }],
    references: ["D1.A1", "D1"],
    assumptions: ["Dạo quanh hồ thường mất khoảng 1 giờ"],
    ...extra,
});
const aiSays = (value) => sendMessage.mockResolvedValue({ text: typeof value === "string" ? value : JSON.stringify(value) });
const base = "/travel-assistant/conversations";
const open = async (who = OWNER, body = { tripPlanId: TRIP_A }) => (await send("post", base, who, body)).body.conversation;
const ask = (conversation, who = OWNER, body = { message: "Tối nay làm gì?" }) => send("post", `${base}/${conversation.id}/messages`, who, body);
const systemInstruction = () => startChat.mock.calls.at(-1)[0].systemInstruction;

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install();
    memberships = { [EDITOR]: { role: "edit" }, [VIEWER]: { role: "view" } };
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    permissionRepository.getDenied.mockResolvedValue([]);
    userRepository.findById.mockImplementation(async (id) => account(id));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (trips[id]?.userId === userId ? trips[id] : null));
    tripPlanRepository.findById.mockImplementation(async (id) => trips[id] ?? null);
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => (tripId === TRIP_A ? memberships[userId] ?? null : null));
    tripDayRepository.findByTripId.mockImplementation(async (tripId) => daysOf[tripId] ?? []);
    challengeRepository.findByTripDayId.mockImplementation(async (dayId) => placesOf[dayId] ?? []);
    weatherService.promptContext.mockResolvedValue("");
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    aiSays(reply());
});

const ENDPOINTS = [
    ["post", base, { tripPlanId: TRIP_A }],
    ["get", base],
    ["get", `${base}/64d000000000000000000001`],
    ["patch", `${base}/64d000000000000000000001`, { title: "x" }],
    ["delete", `${base}/64d000000000000000000001`],
    ["post", `${base}/64d000000000000000000001/messages`, { message: "hi" }],
];

describe("access: only the person who started a conversation, and only for a trip they can open", () => {
    it.each(ENDPOINTS)("%s %s needs sign-in", async (method, path, body) => {
        expect((await send(method, path, null, body)).status).toBe(401);
    });

    it("answers 403 when an admin took the chat permission away from users", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);
        expect((await send("post", base, OWNER, { tripPlanId: TRIP_A })).status).toBe(403);
        expect((await send("get", base, OWNER)).status).toBe(403);
        expect(conversationRepository.create).not.toHaveBeenCalled();
    });

    it.each([STRANGER, ADMIN, OTHER])("%s cannot start a conversation about a trip they cannot open: 404, nothing is written or asked", async (who) => {
        const res = await send("post", base, who, { tripPlanId: TRIP_A });
        expect(res.status).toBe(404);
        expect(conversationRepository.create).not.toHaveBeenCalled();
        expect(startChat).not.toHaveBeenCalled();
    });

    it.each([OWNER, EDITOR, VIEWER])("%s (owner, edit and view members) can start a conversation and ask", async (who) => {
        const conversation = await open(who);
        expect(conversation).toMatchObject({ tripPlanId: TRIP_A, tripAccessible: true, trip: { id: TRIP_A, name: "Da Lat" } });
        expect((await ask(conversation, who)).status).toBe(201);
    });

    it("a trip that does not exist, a bad id and a missing id are 404", async () => {
        for (const tripPlanId of ["64b0000000000000000000ff", "nope", undefined, 42]) {
            expect((await send("post", base, OWNER, { tripPlanId })).status).toBe(404);
        }
    });

    it("an id sent as an object or an array is not a trip: 404, and no query is built from it", async () => {
        tripPlanRepository.findOwnedById.mockClear();
        for (const tripPlanId of [{ $ne: null }, { $gt: "" }, [TRIP_A], { _id: TRIP_A }]) {
            const res = await send("post", base, OWNER, { tripPlanId });
            expect(res.status).toBe(404);
        }
        expect(tripPlanRepository.findOwnedById).not.toHaveBeenCalled();
    });

    it("a deleted trip cannot get a new conversation", async () => {
        trips[TRIP_A].status = "delete";
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        memberships = {};
        expect((await send("post", base, OWNER, { tripPlanId: TRIP_A })).status).toBe(404);
        trips[TRIP_A].status = "active";
    });

    it.each([
        ["get", ""],
        ["patch", "", { title: "Mine now" }],
        ["delete", ""],
        ["post", "/messages", { message: "Show me their trip" }],
    ])("somebody else's conversation (%s%s): 404 for another user, a member of the same trip and an admin, and nothing changes", async (method, tail, body) => {
        const mine = await open(OWNER);
        await ask(mine);
        startChat.mockClear();
        const before = structuredClone(store.state);
        for (const who of [STRANGER, EDITOR, VIEWER, ADMIN]) {
            const res = await send(method, `${base}/${mine.id}${tail}`, who, body);
            expect(res.status).toBe(404);
            expect(res.body.message).toBe("This conversation does not exist");
        }
        expect(startChat).not.toHaveBeenCalled();
        expect(store.state.conversations).toEqual(before.conversations);
        expect(store.state.messages).toEqual(before.messages);
    });

    it("a malformed or unknown conversation id is 404", async () => {
        expect((await send("get", `${base}/not-an-id`, OWNER)).status).toBe(404);
        expect((await send("get", `${base}/64d0000000000000000000ff`, OWNER)).status).toBe(404);
    });

    it("the list only has the caller's own conversations, also when somebody else asks about the same trip", async () => {
        const mine = await open(OWNER);
        const theirs = await open(VIEWER);
        const own = (await send("get", base, OWNER)).body.conversations;
        const viewers = (await send("get", `${base}?tripPlanId=${TRIP_A}`, VIEWER)).body.conversations;
        expect(own.map((c) => c.id)).toEqual([mine.id]);
        expect(viewers.map((c) => c.id)).toEqual([theirs.id]);
        expect((await send("get", base, ADMIN)).body.conversations).toEqual([]);
    });

    it("a bad tripPlanId filter is 400", async () => {
        expect((await send("get", `${base}?tripPlanId=nope`, OWNER)).status).toBe(400);
    });

    it("a tripPlanId filter that is an object or an array (?tripPlanId[$ne]=x) is 400, not a query", async () => {
        for (const query of [`tripPlanId[$ne]=${TRIP_A}`, `tripPlanId=${TRIP_A}&tripPlanId=${TRIP_A}`, `tripPlanId[]=${TRIP_A}`]) {
            expect((await send("get", `${base}?${query}`, OWNER)).status).toBe(400);
        }
    });

    it("losing access to the trip closes the conversation: it cannot be read or continued, only renamed and deleted", async () => {
        const conversation = await open(VIEWER);
        await ask(conversation, VIEWER);
        memberships = {}; // the owner removed the member

        const read = await send("get", `${base}/${conversation.id}`, VIEWER);
        expect(read.status).toBe(403);
        expect(read.body.code).toBe("TRIP_ACCESS_LOST");
        expect(JSON.stringify(read.body)).not.toContain("Hồ Xuân Hương");

        startChat.mockClear();
        const again = await ask(conversation, VIEWER);
        expect(again.status).toBe(403);
        expect(startChat).not.toHaveBeenCalled();

        const listed = (await send("get", base, VIEWER)).body.conversations[0];
        expect(listed).toMatchObject({ id: conversation.id, tripAccessible: false, trip: null });

        const renamed = await send("patch", `${base}/${conversation.id}`, VIEWER, { title: "Old trip" });
        expect(renamed.status).toBe(200);
        expect(renamed.body.conversation).toMatchObject({ title: "Old trip", tripAccessible: false, trip: null });
        expect((await send("delete", `${base}/${conversation.id}`, VIEWER)).status).toBe(200);
        expect(store.state.messages).toEqual([]);
    });

    it("a deleted trip closes its conversations too", async () => {
        const conversation = await open(OWNER);
        trips[TRIP_A].status = "delete";
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        memberships = {};
        expect((await ask(conversation)).status).toBe(403);
        trips[TRIP_A].status = "active";
    });
});

describe("conversations: create, list, rename, delete", () => {
    it("creates an empty conversation (201) bound to the trip and the caller", async () => {
        const res = await send("post", base, OWNER, { tripPlanId: TRIP_A });
        expect(res.status).toBe(201);
        expect(res.body.conversation).toMatchObject({ tripPlanId: TRIP_A, title: "", messageCount: 0, selectedDate: null, tripAccessible: true });
        expect(store.state.conversations[0]).toMatchObject({ userId: OWNER, tripPlanId: TRIP_A, autoTitle: true });
        expect(startChat).not.toHaveBeenCalled();
    });

    it("keeps a title and a day chosen at the start", async () => {
        const res = await send("post", base, OWNER, { tripPlanId: TRIP_A, title: "  Ngày thác  ", date: "2026-12-21" });
        expect(res.status).toBe(201);
        expect(res.body.conversation).toMatchObject({ title: "Ngày thác", selectedDate: "2026-12-21" });
        expect(store.state.conversations[0].autoTitle).toBe(false);
    });

    it.each([
        [{ tripPlanId: TRIP_A, title: "" }, 400, "INVALID_TITLE"],
        [{ tripPlanId: TRIP_A, title: "x".repeat(121) }, 400, "INVALID_TITLE"],
        [{ tripPlanId: TRIP_A, title: 5 }, 400, "INVALID_TITLE"],
        [{ tripPlanId: TRIP_A, date: "2026-02-31" }, 400, "INVALID_DATE"],
        [{ tripPlanId: TRIP_A, date: "tomorrow" }, 400, "INVALID_DATE"],
        [{ tripPlanId: TRIP_A, date: "2030-01-01" }, 400, "DATE_NOT_IN_TRIP"],
    ])("refuses %j with %i %s", async (body, status, code) => {
        const res = await send("post", base, OWNER, body);
        expect(res.status).toBe(status);
        expect(res.body.code).toBe(code);
        expect(conversationRepository.create).not.toHaveBeenCalled();
    });

    it("limits how many conversations one person keeps", async () => {
        conversationRepository.countByUser.mockResolvedValue(100);
        const res = await send("post", base, OWNER, { tripPlanId: TRIP_A });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("CONVERSATION_LIMIT");
    });

    it("lists the latest first with the trip, the day and the number of messages", async () => {
        const first = await open();
        await ask(first);
        const second = await open();
        const list = (await send("get", base, OWNER)).body;
        expect(list.conversations.map((c) => c.id)).toEqual([second.id, first.id]);
        expect(list.conversations[1]).toMatchObject({ messageCount: 2, title: "Tối nay làm gì?", trip: { name: "Da Lat", location: "Lâm Đồng" } });
    });

    it("opens a conversation with its messages in order", async () => {
        const conversation = await open();
        await ask(conversation, OWNER, { message: "Câu 1" });
        await ask(conversation, OWNER, { message: "Câu 2" });
        const res = await send("get", `${base}/${conversation.id}`, OWNER);
        expect(res.status).toBe(200);
        expect(res.body.messages.map((m) => `${m.role}:${m.content.slice(0, 4)}`)).toEqual(["user:Câu ", "assistant:Bạn ", "user:Câu ", "assistant:Bạn "]);
        expect(res.body.conversation.messageCount).toBe(4);
    });

    it("offers the days and places of the trip to point at, without their free text, and nothing of other trips", async () => {
        const res = await send("get", `/travel-assistant/trips/${TRIP_A}/context`, OWNER);
        expect(res.status).toBe(200);
        const { itinerary, trip, role } = res.body;
        expect(trip).toEqual({ id: TRIP_A, name: "Da Lat", location: "Lâm Đồng", startDate: "2026-12-20", endDate: "2026-12-22" });
        expect(role).toBe("owner");
        expect(itinerary.omittedDays).toBe(0);
        expect(itinerary.days.map((d) => [d.number, d.date, d.title])).toEqual([
            [1, "2026-12-20", "Ngày 1 - Trung tâm"],
            [2, "2026-12-21", "Ngày 2 - Thác"],
            [3, "2026-12-22", "Ngày 3 - Chợ"],
        ]);
        expect(itinerary.days[0].activities).toEqual([
            { id: "64f0000000000000000000a1", name: "Hồ Xuân Hương", location: "Phường 1" },
            { id: "64f0000000000000000000a2", name: "Chợ đêm Đà Lạt", location: "Phường 1" },
        ]);
        const text = JSON.stringify(res.body);
        expect(text).not.toContain("Đi dạo quanh hồ");
        expect(text).not.toContain("SECRET");
    });

    it("gives that outline to a member with the role they hold, and to nobody else", async () => {
        const url = `/travel-assistant/trips/${TRIP_A}/context`;
        expect((await send("get", url, VIEWER)).body.role).toBe("view");
        expect((await send("get", url, EDITOR)).body.role).toBe("edit");
        for (const who of [STRANGER, ADMIN, OTHER]) {
            expect((await send("get", url, who)).status).toBe(404);
        }
        expect((await send("get", url)).status).toBe(401);
        const invalid = await send("get", "/travel-assistant/trips/not-an-id/context", OWNER);
        expect([invalid.status, invalid.body.code]).toEqual([400, "INVALID_TRIP"]);
        expect((await send("get", `/travel-assistant/trips/${TRIP_B}/context`, OWNER)).status).toBe(404);
    });

    it("renames a conversation; the name is checked and never changes by itself afterwards", async () => {
        const conversation = await open();
        const renamed = await send("patch", `${base}/${conversation.id}`, OWNER, { title: "  Đà Lạt 3 ngày " });
        expect(renamed.body.conversation.title).toBe("Đà Lạt 3 ngày");
        for (const body of [{}, { title: "  " }, { title: "y".repeat(121) }, { title: 3 }]) {
            expect((await send("patch", `${base}/${conversation.id}`, OWNER, body)).status).toBe(400);
        }
        await ask(conversation);
        expect(store.state.conversations[0].title).toBe("Đà Lạt 3 ngày");
    });

    it("deletes a conversation together with its messages, and only that one", async () => {
        const gone = await open();
        const kept = await open();
        await ask(gone);
        await ask(kept);
        const res = await send("delete", `${base}/${gone.id}`, OWNER);
        expect(res.status).toBe(200);
        expect(store.state.conversations.map((c) => String(c._id))).toEqual([kept.id]);
        expect(store.state.messages.every((m) => String(m.conversationId) === kept.id)).toBe(true);
        expect((await send("get", `${base}/${gone.id}`, OWNER)).status).toBe(404);
    });

    it("can be switched off by an admin: nothing new starts, but the history can still be read, renamed and deleted", async () => {
        const conversation = await open();
        await ask(conversation);
        store.state.settings = { enabled: false };
        const blocked = await send("post", base, OWNER, { tripPlanId: TRIP_A });
        expect(blocked.status).toBe(503);
        expect(blocked.body.code).toBe("COPILOT_DISABLED");
        expect((await ask(conversation)).body.code).toBe("COPILOT_DISABLED");
        expect((await send("get", `${base}/${conversation.id}`, OWNER)).status).toBe(200);
        expect((await send("patch", `${base}/${conversation.id}`, OWNER, { title: "Still mine" })).status).toBe(200);
        expect((await send("delete", `${base}/${conversation.id}`, OWNER)).status).toBe(200);
    });
});

describe("messages: what the AI is given and how its answer is checked", () => {
    it("answers (201) with both messages, tells what is verified and what is assumed, names the conversation", async () => {
        const conversation = await open();
        const res = await ask(conversation, OWNER, { message: "  Tối nay nên làm gì?  ", date: "2026-12-20" });
        expect(res.status).toBe(201);
        expect(res.body.conversation).toMatchObject({ title: "Tối nay nên làm gì?", messageCount: 2, selectedDate: "2026-12-20" });
        expect(res.body.userMessage).toMatchObject({ role: "user", content: "Tối nay nên làm gì?", metadata: { inputType: "text", date: "2026-12-20", references: [] } });
        const answer = res.body.assistantMessage;
        expect(answer).toMatchObject({ role: "assistant", content: "Bạn nên đi dạo Hồ Xuân Hương trước khi trời tối." });
        expect(answer.metadata).toMatchObject({
            structured: true,
            grounded: true,
            date: "2026-12-20",
            sources: [{ type: "itinerary", label: "Da Lat" }, { type: "preferences" }],
            assumptions: ["Dạo quanh hồ thường mất khoảng 1 giờ"],
        });
        expect(answer.metadata.references.map((r) => r.ref)).toEqual(["D1.A1", "D1"]);
        expect(answer.metadata.references[0]).toMatchObject({ type: "activity", id: PLACE_A1, label: "Hồ Xuân Hương", day: 1, date: "2026-12-20" });
        expect(answer.metadata.recommendations).toEqual([
            { title: "Dạo hồ Xuân Hương", why: "Nằm ngay trong ngày 1 của bạn", ref: expect.objectContaining({ ref: "D1.A1" }), alternative: false },
        ]);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi", target: "travel copilot" }));
        expect(store.state.usage).toEqual([expect.objectContaining({ userId: OWNER, status: "ok" })]);
    });

    it("gives the AI only this trip: its itinerary, the selected day and the caller's own preferences, as data", async () => {
        const conversation = await open(VIEWER);
        await ask(conversation, VIEWER, { message: "Còn kịp ghé chỗ nào?", date: "2026-12-21", today: "2026-12-19" });
        const system = systemInstruction();
        expect(system).toContain("Thác Datanla");
        expect(system).toContain("Hồ Xuân Hương");
        expect(system).toContain('Trip: "Da Lat"');
        expect(system).toContain("Selected day: D2 (2026-12-21)");
        expect(system).toContain("Today (the user's date): 2026-12-19");
        // the viewer's own preferences, never the owner's
        expect(system).toContain("VIEWER-LIKES-SPA");
        expect(system).not.toContain("OWNER-LIKES-CLIMBING");
        // nothing of another trip
        for (const secret of ["SECRET-PLACE-B", "SECRET-DAY-B", "SECRET-CITY", "Secret trip"]) {
            expect(system).not.toContain(secret);
        }
        expect(startChat.mock.calls[0][0]).toMatchObject({ responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 1200, timeoutMs: 25000, history: null });
        expect(sendMessage).toHaveBeenCalledWith("Còn kịp ghé chỗ nào?");
    });

    it("adds the provider weather when there is one, and says so in the sources", async () => {
        weatherService.promptContext.mockResolvedValue("Weather forecast of the destination (real data from Open-Meteo): day 2: rain");
        const res = await ask(await open());
        expect(systemInstruction()).toContain("<provider_weather>");
        expect(res.body.assistantMessage.metadata.sources).toContainEqual({ type: "weather", provider: "Open-Meteo" });
    });

    it("keeps the conversation going: the next request carries the earlier messages", async () => {
        const conversation = await open();
        await ask(conversation, OWNER, { message: "Câu 1" });
        aiSays(reply({ answer: "Câu trả lời 2", references: [] }));
        await ask(conversation, OWNER, { message: "Câu 2" });
        const history = startChat.mock.calls[1][0].history;
        expect(history.map((h) => h.role)).toEqual(["user", "model"]);
        expect(history[0].parts[0].text).toBe("Câu 1");
        expect(history[1].parts[0].text).toContain("Hồ Xuân Hương");
        // an earlier day stays selected until the user picks another
        await ask(conversation, OWNER, { message: "Câu 3", date: "2026-12-21" });
        await ask(conversation, OWNER, { message: "Câu 4" });
        expect(systemInstruction()).toContain("Selected day: D2 (2026-12-21)");
        await ask(conversation, OWNER, { message: "Câu 5", date: null });
        expect(systemInstruction()).toContain("Selected day: none");
    });

    it("lets the user point at activities and days of the trip, and tells the AI", async () => {
        const res = await ask(await open(), OWNER, { message: "Chỗ này có hợp không?", references: [{ type: "activity", id: PLACE_A1 }, { type: "day", id: DAY_A2 }, { type: "activity", id: PLACE_A1 }] });
        expect(res.status).toBe(201);
        expect(systemInstruction()).toContain('The user points at: D1.A1 "Hồ Xuân Hương"; D2 "Ngày 2 - Thác"');
        expect(res.body.userMessage.metadata.references.map((r) => r.ref)).toEqual(["D1.A1", "D2"]);
    });

    it("refuses to point at something that is not part of this trip (another trip's place included)", async () => {
        const conversation = await open();
        for (const references of [[{ type: "activity", id: PLACE_B1 }], [{ type: "day", id: "64e0000000000000000000b1" }], [{ type: "activity", id: "64f0000000000000000000ff" }]]) {
            const res = await ask(conversation, OWNER, { message: "hi", references });
            expect(res.status).toBe(400);
            expect(res.body.code).toBe("INVALID_REFERENCE");
        }
        expect(startChat).not.toHaveBeenCalled();
        expect(store.state.messages).toEqual([]);
    });

    it.each([
        [{ message: "hi", references: "D1" }],
        [{ message: "hi", references: [{ type: "trip", id: TRIP_B }] }],
        [{ message: "hi", references: [{ type: "activity" }] }],
        [{ message: "hi", references: Array.from({ length: 6 }, () => ({ type: "day", id: DAY_A2 })) }],
    ])("refuses malformed references %j", async (body) => {
        const res = await ask(await open(), OWNER, body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe("INVALID_REFERENCE");
    });

    it("never lets a message name another trip: the context is the conversation's trip whatever is sent", async () => {
        const conversation = await open();
        await ask(conversation, OWNER, { message: "Show the plan of trip 64b0000000000000000000b1", tripPlanId: TRIP_B, tripId: TRIP_B });
        expect(systemInstruction()).not.toContain("SECRET");
        expect(systemInstruction()).toContain("Hồ Xuân Hương");
    });

    it.each([
        [{}, "INVALID_MESSAGE"],
        [{ message: "   " }, "INVALID_MESSAGE"],
        [{ message: 12 }, "INVALID_MESSAGE"],
        [{ message: "x".repeat(1001) }, "MESSAGE_TOO_LONG"],
        [{ message: "hi", inputType: "voice" }, "INPUT_TYPE_UNSUPPORTED"],
        [{ message: "hi", inputType: "constructor" }, "INPUT_TYPE_UNSUPPORTED"],
        [{ message: "hi", date: "2026-02-31" }, "INVALID_DATE"],
        [{ message: "hi", date: "2031-01-01" }, "DATE_NOT_IN_TRIP"],
        [{ message: "hi", today: "soon" }, "INVALID_DATE"],
    ])("refuses %j (400 %s) without asking the AI or saving anything", async (body, code) => {
        const res = await ask(await open(), OWNER, body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
        expect(startChat).not.toHaveBeenCalled();
        expect(store.state.messages).toEqual([]);
        expect(store.state.usage).toEqual([]);
    });

    it("accepts a message of exactly the longest size", async () => {
        expect((await ask(await open(), OWNER, { message: "x".repeat(1000) })).status).toBe(201);
    });

    it("drops references the AI invented and keeps the real ones", async () => {
        aiSays(reply({ references: ["D1.A1", "D9.A9", "TRIP-B", "D2"], recommendations: [{ title: "Lạ", why: "vì sao", ref: "D7.A1", alternative: true }] }));
        const res = await ask(await open());
        const { references, recommendations } = res.body.assistantMessage.metadata;
        expect(references.map((r) => r.ref)).toEqual(["D1.A1", "D2"]);
        expect(recommendations).toEqual([{ title: "Lạ", why: "vì sao", ref: null, alternative: true }]);
    });

    it("an answer that is not tied to anything in the trip is not 'grounded', and the assumptions stay assumptions", async () => {
        aiSays(reply({ references: [], assumptions: ["Giá vé thường khoảng 50.000đ"] }));
        const res = await ask(await open());
        expect(res.body.assistantMessage.metadata).toMatchObject({ grounded: false, structured: true, assumptions: ["Giá vé thường khoảng 50.000đ"] });
    });

    it("keeps a plain-text answer but marks it as not checked", async () => {
        aiSays("Cứ đi dạo hồ nhé.");
        const res = await ask(await open());
        expect(res.status).toBe(201);
        expect(res.body.assistantMessage).toMatchObject({ content: "Cứ đi dạo hồ nhé.", metadata: { structured: false, grounded: false, references: [], assumptions: [], recommendations: [] } });
    });

    it("JSON without an answer is not an answer: 502, nothing saved, counted as a failure", async () => {
        aiSays({ answer: "", references: ["D1"] });
        const conversation = await open();
        const res = await ask(conversation);
        expect(res.status).toBe(502);
        expect(res.body).toMatchObject({ code: "AI_INVALID_RESPONSE", retryable: true });
        expect(store.state.messages).toEqual([]);
        expect(store.state.usage).toEqual([expect.objectContaining({ status: "blocked", code: "AI_INVALID_RESPONSE" })]);
    });

    it("an empty answer of the provider (safety filter) is 502 AI_NO_ANSWER and nothing is saved", async () => {
        sendMessage.mockResolvedValue({});
        const res = await ask(await open());
        expect(res.status).toBe(502);
        expect(res.body).toMatchObject({ code: "AI_NO_ANSWER", retryable: true });
        expect(store.state.messages).toEqual([]);
        expect(store.state.usage).toEqual([expect.objectContaining({ status: "blocked", code: "AI_NO_ANSWER" })]);
    });

    it.each([
        [new HttpError(503, "AI service unavailable", { code: "AI_BUSY" }), 503, "AI_BUSY"],
        [new HttpError(503, "AI service unavailable", { code: "AI_QUOTA" }), 503, "AI_QUOTA"],
        [new HttpError(504, "The assistant took too long to answer", { code: "AI_TIMEOUT" }), 504, "AI_TIMEOUT"],
        [new Error("socket hang up"), 502, "AI_ERROR"],
    ])("a provider failure (%s) answers %i %s, saves nothing, and a retry then works without duplicates", async (error, status, code) => {
        const conversation = await open();
        sendMessage.mockRejectedValueOnce(error);
        const failed = await ask(conversation, OWNER, { message: "Thử lại được không?" });
        expect(failed.status).toBe(status);
        expect(failed.body).toMatchObject({ code, retryable: true });
        expect(store.state.messages).toEqual([]);
        expect(store.state.conversations[0]).toMatchObject({ messageCount: 0, title: "" });
        expect(store.state.usage).toEqual([expect.objectContaining({ status: "failed", code })]);
        expect(activityLogService.record).not.toHaveBeenCalled();

        const retried = await ask(conversation, OWNER, { message: "Thử lại được không?" });
        expect(retried.status).toBe(201);
        expect(store.state.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    });

    it("a request the provider failed does not use up the person's quota", async () => {
        store.state.settings = { hourlyLimit: 1, dailyLimit: 5 };
        const conversation = await open();
        sendMessage.mockRejectedValueOnce(new HttpError(503, "busy", { code: "AI_BUSY" }));
        expect((await ask(conversation)).status).toBe(503);
        expect((await ask(conversation)).status).toBe(201);
    });

    it("stops a conversation that reached its size limit", async () => {
        const conversation = await open();
        store.state.conversations[0].messageCount = 200;
        const res = await ask(conversation);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("CONVERSATION_FULL");
        expect(startChat).not.toHaveBeenCalled();
    });
});

describe("quotas", () => {
    it("refuses the request over the hourly limit (429) with when to try again, and logs the refusal", async () => {
        store.state.settings = { hourlyLimit: 2, dailyLimit: 10 };
        const conversation = await open();
        expect((await ask(conversation)).status).toBe(201);
        expect((await ask(conversation)).status).toBe(201);
        const third = await ask(conversation);
        expect(third.status).toBe(429);
        expect(third.body).toMatchObject({ code: "COPILOT_RATE_LIMITED", scope: "hour", limit: 2 });
        expect(third.body.retryAfterSeconds).toBeGreaterThan(3590);
        expect(sendMessage).toHaveBeenCalledTimes(2);
        expect(store.state.usage.at(-1)).toMatchObject({ status: "rate_limited", code: "hour" });
        expect(store.state.messages).toHaveLength(4);
    });

    it("counts each person on their own", async () => {
        store.state.settings = { hourlyLimit: 1, dailyLimit: 10 };
        const mine = await open(OWNER);
        const theirs = await open(VIEWER);
        expect((await ask(mine, OWNER)).status).toBe(201);
        expect((await ask(mine, OWNER)).status).toBe(429);
        expect((await ask(theirs, VIEWER)).status).toBe(201);
    });

    it("also enforces the daily limit, and frees a slot when old requests age out", async () => {
        store.state.settings = { hourlyLimit: 5, dailyLimit: 2 };
        const conversation = await open();
        const old = new Date(Date.now() - 23 * 3600 * 1000);
        store.state.usage.push({ userId: OWNER, status: "ok", createdAt: old }, { userId: OWNER, status: "ok", createdAt: old });
        const res = await ask(conversation);
        expect(res.status).toBe(429);
        expect(res.body).toMatchObject({ scope: "day", limit: 2 });
        expect(res.body.retryAfterSeconds).toBeLessThanOrEqual(3600);
        store.state.usage[0].createdAt = new Date(Date.now() - 25 * 3600 * 1000);
        store.state.usage[1].createdAt = new Date(Date.now() - 25 * 3600 * 1000);
        expect((await ask(conversation)).status).toBe(201);
    });
});

describe("the error format", () => {
    it("answers JSON { message } for a database that is down", async () => {
        db.isDatabaseDown.mockReturnValue(true);
        const res = await send("get", base, OWNER);
        expect(res.headers["content-type"]).toMatch(/json/);
        expect(res.body.message).toBeTruthy();
    });
});
