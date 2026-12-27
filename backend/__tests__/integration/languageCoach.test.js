// AI-013 AI Language Roleplay Coach over HTTP, with a fake AI answer: scenarios, session lifecycle,
// feedback, progress, privacy, quota and the admin panel.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, createLanguageCoachStore, OTHER, OWNER } from "../helpers/languageCoachStore.js";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/languageCoachRepository.js", () => ({ default: Object.fromEntries(["insertMissingScenarios", "listScenarios", "findScenario", "createScenario", "updateScenario", "removeScenario", "createSession", "findSessionOwned", "listSessions", "countSessions", "listCompleted", "listWithVocabulary", "lockSession", "unlockSession", "saveTurn", "completeSession", "removeSessionOwned", "addMessages", "listMessages", "removeMessages", "listPracticeTimes", "countContent", "countByScenario"].map((n) => [n, vi.fn()])) }));
vi.mock("../../src/repositories/languageCoachAdminRepository.js", () => ({ default: Object.fromEntries(["getSettings", "saveSettings", "recordUsage", "latestCountedSince", "countUsage", "countByDay", "countFailures", "distinctUsers"].map((n) => [n, vi.fn()])) }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const repo = async (name) => (await import(`../../src/repositories/${name}.js`)).default;
const mocks = { data: await repo("languageCoachRepository"), admin: await repo("languageCoachAdminRepository") };
const users = await repo("userRepository");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { resetScenarioSeed } = await import("../../src/services/languageCoachAdminService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const store = createLanguageCoachStore();
const sendMessage = vi.fn();
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const send = (method, path, who, body, language = "vi") => {
    const r = request(app)[method](path).set("Accept-Language", language);
    if (who) r.set("Authorization", `Bearer ${generateAccessToken({ _id: who })}`);
    return body === undefined ? r : r.send(body);
};
const call = (method, path, body, who = OWNER, language) => send(method, `/language-coach${path}`, who, body, language);
const admin = (method, path, body) => send(method, `/admin/language-coach${path}`, ADMIN, body);

const reply = (extra = {}) => ({ reply: "Good morning, your passport please.", translation: "Chào buổi sáng, cho xem hộ chiếu.", hint: "Here you are. (Đây ạ.)", ...extra });
const feedback = {
    comment: "Tốt lắm.",
    grammar: [{ original: "I has", correction: "I have", explanation: "Chủ ngữ I đi với have." }, { original: "no correction" }],
    natural: ["Here you go.", "", 3],
    alternatives: ["Sure, here it is."],
    vocabulary: [{ term: "passport", meaning: "hộ chiếu", example: "My passport." }, { term: "gate" }],
    pronunciation: [{ term: "passport", guide: "PASS-port" }],
    score: 95,
    level: "C1",
};
const aiSays = (value) => sendMessage.mockResolvedValue({ text: typeof value === "string" ? value : JSON.stringify(value) });
const prompt = () => sendMessage.mock.calls.at(-1)[0];
const scenarios = async () => (await call("get", "/scenarios")).body.scenarios;
const start = async (extra = {}, who = OWNER) => {
    const [first] = await scenarios();
    return call("post", "/sessions", { scenarioId: first.id, targetLanguage: "en", ...extra }, who);
};
const session = async () => {
    aiSays(reply());
    return (await start()).body.session;
};
const answer = (id, content = "I has a passport.", who = OWNER) => call("post", `/sessions/${id}/messages`, { content }, who);

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install(mocks);
    resetScenarioSeed();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    users.findById.mockImplementation(async (id) => account(id));
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    aiSays(reply());
});

describe("scenarios", () => {
    it("needs sign-in", async () => {
        expect((await call("get", "/scenarios", undefined, null)).status).toBe(401);
        expect((await call("post", "/sessions", {}, null)).status).toBe(401);
    });

    it("offers the eight predefined ones in the reader's language, without the prompts", async () => {
        const vi_ = await call("get", "/scenarios");
        expect(vi_.body.scenarios.map((s) => s.category)).toEqual(["airport", "hotel", "dining", "shopping", "directions", "transport", "emergency", "social"]);
        expect(vi_.body.scenarios[0].name).toBe("Làm thủ tục ở sân bay");
        expect(vi_.body.scenarios[0]).not.toHaveProperty("promptTemplate");
        expect(vi_.body.levels).toEqual(["beginner", "intermediate", "advanced"]);
        expect(vi_.body.targetLanguages).toContainEqual({ code: "ja", name: "日本語" });
        expect(vi_.body.limits).toEqual({ maxMessage: 500, maxTurns: 20 });
        const en = await call("get", "/scenarios", undefined, OWNER, "en");
        expect(en.body.scenarios[0].name).toBe("Airport check-in");
        expect(mocks.data.insertMissingScenarios).toHaveBeenCalledTimes(1);
    });

    it("shows one scenario; unknown, malformed and switched off ones are 404", async () => {
        const [first] = await scenarios();
        expect((await call("get", `/scenarios/${first.id}`)).body.scenario.id).toBe(first.id);
        expect((await call("get", "/scenarios/nope")).status).toBe(404);
        expect((await call("get", `/scenarios/${OTHER}`)).status).toBe(404);
        await admin("patch", `/scenarios/${first.id}`, { isActive: false });
        expect((await call("get", `/scenarios/${first.id}`)).status).toBe(404);
        expect(await scenarios()).toHaveLength(7);
    });

    it("leaves out a scenario whose languages are all switched off", async () => {
        const [first] = await scenarios();
        await admin("patch", `/scenarios/${first.id}`, { supportedLanguages: ["fr"] });
        await admin("put", "/settings", { targetLanguages: ["en", "ja"] });
        expect((await scenarios()).map((s) => s.id)).not.toContain(first.id);
    });
});

describe("session lifecycle", () => {
    it("starts with the AI's opening line", async () => {
        const res = await start({ proficiencyLevel: "advanced" });
        expect(res.status).toBe(201);
        expect(res.body.session).toMatchObject({ status: "active", targetLanguage: "en", sourceLanguage: "vi", proficiencyLevel: "advanced", turnCount: 0 });
        expect(res.body.session.messages).toEqual([expect.objectContaining({ role: "assistant", content: "Good morning, your passport please.", hint: "Here you are. (Đây ạ.)", feedback: null })]);
        expect(prompt()).toContain("idioms and nuance");
        expect(prompt()).toContain("check-in agent");
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi", target: "language practice" }));
    });

    it.each([
        [{ targetLanguage: "sw" }, "INVALID_TARGET_LANGUAGE"],
        [{ sourceLanguage: "xx" }, "INVALID_SOURCE_LANGUAGE"],
        [{ sourceLanguage: "en" }, "SAME_LANGUAGE"],
        [{ proficiencyLevel: "native" }, "INVALID_LEVEL"],
    ])("refuses %o", async (extra, code) => {
        const res = await start(extra);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it("keeps nothing when the AI fails or answers nonsense", async () => {
        aiSays("no json here");
        expect((await start()).status).toBe(502);
        aiSays({ translation: "x" });
        expect((await start()).body.code).toBe("AI_INVALID_RESPONSE");
        sendMessage.mockRejectedValue(new Error("boom"));
        expect((await start()).status).toBe(500);
        expect(store.state.sessions).toHaveLength(0);
        expect(store.state.usage.map((u) => u.status)).toEqual(["blocked", "blocked", "failed"]);
    });

    it("evaluates each answer, keeps the context and never a score", async () => {
        const { id } = await session();
        aiSays(reply({ reply: "Any bags?", feedback }));
        const res = await answer(id);
        expect(res.status).toBe(201);
        const [mine, ai] = res.body.messages;
        expect(mine.feedback).toEqual({
            comment: "Tốt lắm.",
            grammar: [{ original: "I has", correction: "I have", explanation: "Chủ ngữ I đi với have." }],
            natural: ["Here you go."],
            alternatives: ["Sure, here it is."],
            vocabulary: [{ term: "passport", meaning: "hộ chiếu", example: "My passport." }],
            pronunciation: [{ term: "passport", guide: "PASS-port" }],
        });
        expect(ai.content).toBe("Any bags?");
        expect(res.body.session.turnCount).toBe(1);
        expect(res.body.session.vocabulary).toHaveLength(1);
        expect(prompt()).toContain("your passport please");
        expect(prompt()).toContain("I has a passport.");

        aiSays(reply({ feedback: { vocabulary: [{ term: "Passport", meaning: "hộ chiếu" }, { term: "bag", meaning: "túi" }] } }));
        expect((await answer(id)).body.session.vocabulary.map((w) => w.term)).toEqual(["Passport", "bag"]);
        expect((await call("get", `/sessions/${id}`)).body.session.messages).toHaveLength(5);
    });

    it("refuses empty, too long, concurrent and over-limit answers, and lets a failed one be sent again", async () => {
        const { id } = await session();
        expect((await answer(id, "  ")).body.code).toBe("INVALID_MESSAGE");
        expect((await answer(id, "x".repeat(501))).body.code).toBe("INVALID_MESSAGE");

        store.state.sessions[0].lockedUntil = new Date(Date.now() + 60000);
        expect((await answer(id)).body.code).toBe("SESSION_BUSY");
        store.state.sessions[0].lockedUntil = null;

        aiSays("broken");
        expect((await answer(id)).status).toBe(502);
        expect(store.state.messages).toHaveLength(1);
        expect(store.state.sessions[0].lockedUntil).toBeNull();

        store.state.sessions[0].turnCount = 20;
        expect((await answer(id)).body.code).toBe("SESSION_FULL");
    });

    it("stops when the scenario or level is switched off", async () => {
        const { id, scenarioId } = await session();
        await admin("patch", `/scenarios/${scenarioId}`, { isActive: false });
        expect((await answer(id)).body.code).toBe("SCENARIO_UNAVAILABLE");
    });

    it("completes after at least one answer, then accepts nothing more", async () => {
        const { id } = await session();
        expect((await call("post", `/sessions/${id}/complete`)).body.code).toBe("NOTHING_TO_COMPLETE");
        aiSays(reply({ feedback }));
        await answer(id);
        const done = await call("post", `/sessions/${id}/complete`);
        expect(done.body.session.status).toBe("completed");
        expect(done.body.session.completedAt).toBeTruthy();
        expect((await call("post", `/sessions/${id}/complete`)).status).toBe(200);
        expect((await answer(id)).body.code).toBe("SESSION_COMPLETED");
    });

    it("is private to its owner and can be deleted with its messages", async () => {
        const { id } = await session();
        for (const [method, path, body] of [["get", ""], ["post", "/messages", { content: "hi" }], ["post", "/complete"], ["delete", ""]]) {
            expect((await call(method, `/sessions/${id}${path}`, body, OTHER)).status).toBe(404);
        }
        expect((await call("get", "/sessions", undefined, OTHER)).body.sessions).toEqual([]);
        expect((await call("get", "/sessions/nope")).status).toBe(404);
        expect((await call("delete", `/sessions/${id}`)).status).toBe(200);
        expect(store.state.messages).toHaveLength(0);
        expect((await call("get", `/sessions/${id}`)).status).toBe(404);
    });

    it("lists history by status", async () => {
        await session();
        const res = await call("get", "/sessions?status=active&page=1");
        expect(res.body).toMatchObject({ total: 1, page: 1, hasMore: false });
        expect((await call("get", "/sessions?status=completed")).body.total).toBe(0);
        expect((await call("get", "/sessions?status=gone")).status).toBe(400);
    });

    it("reports completed scenarios, practice days, streak and vocabulary", async () => {
        const { id } = await session();
        aiSays(reply({ feedback }));
        await answer(id);
        await call("post", `/sessions/${id}/complete`);
        const res = await call("get", "/progress");
        expect(res.body).toMatchObject({ completedSessions: 1, practiceDays: 1, streak: 1 });
        expect(res.body.scenarios).toEqual([expect.objectContaining({ count: 1, category: "airport" })]);
        expect(res.body.calendar).toHaveLength(30);
        expect(res.body.calendar.at(-1).answers).toBe(1);
        expect(res.body.vocabulary).toEqual([{ term: "passport", meaning: "hộ chiếu", example: "My passport.", language: "en" }]);
        expect((await call("get", "/progress", undefined, OTHER)).body).toMatchObject({ completedSessions: 0, streak: 0, vocabulary: [] });
    });

    it("limits the quota and can be switched off", async () => {
        await admin("put", "/settings", { hourlyLimit: 1 });
        await session();
        const limited = await start();
        expect(limited.status).toBe(429);
        expect(limited.body).toMatchObject({ code: "LANGUAGE_RATE_LIMITED", scope: "hour", limit: 1 });
        expect(limited.body.retryAfterSeconds).toBeGreaterThan(0);
        await admin("put", "/settings", { enabled: false });
        expect((await start()).body.code).toBe("LANGUAGE_COACH_DISABLED");
        expect((await call("get", "/scenarios")).body.enabled).toBe(false);
    });

    it("still answers when usage cannot be written", async () => {
        mocks.admin.recordUsage.mockRejectedValue(new Error("down"));
        expect((await start()).status).toBe(201);
    });
});

describe("admin", () => {
    const valid = { name: "Pharmacy", category: "emergency", promptTemplate: "You are a pharmacist helping a traveler." };

    it("is for administrators only", async () => {
        expect((await send("get", "/admin/language-coach", OWNER)).status).toBe(403);
        expect((await send("post", "/admin/language-coach/scenarios", OWNER, valid)).status).toBe(403);
    });

    it("creates, changes and deletes scenarios; predefined ones stay", async () => {
        const created = await admin("post", "/scenarios", { ...valid, supportedLanguages: ["ja", "ja"], difficulty: "advanced" });
        expect(created.body.scenario).toMatchObject({ builtIn: false, difficulty: "advanced", supportedLanguages: ["ja"], isActive: true });
        const { id } = created.body.scenario;
        expect((await admin("patch", `/scenarios/${id}`, { name: "Drugstore" })).body.scenario.name).toBe("Drugstore");

        const list = (await admin("get", "/scenarios")).body.scenarios;
        expect(list).toHaveLength(9);
        expect(list[0]).toHaveProperty("promptTemplate");
        const builtIn = list.find((s) => s.builtIn);
        expect((await admin("delete", `/scenarios/${builtIn.id}`)).body.code).toBe("SCENARIO_BUILT_IN");
        expect((await admin("delete", `/scenarios/${id}`)).status).toBe(200);
        expect((await admin("delete", `/scenarios/${id}`)).status).toBe(404);
        expect((await admin("patch", "/scenarios/nope", {})).status).toBe(404);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateLanguageCoach" }));
    });

    it.each([
        { name: " " },
        { category: "moon" },
        { difficulty: "native" },
        { promptTemplate: "short" },
        { promptTemplate: 5 },
        { supportedLanguages: ["xx"] },
        { supportedLanguages: "en" },
        { isActive: "yes" },
    ])("validates a scenario: %o", async (change) => {
        const res = await admin("post", "/scenarios", { ...valid, ...change });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe("INVALID_SCENARIO");
    });

    it("configures languages, levels and limits", async () => {
        const res = await admin("put", "/settings", {
            targetLanguages: ["ja", "en"],
            levels: [{ key: "advanced", enabled: false }, { key: "beginner", instruction: "Only five words." }],
            maxTurns: 5,
            preferredModel: "model-b",
        });
        expect(res.status).toBe(200);
        expect(res.body.settings.levels[2].enabled).toBe(false);
        const offered = await call("get", "/scenarios");
        expect(offered.body.levels).toEqual(["beginner", "intermediate"]);
        expect(offered.body.targetLanguages.map((l) => l.code)).toEqual(["ja", "en"]);
        await start({ proficiencyLevel: "beginner" });
        expect(prompt()).toContain("Only five words.");
        expect((await start({ proficiencyLevel: "advanced" })).body.code).toBe("INVALID_LEVEL");
        expect((await admin("put", "/settings", { maxTurns: 5 })).body.message).toBe("Settings unchanged");
        const reset = await admin("put", "/settings", { levels: [{ key: "beginner", instruction: "" }] });
        expect(reset.body.settings.levels[0].instruction).toContain("Use very short");
    });

    it.each([
        [{}, "NO_SETTINGS"],
        [[], "INVALID_BODY"],
        [{ enabled: 1 }, "INVALID_SETTINGS"],
        [{ maxTurns: 1 }, "INVALID_SETTINGS"],
        [{ targetLanguages: [] }, "INVALID_SETTINGS"],
        [{ targetLanguages: ["xx"] }, "INVALID_SETTINGS"],
        [{ levels: [{ key: "native" }] }, "INVALID_SETTINGS"],
        [{ levels: [{ key: "beginner", enabled: "no" }] }, "INVALID_SETTINGS"],
        [{ levels: ["beginner", "intermediate", "advanced"].map((key) => ({ key, enabled: false })) }, "INVALID_SETTINGS"],
        [{ preferredModel: "gpt" }, "INVALID_MODEL"],
        [{ hourlyLimit: 100, dailyLimit: 10 }, "INVALID_LIMITS"],
    ])("refuses settings %o", async (body, code) => {
        const res = await admin("put", "/settings", body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
    });

    it("monitors usage and errors without showing any conversation", async () => {
        const { id } = await session();
        aiSays(reply({ feedback }));
        await answer(id);
        aiSays("broken");
        await answer(id);
        const res = await admin("get", "?days=7");
        expect(res.body.stats).toMatchObject({ sessions: 1, answers: 1, activeUsers: 1, requests: { total: 3, ok: 2, failed: 1, starts: 1, replies: 2 } });
        expect(res.body.daily).toHaveLength(7);
        expect(res.body.failures).toEqual([{ code: "AI_INVALID_RESPONSE", count: 1 }]);
        expect(JSON.stringify(res.body)).not.toContain("passport");
        expect((await admin("get", "?days=2")).status).toBe(400);
        const counted = (await admin("get", "/scenarios")).body.scenarios[0];
        expect(counted).toMatchObject({ sessions: 1, completed: 0 });
    });
});
