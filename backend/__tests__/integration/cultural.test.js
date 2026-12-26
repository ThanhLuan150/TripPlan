// AI-012 AI Cultural Intelligence over HTTP, with a fake AI answer: structured guides, source attribution,
// law against custom, languages, saved guides, private history, quota and the admin panel.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, createCulturalStore, OTHER, OWNER, TRIP } from "../helpers/culturalStore.js";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/culturalRepository.js", () => ({ default: Object.fromEntries(["createGuide", "findGuideOwned", "findFreshGuide", "listGuides", "setSaved", "removeGuideOwned", "createQuery", "listQueries", "countQueries", "removeQueryOwned", "adminListGuides", "adminFindGuide", "setGuideStatus", "removeGuide", "listFlaggedAnswers", "removeQuery", "countContent"].map((n) => [n, vi.fn()])) }));
vi.mock("../../src/repositories/culturalAdminRepository.js", () => ({ default: Object.fromEntries(["getSettings", "saveSettings", "recordUsage", "latestCountedSince", "countUsage", "countByDay", "countFailures", "distinctUsers", "listSources", "findActiveSources", "findSource", "createSource", "updateSource", "removeSource"].map((n) => [n, vi.fn()])) }));
vi.mock("../../src/services/tripAccessService.js", () => ({ default: { resolve: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const repo = async (name) => (await import(`../../src/repositories/${name}.js`)).default;
const mocks = { data: await repo("culturalRepository"), admin: await repo("culturalAdminRepository") };
const users = await repo("userRepository");
const days = await repo("tripDayRepository");
const challenges = await repo("challengeRepository");
const { default: trips } = await import("../../src/services/tripAccessService.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const store = createCulturalStore();
const sendMessage = vi.fn();
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const send = (method, path, who, body, language = "en") => {
    const r = request(app)[method](path).set("Accept-Language", language);
    if (who) r.set("Authorization", `Bearer ${generateAccessToken({ _id: who })}`);
    return body === undefined ? r : r.send(body);
};
const call = (method, path, body, who = OWNER) => send(method, `/cultural-intelligence${path}`, who, body);
const admin = (method, path, body) => send(method, `/admin/cultural${path}`, ADMIN, body);
const generate = (extra = {}, who = OWNER) => call("post", "/guides/generate", { destination: "Huế", ...extra }, who);
const ask = (extra = {}, who = OWNER) => call("post", "/questions", { destination: "Huế", question: "Is tipping expected here?", ...extra }, who);
const aiSays = (value) => sendMessage.mockResolvedValue({ text: typeof value === "string" ? value : JSON.stringify(value) });
const addSource = async (extra = {}) =>
    (await admin("post", "/sources", { name: "Tourism office", url: "https://example.org", kind: "official", countryCode: "VN", information: "Cover shoulders in temples.", ...extra })).body.source;
const item = (text, type = "custom", sourceIds = []) => ({ text, type, sourceIds });
const guideAnswer = (items) => ({ overview: "Calm and polite.", categories: [{ key: "dress", items }, { key: "nonsense", items }], scenarios: [{ key: "market", items: [item("Bargain politely.", "recommendation")] }], mistakes: [], personal: [] });
const prompt = () => sendMessage.mock.calls.at(-1)[0];

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install(mocks);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    users.findById.mockImplementation(async (id) => account(id));
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    trips.resolve.mockImplementation(async (id, userId) =>
        id === TRIP && userId === OWNER ? { role: "owner", trip: { _id: TRIP, location: "Đà Nẵng", startDate: new Date("2027-01-05"), endDate: new Date("2027-01-08") } } : null);
    days.findByTripId.mockResolvedValue([{ _id: "day1" }]);
    challenges.findByTripDayId.mockResolvedValue([{ nameLocation: "Linh Ứng Pagoda" }, { nameLocation: "Han Market" }, {}]);
    aiSays(guideAnswer([item("Cover shoulders.")]));
});

describe("access", () => {
    it("needs sign-in", async () => {
        expect((await call("get", "/options", undefined, null)).status).toBe(401);
        expect((await generate({}, null)).status).toBe(401);
    });

    it("offers categories, scenarios, countries and languages", async () => {
        const res = await call("get", "/options");
        expect(res.body.categories).toEqual(["greetings", "dining", "tipping", "dress", "religious", "behavior", "photography", "social"]);
        expect(res.body.scenarios).toEqual(["home_visit", "restaurant", "religious_site", "locals", "public_transport", "market"]);
        expect(res.body.countries).toContainEqual({ code: "VN", name: "Vietnam" });
        expect(res.body.languages).toContainEqual({ code: "ja", name: "日本語" });
    });
});

describe("guides", () => {
    it("are structured, say what each statement rests on and attribute sources", async () => {
        const official = await addSource();
        const reputable = await addSource({ name: "Guidebook", kind: "reputable", countryCode: "" });
        await addSource({ name: "Thai office", countryCode: "TH" });
        aiSays(guideAnswer([
            item("Temples require covered shoulders.", "law", [official.id]),
            item("Shoes come off indoors.", "custom", [reputable.id, "made-up"]),
            item("Smoking here is fined by law.", "law", [reputable.id]),
            item("Nod to greet.", "odd"),
        ]));
        const res = await generate();
        expect(res.status).toBe(201);
        expect(res.body.content.categories).toHaveLength(1);
        expect(res.body.content.categories[0].items).toEqual([
            { text: "Temples require covered shoulders.", type: "law", basis: "official", sourceIds: [official.id], verifyLocally: false },
            { text: "Shoes come off indoors.", type: "custom", basis: "reputable", sourceIds: [reputable.id], verifyLocally: false },
            // no official source: never presented as a legal requirement
            { text: "Smoking here is fined by law.", type: "recommendation", basis: "reputable", sourceIds: [reputable.id], verifyLocally: true },
            { text: "Nod to greet.", type: "recommendation", basis: "ai", sourceIds: [], verifyLocally: false },
        ]);
        expect(res.body.content.scenarios[0].key).toBe("market");
        expect(res.body.sourceReferences.map((s) => s.name)).toEqual(["Tourism office", "Guidebook"]);
        expect(res.body.cached).toBe(false);
        // only approved information of this country goes to the AI, and nothing about who asks
        expect(prompt()).toContain("Cover shoulders in temples.");
        expect(prompt()).not.toContain("Thai office");
        expect(prompt()).not.toContain(OWNER);
        expect(store.state.guides[0].flags).toEqual(["law_downgraded"]);
        expect(store.state.usage).toMatchObject([{ kind: "guide", status: "ok" }]);
    });

    it("stop relying on a source the moment it is revoked", async () => {
        const source = await addSource();
        aiSays(guideAnswer([item("Cover shoulders.", "law", [source.id])]));
        const { id } = (await generate()).body;
        await admin("patch", `/sources/${source.id}`, { status: "revoked" });
        const res = await call("get", `/guides/${id}`);
        expect(res.body.content.categories[0].items[0]).toMatchObject({ type: "recommendation", basis: "ai", verifyLocally: true, sourceIds: [] });
        expect(res.body.sourceReferences).toEqual([]);
    });

    it("drop generalisations and blocked terms", async () => {
        await admin("put", "/settings", { blockedTerms: ["Forbidden Word"] });
        aiSays(guideAnswer([
            item("All Vietnamese people are shy."),
            item("Người Việt luôn đến muộn."),
            item("This has a forbidden word."),
            item("Many families eat together."),
        ]));
        const res = await generate();
        expect(res.body.content.categories[0].items.map((i) => i.text)).toEqual(["Many families eat together."]);
        expect(store.state.guides[0].flags.sort()).toEqual(["blocked_term_removed", "stereotype_removed"]);
    });

    it("can be limited to sourced statements", async () => {
        await admin("put", "/settings", { showUnsourced: false });
        const source = await addSource();
        aiSays(guideAnswer([item("Sourced.", "custom", [source.id]), item("Not sourced.")]));
        const res = await generate();
        expect(res.body.content.categories[0].items.map((i) => i.text)).toEqual(["Sourced."]);
        expect(res.body.content.scenarios).toEqual([]);
    });

    it("are personalised from a trip the person can open", async () => {
        const res = await call("post", "/guides/generate", { tripPlanId: TRIP, activities: ["temple visit", "temple visit"] });
        expect(res.body).toMatchObject({
            destinationName: "Đà Nẵng", startDate: "2027-01-05", endDate: "2027-01-08", activities: ["temple visit"],
            pointsOfInterest: ["Linh Ứng Pagoda", "Han Market"], tripPlanId: TRIP,
        });
        expect(prompt()).toContain("Linh Ứng Pagoda");
        expect((await call("get", `/trips/${TRIP}/context`)).body).toEqual({
            tripPlanId: TRIP, destination: "Đà Nẵng", startDate: "2027-01-05", endDate: "2027-01-08", pointsOfInterest: ["Linh Ứng Pagoda", "Han Market"],
        });
        expect((await generate({ tripPlanId: TRIP }, OTHER)).status).toBe(404);
        expect((await call("get", `/trips/${TRIP}/context`, undefined, OTHER)).status).toBe(404);
        expect((await call("get", "/trips/%20/context")).status).toBe(404);
    });

    it.each(["vi", "en", "ja", "fr", "th"])("are written in the language asked for: %s", async (language) => {
        const res = await generate({ language });
        expect(res.body.language).toBe(language);
        expect(prompt()).toContain(`(${language})`);
    });

    it("default to the language of the app", async () => {
        const res = await send("post", "/cultural-intelligence/guides/generate", OWNER, { destination: "Huế" }, "ko");
        expect(res.body.language).toBe("ko");
        expect(prompt()).toContain("Korean");
    });

    it.each([
        [{ destination: "x" }, "INVALID_DESTINATION"],
        [{ countryCode: "XX" }, "INVALID_COUNTRY"],
        [{ language: "xx" }, "INVALID_LANGUAGE"],
        [{ startDate: "2027-02-30" }, "INVALID_DATES"],
        [{ startDate: "2027-02-02", endDate: "2027-02-01" }, "INVALID_DATES"],
        [{ activities: "swim" }, "INVALID_LIST"],
        [{ pointsOfInterest: Array(16).fill("a") }, "INVALID_LIST"],
    ])("refuse %j", async (body, code) => {
        const res = await generate(body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it("are reused for the same request", async () => {
        const first = await generate();
        const second = await generate();
        expect(second.body).toMatchObject({ id: first.body.id, cached: true });
        expect(sendMessage).toHaveBeenCalledTimes(1);
        await addSource();
        expect((await generate()).body.id).not.toBe(first.body.id);
    });

    it("are saved, listed and deleted by their owner only", async () => {
        const { id } = (await generate()).body;
        expect((await call("get", "/guides?saved=true")).body.guides).toEqual([]);
        expect((await call("patch", `/guides/${id}`, { saved: true })).body.saved).toBe(true);
        expect((await call("get", "/guides?saved=true")).body.guides).toMatchObject([{ id, destinationName: "Huế", stale: false }]);
        expect((await call("patch", `/guides/${id}`, { saved: "yes" })).status).toBe(400);
        for (const [method, body] of [["get"], ["patch", { saved: false }], ["delete"]]) {
            expect((await call(method, `/guides/${id}`, body, OTHER)).status).toBe(404);
        }
        expect((await call("get", "/guides", undefined, OTHER)).body.guides).toEqual([]);
        expect((await call("get", "/guides/nope")).status).toBe(404);
        expect((await call("delete", `/guides/${id}`)).status).toBe(200);
        expect((await call("get", `/guides/${id}`)).status).toBe(404);
    });

    it.each([
        ["not json", "AI_INVALID_RESPONSE"],
        [{ categories: [], scenarios: [] }, "AI_INVALID_RESPONSE"],
    ])("are not stored when the AI answers %j", async (answer, code) => {
        aiSays(answer);
        const res = await generate();
        expect(res.status).toBe(502);
        expect(res.body.code).toBe(code);
        expect(store.state.guides).toEqual([]);
        expect(store.state.usage).toMatchObject([{ status: "blocked", code }]);
    });

    it("record a provider failure", async () => {
        sendMessage.mockRejectedValue(new Error("boom"));
        expect((await generate()).status).toBe(500);
        expect(store.state.usage).toMatchObject([{ status: "failed", code: "AI_ERROR" }]);
    });

    it("are limited per person and can be switched off", async () => {
        await admin("put", "/settings", { hourlyLimit: 1 });
        await generate();
        const limited = await generate({ destination: "Hội An" });
        expect(limited.status).toBe(429);
        expect(limited.body).toMatchObject({ code: "CULTURAL_RATE_LIMITED", scope: "hour", limit: 1 });
        await admin("put", "/settings", { enabled: false });
        expect((await generate()).body.code).toBe("CULTURAL_DISABLED");
        expect((await ask()).status).toBe(503);
    });
});

describe("questions", () => {
    const ANSWER = { answer: "Tipping is optional.", items: [item("Round up if you like.", "recommendation")] };

    it("are answered with structure and kept privately", async () => {
        aiSays(ANSWER);
        const res = await ask({ language: "en" });
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({ question: "Is tipping expected here?", answer: "Tipping is optional.", verifyLocally: false, destinationName: "Huế", countryCode: "VN" });
        expect(res.body.items[0]).toMatchObject({ basis: "ai", type: "recommendation" });
        expect(prompt()).toContain("Is tipping expected here?");
        const history = await call("get", "/history");
        expect(history.body).toMatchObject({ page: 1, total: 1, hasMore: false });
        expect((await call("get", "/history", undefined, OTHER)).body.queries).toEqual([]);
        expect((await call("delete", `/history/${res.body.id}`, undefined, OTHER)).status).toBe(404);
        expect((await call("delete", "/history/nope")).status).toBe(404);
        expect((await call("delete", `/history/${res.body.id}`)).status).toBe(200);
        expect((await call("get", "/history?page=abc")).body.total).toBe(0);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ target: "cultural question" }));
    });

    it("warn when the answer reads like a law nobody official said", async () => {
        aiSays({ answer: "Photos of soldiers are illegal.", items: [] });
        expect((await ask()).body.verifyLocally).toBe(true);
    });

    it.each([[{ question: "a" }], [{ question: "x".repeat(501) }]])("refuse %j", async (body) => {
        expect((await ask(body)).body.code).toBe("INVALID_QUESTION");
    });

    it("are not stored without a usable answer", async () => {
        aiSays({ answer: "All locals hate tourists.", items: [] });
        expect((await ask()).status).toBe(502);
        expect(store.state.queries).toEqual([]);
    });
});

describe("admin", () => {
    it("is for admins only", async () => {
        expect((await send("get", "/admin/cultural", OWNER)).status).toBe(403);
        expect((await send("get", "/admin/cultural/content", OWNER)).status).toBe(403);
    });

    it("counts usage and provider errors", async () => {
        await generate();
        sendMessage.mockRejectedValue(new Error("boom"));
        await ask();
        const res = await admin("get", "?days=7");
        expect(res.body.stats).toMatchObject({ guides: 1, activeUsers: 1, failureRate: 0.5, requests: { total: 2, ok: 1, failed: 1, guides: 1, questions: 1 } });
        expect(res.body.daily).toHaveLength(7);
        expect(res.body.failures).toEqual([{ code: "AI_ERROR", count: 1 }]);
        expect((await admin("get", "?days=9")).body.code).toBe("INVALID_PERIOD");
    });

    it.each([
        [{}, "NO_SETTINGS"],
        [{ enabled: "no" }, "INVALID_SETTINGS"],
        [{ hourlyLimit: 0 }, "INVALID_SETTINGS"],
        [{ blockedTerms: "x" }, "INVALID_SETTINGS"],
        [{ blockedTerms: Array.from({ length: 101 }, (_, i) => `term${i}`) }, "INVALID_SETTINGS"],
        [{ preferredModel: "gpt" }, "INVALID_MODEL"],
        [{ hourlyLimit: 100, dailyLimit: 50 }, "INVALID_LIMITS"],
        [[], "INVALID_BODY"],
    ])("refuses the settings %j", async (body, code) => {
        expect((await admin("put", "/settings", body)).body.code).toBe(code);
    });

    it("saves settings once and logs them", async () => {
        const res = await admin("put", "/settings", { blockedTerms: [" Abc ", "abc", "x"], preferredModel: "model-b" });
        expect(res.body.settings).toMatchObject({ blockedTerms: ["abc"], preferredModel: "model-b" });
        expect((await admin("put", "/settings", { blockedTerms: ["abc"] })).body.message).toBe("Settings unchanged");
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateCultural" }));
    });

    it.each([
        [{ name: "" }], [{ url: "ftp://x" }], [{ kind: "blog" }], [{ url: "" }], [{ countryCode: "XX" }],
        [{ categories: ["x"] }], [{ information: " " }], [{ status: "gone" }],
    ])("refuses the source %j", async (extra) => {
        const res = await admin("post", "/sources", { name: "n", url: "https://a.b", kind: "official", information: "i", ...extra });
        expect(res.body.code).toBe("INVALID_SOURCE");
    });

    it("manages sources", async () => {
        const source = await addSource();
        expect((await admin("get", "/sources")).body.sources).toHaveLength(1);
        expect((await admin("delete", `/sources/${source.id}`)).status).toBe(200);
        expect((await admin("delete", `/sources/${source.id}`)).status).toBe(404);
        expect((await admin("patch", "/sources/nope", {})).status).toBe(404);
    });

    it("monitors and moderates generated content without saying whose it is", async () => {
        aiSays(guideAnswer([item("All men are rude."), item("Be calm.")]));
        const { id } = (await generate({ activities: ["secret plan"] })).body;
        aiSays({ answer: "Be kind.", items: [item("All locals are rude.")] });
        const answer = (await ask()).body;
        const content = await admin("get", "/content?filter=flagged");
        expect(content.body.guides).toMatchObject([{ id, flags: ["stereotype_removed"], status: "visible" }]);
        expect(content.body.answers).toMatchObject([{ id: answer.id, answer: "Be kind." }]);
        expect(JSON.stringify(content.body)).not.toContain(OWNER);
        expect((await admin("get", "/content?filter=mine")).status).toBe(400);

        const view = await admin("get", `/guides/${id}`);
        expect(view.body.guide.content.categories[0].items[0].text).toBe("Be calm.");
        expect(JSON.stringify(view.body)).not.toContain("secret plan");

        expect((await admin("patch", `/guides/${id}`, { status: "gone" })).status).toBe(400);
        expect((await admin("patch", `/guides/${id}`, { status: "hidden" })).body.guide.status).toBe("hidden");
        expect((await call("get", `/guides/${id}`)).status).toBe(404);
        expect((await admin("get", "/content?filter=hidden")).body.guides).toHaveLength(1);
        await admin("patch", `/guides/${id}`, { status: "visible" });
        expect((await call("get", `/guides/${id}`)).status).toBe(200);

        expect((await admin("delete", `/answers/${answer.id}`)).status).toBe(200);
        expect((await admin("delete", `/answers/${answer.id}`)).status).toBe(404);
        expect((await admin("delete", `/guides/${id}`)).status).toBe(200);
        expect((await admin("get", `/guides/${id}`)).status).toBe(404);
        expect((await admin("get", "/guides/nope")).status).toBe(404);
    });
});
