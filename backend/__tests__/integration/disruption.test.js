// AI-009 AI Travel Disruption Recovery: HTTP-level tests of the whole lifecycle (report, analyse, options, apply,
// undo): who may do what, that the AI's scenarios are checked against the stored itinerary, that nothing changes
// without confirmation and that an undo gives back the original. Repositories are an in-memory store and the AI is a
// fake, so the real routes, access checks and services run.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, createDisruptionStore, DAY1, DAY2, DAY3, EDITOR, FALLS, LAKE, MARKET, OWNER, SHOP, STRANGER, TRIP, VIEWER } from "../helpers/disruptionStore.js";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { findOwnedById: vi.fn(), findById: vi.fn() } }));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn(), restore: vi.fn(), deleteByIds: vi.fn() } }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: { findByChallengeIds: vi.fn(), deleteByChallengeIds: vi.fn(), insertRows: vi.fn() } }));
vi.mock("../../src/repositories/travelDisruptionRepository.js", () => ({ default: { create: vi.fn(), findById: vi.fn(), listByTrip: vi.fn(), countByTrip: vi.fn(), update: vi.fn(), claim: vi.fn(), countByCategory: vi.fn(), countByStatus: vi.fn() } }));
vi.mock("../../src/repositories/recoverySuggestionRepository.js", () => ({ default: { createMany: vi.fn(), listByDisruption: vi.fn(), setStatus: vi.fn(), removeProposed: vi.fn() } }));
vi.mock("../../src/repositories/recoveryHistoryRepository.js", () => ({ default: { create: vi.fn(), update: vi.fn(), remove: vi.fn(), listByDisruption: vi.fn() } }));
vi.mock("../../src/repositories/disruptionAssistantRepository.js", () => ({ default: { getSettings: vi.fn(), saveSettings: vi.fn(), recordUsage: vi.fn(), latestOkSince: vi.fn(), countUsage: vi.fn(), countByDay: vi.fn(), countFailures: vi.fn(), distinctUsers: vi.fn() } }));
vi.mock("../../src/repositories/tripChangeRepository.js", () => ({ default: { create: vi.fn() } }));
vi.mock("../../src/repositories/imageRepository.js", () => ({ default: { findById: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/services/weatherService.js", () => ({ default: { promptContext: vi.fn() } }));
vi.mock("../../src/utils/geocode.js", () => ({ getLocationFromNameLocation: vi.fn(), getPlaceCoordinates: vi.fn() }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const repo = async (name) => (await import(`../../src/repositories/${name}.js`)).default;
const mocks = {
    user: await repo("userRepository"),
    tripPlan: await repo("tripPlanRepository"),
    tripMember: await repo("tripMemberRepository"),
    tripDay: await repo("tripDayRepository"),
    challenge: await repo("challengeRepository"),
    progress: await repo("challengeProgressRepository"),
    disruption: await repo("travelDisruptionRepository"),
    suggestion: await repo("recoverySuggestionRepository"),
    history: await repo("recoveryHistoryRepository"),
    assistant: await repo("disruptionAssistantRepository"),
    tripChange: await repo("tripChangeRepository"),
};
const imageRepository = await repo("imageRepository");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { getLocationFromNameLocation } = await import("../../src/utils/geocode.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const store = createDisruptionStore();
const sendMessage = vi.fn();
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", `Bearer ${generateAccessToken({ _id: who })}`);
    return body === undefined ? r : r.send(body);
};
const aiSays = (value) => sendMessage.mockResolvedValue({ text: typeof value === "string" ? value : JSON.stringify(value) });

// D1.A1 lake, D1.A2 night market, D2.A1 falls, D3.A1 market
const ANALYSIS = {
    summary: "Chuyến bay trễ nên buổi tối ngày 1 bị ảnh hưởng.",
    affected: [{ ref: "D1.A2", impact: "blocked", explanation: "Đến nơi sau khi chợ đóng." }, { ref: "D9.A9", impact: "blocked", explanation: "không tồn tại" }],
    dependencies: [{ from: "D1.A1", to: "D1.A2", reason: "Đi bộ từ hồ sang chợ" }],
    conflicts: ["Lịch tối quá dày"],
    remainingTime: "Còn khoảng 2 ngày",
    verify: ["Giờ bay mới với hãng"],
};
const scenario = (type, changes, extra = {}) => ({ scenario: type, title: `Phương án ${type}`, impactSummary: `Tóm tắt ${type}`, changes, timeImpactMinutes: 60, pros: ["Ưu"], cons: ["Nhược"], verify: ["Giờ mở cửa"], ...extra });
const OPTIONS = {
    scenarios: [
        scenario("minor_adjust", [{ type: "reorder", day: "D1", order: ["D1.A2", "D1.A1"] }]),
        scenario("replace", [{ type: "replace", ref: "D1.A2", name: "Quảng trường Lâm Viên", province: "Lâm Đồng", summary: "Đi dạo buổi tối", points: 500 }]),
        scenario("move", [{ type: "move", ref: "D1.A2", toDay: "D2" }]),
        scenario("skip", [{ type: "skip", ref: "D1.A2" }]),
    ],
};
const REPORT = { category: "flight", description: "Chuyến bay trễ 4 tiếng", affectedActivityIds: [MARKET], expectedDelayMinutes: 240 };

const report = (who = OWNER, body = REPORT) => send("post", `/trips/${TRIP}/disruptions`, who, body);
const reported = async () => (await report()).body.disruption.id;
const analyze = (id, who = OWNER) => send("post", `/disruptions/${id}/analyze`, who);
const options = (id, who = OWNER) => send("post", `/disruptions/${id}/recovery-options`, who);
const ready = async () => {
    const id = await reported();
    aiSays(ANALYSIS);
    await analyze(id);
    aiSays(OPTIONS);
    const res = await options(id);
    const by = Object.fromEntries(res.body.suggestions.map((s) => [s.scenario, s]));
    return { id, by, res };
};
const apply = (id, suggestionId, who = OWNER, body = { suggestionId, confirm: true }) => send("post", `/disruptions/${id}/apply`, who, body);
const undo = (id, who = OWNER, body = { confirm: true }) => send("post", `/disruptions/${id}/undo`, who, body);
const itinerary = () => [DAY1, DAY2, DAY3].map((day) => store.state.places.filter((p) => p.tripDayId === day).sort((a, b) => a.order - b.order).map((p) => p.nameLocation));
const ORIGINAL = [["Hồ Xuân Hương", "Chợ đêm"], ["Thác Datanla"], ["Chợ Đà Lạt"]];

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install(mocks);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    mocks.user.findById.mockImplementation(async (id) => account(id));
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    getLocationFromNameLocation.mockResolvedValue({ location: "Quảng trường, Đà Lạt", latitude: "11.94", longitude: "108.44" });
    aiSays(ANALYSIS);
});

describe("access", () => {
    it("needs sign-in", async () => {
        expect((await report(null)).status).toBe(401);
        expect((await send("get", `/disruptions/64d000000000000000000001`, null)).status).toBe(401);
    });

    it("hides the trip and its disruptions from a stranger and an admin", async () => {
        const id = await reported();
        for (const who of [STRANGER, ADMIN]) {
            expect((await report(who)).status).toBe(404);
            expect((await send("get", `/trips/${TRIP}/disruptions`, who)).status).toBe(404);
            expect((await send("get", `/disruptions/${id}`, who)).status).toBe(404);
            expect((await analyze(id, who)).status).toBe(404);
        }
        expect((await send("get", "/disruptions/not-an-id", OWNER)).status).toBe(404);
    });

    it("lets a view member read but not report, analyse, apply or undo", async () => {
        const { id, by } = await ready();
        const read = await send("get", `/disruptions/${id}`, VIEWER);
        expect(read.status).toBe(200);
        expect(read.body.canEdit).toBe(false);
        const listed = await send("get", `/trips/${TRIP}/disruptions`, VIEWER);
        expect(listed.body.canEdit).toBe(false);
        expect(listed.body.disruptions[0]).not.toHaveProperty("analysis");
        for (const call of [report(VIEWER), analyze(id, VIEWER), options(id, VIEWER), apply(id, by.skip.id, VIEWER), undo(id, VIEWER)]) {
            const res = await call;
            expect(res.status).toBe(403);
            expect(res.body.code).toBe("VIEW_ONLY");
        }
    });

    it("lets an edit member work on it", async () => {
        const res = await report(EDITOR);
        expect(res.status).toBe(201);
        expect((await analyze(res.body.disruption.id, EDITOR)).status).toBe(200);
    });
});

describe("report", () => {
    it("stores a user reported event and takes its day from the affected activity", async () => {
        const res = await report();
        expect(res.status).toBe(201);
        expect(res.body.disruption).toMatchObject({ category: "flight", status: "reported", source: "user_reported", date: "2026-12-20", expectedDelayMinutes: 240, affectedActivityIds: [MARKET] });
        expect(itinerary()).toEqual(ORIGINAL);
    });

    it("keeps the custom category of 'other' and no day when nothing points at one", async () => {
        const res = await report(OWNER, { category: "other", customCategory: "Đau chân", description: "Không đi bộ nhiều được", date: null });
        expect(res.body.disruption).toMatchObject({ customCategory: "Đau chân", date: null, affectedActivityIds: [] });
        const dated = await report(OWNER, { category: "personal", description: "Mệt", date: "2026-12-21" });
        expect(dated.body.disruption.date).toBe("2026-12-21");
    });

    it.each([
        [{ category: "nope" }, "INVALID_CATEGORY"],
        [{ description: "  " }, "INVALID_DESCRIPTION"],
        [{ description: "a".repeat(1001) }, "INVALID_DESCRIPTION"],
        [{ category: "other", customCategory: "a".repeat(61) }, "INVALID_CATEGORY"],
        [{ affectedActivityIds: ["64f0000000000000000000ff"] }, "INVALID_ACTIVITY"],
        [{ affectedActivityIds: "x" }, "INVALID_ACTIVITY"],
        [{ date: "2026-12-30" }, "DATE_NOT_IN_TRIP"],
        [{ expectedDelayMinutes: -1 }, "INVALID_DELAY"],
        [{ expectedDelayMinutes: 1.5 }, "INVALID_DELAY"],
        [{ attachments: ["https://evil.example/x.png"] }, "INVALID_ATTACHMENT"],
        [{ attachments: "x" }, "INVALID_ATTACHMENT"],
    ])("refuses %j", async (change, code) => {
        const res = await report(OWNER, { ...REPORT, ...change });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
        expect(store.state.disruptions).toEqual([]);
    });

    it("accepts only images the reporter uploaded", async () => {
        const url = "http://localhost/files/64a000000000000000000001";
        imageRepository.findById.mockResolvedValue({ metadata: { userId: OTHER_USER } });
        expect((await report(OWNER, { ...REPORT, attachments: [url] })).body.code).toBe("INVALID_ATTACHMENT");
        imageRepository.findById.mockResolvedValue({ metadata: { userId: OWNER } });
        const res = await report(OWNER, { ...REPORT, attachments: [url] });
        expect(res.body.disruption.attachments[0]).toMatch(/\/files\/64a000000000000000000001$/);
    });

    it("keeps at most 50 reports per trip", async () => {
        mocks.disruption.countByTrip.mockResolvedValue(50);
        const res = await report();
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("DISRUPTION_LIMIT");
    });
});
const OTHER_USER = STRANGER;

describe("impact analysis", () => {
    it("lists the affected places from the itinerary, what follows them and the days left, and changes nothing", async () => {
        const id = await reported();
        const res = await analyze(id);
        expect(res.status).toBe(200);
        const { analysis, status } = res.body.disruption;
        expect(status).toBe("analyzed");
        expect(analysis.affected).toEqual([expect.objectContaining({ activityId: MARKET, name: "Chợ đêm", impact: "blocked", day: 1, completed: false })]);
        expect(analysis.dependencies).toEqual([{ from: "Hồ Xuân Hương", to: "Chợ đêm", reason: "Đi bộ từ hồ sang chợ" }]);
        expect(analysis).toMatchObject({ remainingDays: 3, subsequent: [], conflicts: ["Lịch tối quá dày"], verify: ["Giờ bay mới với hãng"] });
        expect(itinerary()).toEqual(ORIGINAL);
        const prompt = sendMessage.mock.calls[0][0];
        expect(prompt).toContain("D1.A2");
        expect(prompt).toContain('"expectedDelayMinutes":240');
        expect(startChat.mock.calls[0][0]).toMatchObject({ responseMimeType: "application/json", timeoutMs: 40000 });
        expect(startChat.mock.calls[0][0].systemInstruction).toContain("cannot book");
    });

    it("keeps the chosen place when the AI forgets it, and reports what comes after it", async () => {
        const res = await report(OWNER, { ...REPORT, affectedActivityIds: [LAKE] });
        aiSays({ summary: "Bị ảnh hưởng.", affected: [] });
        const { analysis } = (await analyze(res.body.disruption.id)).body.disruption;
        expect(analysis.affected).toEqual([expect.objectContaining({ activityId: LAKE, impact: "at_risk" })]);
        expect(analysis.subsequent).toEqual([expect.objectContaining({ name: "Chợ đêm" })]);
    });

    it.each([["not json"], [{}], [{ summary: "Chuyến bay của bạn đã được đặt lại." }]])("refuses an unusable answer %j", async (answer) => {
        const id = await reported();
        aiSays(answer);
        const res = await analyze(id);
        expect(res.status).toBe(502);
        expect(res.body.code).toBe("AI_INVALID_RESPONSE");
        expect(store.state.usage.at(-1)).toMatchObject({ kind: "analysis", status: "blocked", code: "AI_INVALID_RESPONSE" });
    });

    it("reports a provider failure and counts it for the admin", async () => {
        const id = await reported();
        sendMessage.mockRejectedValue(new HttpError(503, "AI service unavailable", { code: "AI_TIMEOUT" }));
        const res = await analyze(id);
        expect(res.status).toBe(503);
        expect(res.body.code).toBe("AI_TIMEOUT");
        expect(store.state.usage).toEqual([expect.objectContaining({ status: "failed", code: "AI_TIMEOUT" })]);
    });

    it("is switched off and limited by the admin's settings", async () => {
        const id = await reported();
        store.state.settings = { enabled: false };
        expect((await analyze(id)).body.code).toBe("DISRUPTION_DISABLED");
        store.state.settings = { hourlyLimit: 1, dailyLimit: 5 };
        expect((await analyze(id)).status).toBe(200);
        const res = await analyze(id);
        expect(res.status).toBe(429);
        expect(res.body).toMatchObject({ code: "DISRUPTION_RATE_LIMITED", scope: "hour", limit: 1 });
        expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
    });
});

describe("recovery options", () => {
    it("needs an analysis first", async () => {
        const res = await options(await reported());
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("NOT_ANALYZED");
    });

    it("offers each kind with a preview, no invented cost, and changes nothing", async () => {
        const { res, by } = await ready();
        expect(res.status).toBe(200);
        expect(res.body.disruption.status).toBe("options_ready");
        expect(Object.keys(by).sort()).toEqual(["minor_adjust", "move", "replace", "skip"]);
        expect(by.move).toMatchObject({ applicable: true, stale: false, additionalCost: null, timeImpactMinutes: 60, pros: ["Ưu"], cons: ["Nhược"], verify: ["Giờ mở cửa"] });
        expect(by.move.preview.map((d) => d.after.map((a) => a.name))).toEqual([["Hồ Xuân Hương"], ["Thác Datanla", "Chợ đêm"]]);
        expect(by.move.preview[1].after[1].change).toBe("moved_in");
        expect(by.replace.proposedChanges[0].replacement.points).toBe(100);
        expect(by.replace.proposedChanges[0]).toMatchObject({ day: expect.any(Number) });
        expect(by.move.proposedChanges[0]).toMatchObject({ day: expect.any(Number), toDay: expect.any(Number) });
        expect(by.replace.preview[0].after[1]).toMatchObject({ name: "Quảng trường Lâm Viên", change: "replaced" });
        expect(itinerary()).toEqual(ORIGINAL);
    });

    it("drops scenarios that cannot be done on this itinerary", async () => {
        store.state.progress.find((p) => p.chaId === LAKE).completed = true;
        const id = await reported();
        await analyze(id);
        aiSays({
            scenarios: [
                scenario("skip", [{ type: "skip", ref: "D1.A1" }]), // completed
                scenario("move", [{ type: "move", ref: "D1.A2", toDay: "D1" }]), // same day
                scenario("replace", [{ type: "replace", ref: "D1.A2", name: "Thác Datanla", summary: "trùng" }]), // duplicate place
                scenario("minor_adjust", []),
                scenario("teleport", []),
                scenario("minor_adjust", [{ type: "skip", ref: "D1.A2" }]),
            ],
        });
        const res = await options(id);
        expect(res.status).toBe(502);
        expect(res.body.code).toBe("AI_INVALID_RESPONSE");
        expect(store.state.suggestions).toEqual([]);
    });

    it("refuses a day before the disruption, double changes, unknown refs, booking claims and a wrong type", async () => {
        const res = await report(OWNER, { ...REPORT, affectedActivityIds: [FALLS] });
        const id = res.body.disruption.id;
        await analyze(id);
        aiSays({
            scenarios: [
                scenario("minor_adjust", []),
                scenario("skip", [{ type: "skip", ref: "D2.A1" }]),
                scenario("move", [{ type: "move", ref: "D2.A1", toDay: "D1" }]), // in the past of the event
                scenario("replace", [{ type: "replace", ref: "D7.A1", name: "x", summary: "y" }]),
            ],
        });
        const created = await options(id);
        expect(created.body.suggestions.map((s) => s.scenario)).toEqual(["minor_adjust", "skip"]);
        aiSays({ scenarios: [scenario("minor_adjust", []), scenario("skip", [{ type: "skip", ref: "D2.A1" }], { impactSummary: "Vé đã được đặt lại." })] });
        expect((await options(id)).status).toBe(502);
    });
});

describe("apply", () => {
    it("never changes anything without confirmation", async () => {
        const { id, by } = await ready();
        for (const body of [{ suggestionId: by.skip.id }, { suggestionId: by.skip.id, confirm: "true" }, {}]) {
            const res = await apply(id, by.skip.id, OWNER, body);
            expect(res.status).toBe(400);
            expect(res.body.code).toBe("CONFIRMATION_REQUIRED");
        }
        expect(itinerary()).toEqual(ORIGINAL);
        expect(store.state.history).toEqual([]);
    });

    it("refuses an option that does not exist", async () => {
        const { id } = await ready();
        expect((await apply(id, "64d000000000000000009999")).body.code).toBe("SUGGESTION_NOT_FOUND");
    });

    it.each([
        ["minor_adjust", [["Chợ đêm", "Hồ Xuân Hương"], ["Thác Datanla"], ["Chợ Đà Lạt"]]],
        ["replace", [["Hồ Xuân Hương", "Quảng trường Lâm Viên"], ["Thác Datanla"], ["Chợ Đà Lạt"]]],
        ["move", [["Hồ Xuân Hương"], ["Thác Datanla", "Chợ đêm"], ["Chợ Đà Lạt"]]],
        ["skip", [["Hồ Xuân Hương"], ["Thác Datanla"], ["Chợ Đà Lạt"]]],
    ])("applies '%s', keeps the original in the history and undoes it", async (type, expected) => {
        const { id, by } = await ready();
        const before = structuredClone(store.state.places);
        const res = await apply(id, by[type].id);
        expect(res.status).toBe(200);
        expect(res.body.disruption.status).toBe("applied");
        expect(itinerary()).toEqual(expected);
        expect(res.body.history).toHaveLength(1);
        expect(res.body.history[0]).toMatchObject({ appliedBy: "Person 1", undoneAt: null });
        expect(store.state.history[0].previousSnapshot.days[0].activities.map((a) => a.nameLocation)).toContain("Chợ đêm");
        expect(store.state.changes).toEqual([expect.objectContaining({ action: "applyRecovery" })]);

        const undone = await undo(id);
        expect(undone.status).toBe(200);
        expect(undone.body.disruption.status).toBe("undone");
        expect(undone.body.history[0].undoneAt).not.toBeNull();
        expect(itinerary()).toEqual(ORIGINAL);
        const sorted = (rows) => [...rows].sort((a, b) => a._id.localeCompare(b._id));
        expect(sorted(store.state.places)).toEqual(sorted(before));
        expect(store.state.progress.map((p) => p.chaId).sort()).toEqual([LAKE, MARKET, FALLS, SHOP].sort());
    });

    it("looks up the new place and stores it", async () => {
        const { id, by } = await ready();
        await apply(id, by.replace.id);
        expect(getLocationFromNameLocation).toHaveBeenCalledWith("Quảng trường Lâm Viên", "Lâm Đồng", true);
        expect(store.state.places.find((p) => p._id === MARKET)).toMatchObject({ latitude: "11.94", location: "Quảng trường, Đà Lạt", points: 100 });
    });

    it("refuses when the itinerary changed since the options were made", async () => {
        const { id, by } = await ready();
        store.state.places.find((p) => p._id === FALLS).nameLocation = "Đã sửa tay";
        const read = await send("get", `/disruptions/${id}`, OWNER);
        expect(read.body.suggestions[0]).toMatchObject({ stale: true, applicable: false, preview: null });
        const res = await apply(id, by.skip.id);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("ITINERARY_CHANGED");
        expect(store.state.disruptions[0].status).toBe("options_ready");
        expect(store.state.history).toEqual([]);
    });

    it("refuses when the place was completed meanwhile", async () => {
        const { id, by } = await ready();
        store.state.progress.find((p) => p.chaId === MARKET).completed = true;
        const res = await apply(id, by.skip.id);
        expect(res.body.code).toBe("ITINERARY_CHANGED");
        expect(itinerary()).toEqual(ORIGINAL);
    });

    it("cannot be applied twice, and blocks a new analysis until undone", async () => {
        const { id, by } = await ready();
        await apply(id, by.skip.id);
        expect((await apply(id, by.move.id)).body.code).toBe("ALREADY_APPLIED");
        expect((await analyze(id)).body.code).toBe("ALREADY_APPLIED");
        expect((await options(id)).body.code).toBe("ALREADY_APPLIED");
        await undo(id);
        expect((await apply(id, by.move.id)).status).toBe(200);
    });

    it("puts the original back when a write fails half way", async () => {
        const { id, by } = await ready();
        const restore = mocks.challenge.restore.getMockImplementation();
        mocks.challenge.restore.mockImplementationOnce(restore).mockRejectedValueOnce(new Error("db down"));
        const res = await apply(id, by.move.id);
        expect(res.status).toBe(500);
        expect(itinerary()).toEqual(ORIGINAL);
        expect(store.state.history).toEqual([]);
        expect(store.state.disruptions[0].status).toBe("options_ready");
    });
});

describe("undo", () => {
    it("needs confirmation and something applied", async () => {
        const { id } = await ready();
        expect((await undo(id, OWNER, {})).body.code).toBe("CONFIRMATION_REQUIRED");
        expect((await undo(id)).body.code).toBe("NOTHING_TO_UNDO");
    });

    it("refuses when the changed days were edited afterwards", async () => {
        const { id, by } = await ready();
        await apply(id, by.skip.id);
        store.state.places.push({ _id: "64f0000000000000000000ee", tripDayId: DAY1, nameLocation: "Thêm tay", order: 5 });
        const res = await undo(id);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("UNDO_CONFLICT");
        expect(store.state.disruptions[0].status).toBe("applied");
    });

    it("keeps what was earned at a new place", async () => {
        const { id, by } = await ready();
        await apply(id, by.replace.id);
        store.state.progress.find((p) => p.chaId === MARKET).completed = true;
        expect((await undo(id)).body.code).toBe("UNDO_CONFLICT");
    });

    it("says there is nothing to undo when the history is missing", async () => {
        const { id, by } = await ready();
        await apply(id, by.skip.id);
        store.state.history = [];
        expect((await undo(id)).body.code).toBe("NOTHING_TO_UNDO");
    });
});

describe("admin", () => {
    it("is for admins only", async () => {
        expect((await send("get", "/admin/disruptions", OWNER)).status).toBe(403);
        expect((await send("put", "/admin/disruptions/settings", OWNER, { enabled: false })).status).toBe(403);
    });

    it("shows counts only: usage, provider failures and categories", async () => {
        await ready();
        const res = await send("get", "/admin/disruptions?days=7", ADMIN);
        expect(res.status).toBe(200);
        expect(res.body.stats).toMatchObject({ disruptions: 3, activeUsers: 2, failureRate: 0.2, avgLatencyMs: 2500, requests: { total: 13, ok: 8, failed: 2, rateLimited: 3, analysis: 10, options: 3 } });
        expect(res.body.categories).toContainEqual({ category: "flight", count: 3 });
        expect(res.body.statuses).toContainEqual({ status: "applied", count: 1 });
        expect(res.body.daily).toHaveLength(7);
        expect(res.body.daily.at(-1)).toMatchObject({ total: 12, ok: 8, failed: 1, rateLimited: 3 });
        expect(res.body.failures).toEqual([{ code: "AI_TIMEOUT", count: 1 }]);
        expect(JSON.stringify(res.body)).not.toMatch(/Chuyến bay|Chợ đêm|test-gemini-key/);
    });

    it("refuses a period it does not offer", async () => {
        expect((await send("get", "/admin/disruptions?days=5", ADMIN)).body.code).toBe("INVALID_PERIOD");
    });

    it("changes the settings and logs it", async () => {
        const res = await send("put", "/admin/disruptions/settings", ADMIN, { enabled: false, hourlyLimit: 3 });
        expect(res.body.settings).toMatchObject({ enabled: false, hourlyLimit: 3, dailyLimit: 40, updatedBy: "u9" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateDisruptionAssistant", level: "warning" }));
        expect((await send("put", "/admin/disruptions/settings", ADMIN, { enabled: false })).body.message).toBe("Settings unchanged");
    });

    it.each([
        [{ hourlyLimit: 0 }, "INVALID_SETTINGS"],
        [{ enabled: "no" }, "INVALID_SETTINGS"],
        [{}, "NO_SETTINGS"],
        [{ hourlyLimit: 50 }, "INVALID_LIMITS"],
        [[1], "INVALID_BODY"],
    ])("refuses settings %j", async (body, code) => {
        const res = await send("put", "/admin/disruptions/settings", ADMIN, body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
    });
});

describe("never claims a booking", () => {
    const load = async () => (await import("../../src/services/disruptionAiService.js")).validateAnalysis;
    const itinerary = { days: [{ ref: "D1", id: "d1", number: 1, date: null, activities: [{ ref: "D1.A1", id: "a", name: "A" }, { ref: "D1.A2", id: "b", name: "B" }] }] };
    const analyse = async (claim) =>
        (await load())({ summary: "Ổn", conflicts: [claim], dependencies: [{ from: "D1.A1", to: "D1.A2", reason: claim }] }, itinerary, {});

    it.each([
        "Your flight has been rebooked", "Flight rebooked for 6pm", "Your flight is now rebooked", "Your reservation was rebooked",
        "We've rescheduled your flight", "Your ticket is changed", "Chuyến bay của bạn được đặt lại lúc 18h", "Vé đã đổi thành công", "Mình đã hủy phòng cho bạn",
    ])("hides the claim %s, also in a dependency", async (claim) => {
        const result = await analyse(claim);
        expect(result.conflicts).toEqual([]);
        expect(result.dependencies[0].reason).toBe("");
    });

    it.each([
        "Ask the airline to rebook", "If your flight is rebooked, call the hotel", "Check whether your flight has been rebooked",
        "Bạn có thể được đặt lại miễn phí", "Chuyến bay đã bị hủy",
    ])("keeps the advice %s", async (advice) => {
        const result = await analyse(advice);
        expect(result.conflicts).toEqual([advice]);
        expect(result.dependencies[0].reason).toBe(advice);
    });
});
