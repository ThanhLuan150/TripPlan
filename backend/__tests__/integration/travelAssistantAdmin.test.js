// AI-008: HTTP-level tests of the admin side of the Live Travel Copilot: only admins, counts only (never a
// conversation, a message or a trip), the settings an admin may change (quotas, switch, timeout, model) and that they
// really apply to the users' requests.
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
vi.mock("../../src/repositories/adminRepository.js", () => ({ default: { findUsersByIds: vi.fn() } }));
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
const { default: adminRepository } = await import("../../src/repositories/adminRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripDayRepository } = await import("../../src/repositories/tripDayRepository.js");
const { default: challengeRepository } = await import("../../src/repositories/challengeRepository.js");
const { default: conversationRepository } = await import("../../src/repositories/travelConversationRepository.js");
const { default: messageRepository } = await import("../../src/repositories/travelMessageRepository.js");
const { default: usageRepository } = await import("../../src/repositories/travelAssistantUsageRepository.js");
const { default: settingsRepository } = await import("../../src/repositories/travelAssistantSettingsRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER = "64b000000000000000000001";
const ADMIN = "64b0000000000000000000a1";
const TRIP = "64b0000000000000000000c1";
const account = (id) => ({ _id: id, username: id === ADMIN ? "root" : "bob", fullname: id === ADMIN ? "Root" : "Bob", isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const store = createTravelStore({ conversationRepo: conversationRepository, messageRepo: messageRepository, usageRepo: usageRepository, settingsRepo: settingsRepository });
const sendMessage = vi.fn();
const admin = (method, path, body) => {
    const r = request(app)[method](path).set("Authorization", auth(ADMIN));
    return body === undefined ? r : r.send(body);
};

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    userRepository.findById.mockImplementation(async (id) => account(id));
    adminRepository.findUsersByIds.mockResolvedValue([{ _id: USER, fullname: "Bob", username: "bob" }]);
    usageRepository.countByStatus.mockResolvedValue([
        { _id: "ok", count: 90, latency: 180000, timed: 90 },
        { _id: "failed", count: 8, latency: 80000, timed: 8 },
        { _id: "blocked", count: 2, latency: 2000, timed: 2 },
        { _id: "rate_limited", count: 5, latency: 0, timed: 0 },
    ]);
    usageRepository.countByDay.mockResolvedValue([]);
    usageRepository.countFailures.mockResolvedValue([{ _id: "AI_TIMEOUT", count: 6 }, { _id: "AI_BUSY", count: 4 }]);
    usageRepository.topUsers.mockResolvedValue([{ _id: USER, requests: 40 }]);
    usageRepository.distinctUsers.mockResolvedValue([USER, ADMIN]);
});

describe("GET /admin/travel-assistant", () => {
    it("needs a token and the admin role (nothing is counted for a normal user)", async () => {
        await request(app).get("/admin/travel-assistant").expect(401);
        await request(app).get("/admin/travel-assistant").set("Authorization", auth(USER)).expect(403);
        expect(usageRepository.countByStatus).not.toHaveBeenCalled();
    });

    it("answers how the service is set up, how much it is used and how often it fails: counts only", async () => {
        store.state.conversations.push({ _id: "c1", userId: USER, title: "PRIVATE-TITLE" });
        store.state.messages.push({ _id: "m1", conversationId: "c1", content: "PRIVATE-QUESTION" });
        const res = await admin("get", "/admin/travel-assistant");
        expect(res.status).toBe(200);
        expect(res.body.settings).toMatchObject({ enabled: true, hourlyLimit: 30, dailyLimit: 150, timeoutSeconds: 25, preferredModel: "" });
        expect(res.body.provider).toEqual({ name: "Google Gemini", configured: true, models: ["model-a", "model-b", "model-c"] });
        expect(res.body.stats).toEqual({
            conversations: 1,
            messages: 1,
            activeUsers: 2,
            requests: { total: 105, ok: 90, failed: 10, rateLimited: 5 },
            failureRate: 0.1,
            avgLatencyMs: 2000,
        });
        expect(res.body.failures).toEqual([{ code: "AI_TIMEOUT", count: 6 }, { code: "AI_BUSY", count: 4 }]);
        expect(res.body.topUsers).toEqual([{ id: USER, name: "Bob", requests: 40 }]);
        expect(res.body.daily).toHaveLength(14);
        expect(res.body.bounds.hourlyLimit).toEqual([1, 1000]);
        // private content and secrets never appear
        const text = JSON.stringify(res.body);
        for (const secret of ["PRIVATE-TITLE", "PRIVATE-QUESTION", "test-gemini-key"]) {
            expect(text).not.toContain(secret);
        }
    });

    it("takes a period of 7, 14 or 30 days; anything else is 400", async () => {
        expect((await admin("get", "/admin/travel-assistant?days=30")).body.daily).toHaveLength(30);
        expect((await admin("get", "/admin/travel-assistant?days=7")).body.period.days).toBe(7);
        const bad = await admin("get", "/admin/travel-assistant?days=5");
        expect(bad.status).toBe(400);
        expect(bad.body.code).toBe("INVALID_PERIOD");
    });
});

describe("PUT /admin/travel-assistant/settings", () => {
    const put = (body) => admin("put", "/admin/travel-assistant/settings", body);

    it("needs a token and the admin role, and changes nothing otherwise", async () => {
        await request(app).put("/admin/travel-assistant/settings").send({ enabled: false }).expect(401);
        await request(app).put("/admin/travel-assistant/settings").set("Authorization", auth(USER)).send({ enabled: false }).expect(403);
        expect(settingsRepository.save).not.toHaveBeenCalled();
    });

    it("saves the quota, timeout and model, logs it, and returns the new settings", async () => {
        const res = await put({ hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 15, preferredModel: "model-b" });
        expect(res.status).toBe(200);
        expect(res.body.settings).toMatchObject({ enabled: true, hourlyLimit: 10, dailyLimit: 40, timeoutSeconds: 15, preferredModel: "model-b", updatedBy: "root" });
        expect(activityLogService.record).toHaveBeenCalledWith(
            expect.objectContaining({ action: "updateTravelAssistant", target: "hourlyLimit=10, dailyLimit=40, timeoutSeconds=15, preferredModel=model-b", level: "info" }),
        );
        expect((await admin("get", "/admin/travel-assistant")).body.settings.hourlyLimit).toBe(10);
    });

    it("switching it off is logged as a warning, and sends back to the default model with an empty name", async () => {
        await put({ preferredModel: "model-c" });
        const res = await put({ enabled: false, preferredModel: "" });
        expect(res.body.settings).toMatchObject({ enabled: false, preferredModel: "" });
        expect(activityLogService.record).toHaveBeenLastCalledWith(expect.objectContaining({ target: "enabled=false, preferredModel=default", level: "warning" }));
    });

    it("says so, and logs nothing, when nothing changes", async () => {
        const res = await put({ hourlyLimit: 30, enabled: true });
        expect(res.status).toBe(200);
        expect(res.body.message).toBe("Settings unchanged");
        expect(settingsRepository.save).not.toHaveBeenCalled();
        expect(activityLogService.record).not.toHaveBeenCalled();
    });

    it.each([
        [{}, "NO_SETTINGS"],
        [[], "INVALID_BODY"],
        [{ enabled: "yes" }, "INVALID_SETTINGS"],
        [{ hourlyLimit: 0 }, "INVALID_SETTINGS"],
        [{ hourlyLimit: 1001 }, "INVALID_SETTINGS"],
        [{ hourlyLimit: 2.5 }, "INVALID_SETTINGS"],
        [{ dailyLimit: "10" }, "INVALID_SETTINGS"],
        [{ timeoutSeconds: 4 }, "INVALID_SETTINGS"],
        [{ timeoutSeconds: 61 }, "INVALID_SETTINGS"],
        [{ preferredModel: "gpt-9" }, "INVALID_MODEL"],
        [{ preferredModel: 7 }, "INVALID_MODEL"],
        [{ hourlyLimit: 50, dailyLimit: 10 }, "INVALID_LIMITS"],
        [{ dailyLimit: 5 }, "INVALID_LIMITS"],
    ])("refuses %j (400 %s) and saves nothing", async (body, code) => {
        const res = await put(body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
        expect(settingsRepository.save).not.toHaveBeenCalled();
    });
});

describe("what an admin sets applies to the users", () => {
    const tripOf = { _id: TRIP, userId: USER, nameTrip: "Hue", location: "Huế", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-20T00:00:00.000Z", status: "active" };
    const user = (method, path, body) => {
        const r = request(app)[method](path).set("Authorization", auth(USER));
        return body === undefined ? r : r.send(body);
    };

    beforeEach(() => {
        tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP && userId === USER ? tripOf : null));
        tripMemberRepository.findOne.mockResolvedValue(null);
        tripDayRepository.findByTripId.mockResolvedValue([{ _id: "64e0000000000000000000c1", day: 1, date: "2026-12-20T00:00:00.000Z", title: "Ngày 1" }]);
        challengeRepository.findByTripDayId.mockResolvedValue([{ _id: "64f0000000000000000000c1", nameLocation: "Đại Nội", challengeSummary: "Tham quan", location: "Huế" }]);
        startChat.mockReturnValue({ sendMessage });
        sendMessage.mockResolvedValue({ text: JSON.stringify({ answer: "Ok", recommendations: [], references: ["D1.A1"], assumptions: [] }) });
        getResponseText.mockImplementation((result) => result?.text ?? null);
    });

    it("the quota, the timeout and the model chosen by the admin reach the AI request", async () => {
        await admin("put", "/admin/travel-assistant/settings", { hourlyLimit: 1, dailyLimit: 3, timeoutSeconds: 9, preferredModel: "model-c" });
        const conversation = (await user("post", "/travel-assistant/conversations", { tripPlanId: TRIP })).body.conversation;
        expect((await user("post", `/travel-assistant/conversations/${conversation.id}/messages`, { message: "Xin chào" })).status).toBe(201);
        expect(startChat.mock.calls[0][0]).toMatchObject({ timeoutMs: 9000, preferredModel: "model-c" });
        const second = await user("post", `/travel-assistant/conversations/${conversation.id}/messages`, { message: "Nữa" });
        expect(second.status).toBe(429);
        expect(second.body).toMatchObject({ code: "COPILOT_RATE_LIMITED", limit: 1 });
    });

    it("switching it off stops new conversations and messages for everybody, admins included", async () => {
        await admin("put", "/admin/travel-assistant/settings", { enabled: false });
        const res = await user("post", "/travel-assistant/conversations", { tripPlanId: TRIP });
        expect(res.status).toBe(503);
        expect(res.body.code).toBe("COPILOT_DISABLED");
        await admin("put", "/admin/travel-assistant/settings", { enabled: true });
        expect((await user("post", "/travel-assistant/conversations", { tripPlanId: TRIP })).status).toBe(201);
    });

    it("an admin cannot read a user's conversation (404) even though they can see the usage numbers", async () => {
        const conversation = (await user("post", "/travel-assistant/conversations", { tripPlanId: TRIP })).body.conversation;
        await user("post", `/travel-assistant/conversations/${conversation.id}/messages`, { message: "Riêng tư" });
        expect((await admin("get", `/travel-assistant/conversations/${conversation.id}`)).status).toBe(404);
        expect((await admin("get", "/travel-assistant/conversations")).body.conversations).toEqual([]);
    });
});
