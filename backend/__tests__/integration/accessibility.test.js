// AI-011 AI Accessibility Travel Assistant over HTTP, with mocked map data and a fake AI answer: private preferences,
// facts only from real sources, incomplete information, caching, comparison, quota and the admin panel.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, AT, createAccessibilityStore, ELEMENTS, OTHER, OWNER } from "../helpers/accessibilityStore.js";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/accessibilityRepository.js", () => ({ default: Object.fromEntries(["findPreference", "savePreference", "createAssessment", "findFreshAssessment", "findAssessmentOwned", "findDestination", "findDestinationByKey", "ensureDestination", "updateDestination", "addViewer", "searchDestinations", "listListed", "removeDestination", "countFactsOfSource", "countListed"].map((n) => [n, vi.fn()])) }));
vi.mock("../../src/repositories/accessibilityAdminRepository.js", () => ({ default: Object.fromEntries(["getSettings", "saveSettings", "recordUsage", "latestCountedSince", "countUsage", "countByDay", "countFailures", "distinctUsers", "listCategories", "saveCategory", "removeCategory", "listSources", "findSource", "createSource", "updateSource", "removeSource"].map((n) => [n, vi.fn()])) }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));
vi.mock("../../src/utils/geocode.js", () => ({ getLocationFromNameLocation: vi.fn(), getProvinceFromCoordinates: vi.fn() }));
vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const repo = async (name) => (await import(`../../src/repositories/${name}.js`)).default;
const mocks = { data: await repo("accessibilityRepository"), admin: await repo("accessibilityAdminRepository") };
const users = await repo("userRepository");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { getLocationFromNameLocation } = await import("../../src/utils/geocode.js");
const { default: axios } = await import("axios");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const store = createAccessibilityStore();
const sendMessage = vi.fn();
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const send = (method, path, who, body) => {
    const r = request(app)[method](path).set("Accept-Language", "en");
    if (who) r.set("Authorization", `Bearer ${generateAccessToken({ _id: who })}`);
    return body === undefined ? r : r.send(body);
};
const aiSays = (value) => sendMessage.mockResolvedValue({ text: typeof value === "string" ? value : JSON.stringify(value) });
const ANSWER = { summary: "Step information is missing.", requirements: [{ key: "wheelchair", explanation: "Mapped as limited.", difficulty: "Some parts may be hard." }, { key: "quiet", explanation: "This place is certified accessible." }], custom: [], difficulties: ["12 steps are mapped."] };
const prefer = (requirements, customRequirements = [], who = OWNER) => send("put", "/accessibility/preferences", who, { requirements, customRequirements });
const assess = (body = { name: "Bảo tàng Chăm", province: "Đà Nẵng" }, who = OWNER) => send("post", "/accessibility/assessments", who, body);
const byKey = (body) => Object.fromEntries(body.requirements.map((r) => [r.key, r]));
const admin = (method, path, body) => send(method, `/admin/accessibility${path}`, ADMIN, body);
const newSource = async (extra = {}) => (await admin("post", "/sources", { name: "City tourism office", url: "https://example.org/access", ...extra })).body.source;
const newPlace = async (name = "Cầu Rồng", province = "Đà Nẵng") => (await admin("post", "/destinations", { name, province })).body.destination;
const recordFacts = (place, facts) => admin("put", `/destinations/${place.id}/facts`, { facts });
// a place with verified facts and no map lookup
const verifiedPlace = async (name, facts) => {
    const source = store.state.sources[0]?._id ?? (await newSource()).id;
    const place = await newPlace(name);
    await recordFacts(place, facts.map(([category, status, note]) => ({ category, status, note, sourceId: source })));
    return place;
};
const noOpenData = () => (store.state.settings = { openDataEnabled: false });

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install(mocks);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    users.findById.mockImplementation(async (id) => account(id));
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    getLocationFromNameLocation.mockResolvedValue(AT);
    axios.post.mockResolvedValue({ data: { elements: ELEMENTS } });
    aiSays(ANSWER);
});

describe("preferences", () => {
    it("need sign-in", async () => {
        expect((await send("get", "/accessibility/preferences", null)).status).toBe(401);
        expect((await assess(undefined, null)).status).toBe(401);
    });

    it("are saved per person and read by nobody else", async () => {
        const res = await prefer(["quiet", "wheelchair"], ["  Benches to rest ", "benches to rest", " "]);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ requirements: ["wheelchair", "quiet"], customRequirements: ["benches to rest"] });
        expect((await send("get", "/accessibility/preferences", OWNER)).body.requirements).toEqual(["wheelchair", "quiet"]);
        expect((await send("get", "/accessibility/preferences", OTHER)).body).toEqual({ requirements: [], customRequirements: [], updatedAt: null });
    });

    it.each([
        [{ requirements: ["flying"] }],
        [{ requirements: "wheelchair" }],
        [{ customRequirements: [1] }],
        [{ customRequirements: ["x".repeat(121)] }],
        [{ customRequirements: ["a", "b", "c", "d", "e", "f"] }],
    ])("refuse %j", async (body) => {
        const res = await send("put", "/accessibility/preferences", OWNER, body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe("INVALID_PREFERENCES");
    });

    it("offer only the categories the admin left on", async () => {
        await admin("patch", "/categories/quiet", { enabled: false });
        const res = await send("get", "/accessibility/categories", OWNER);
        expect(res.body.categories.map((c) => c.key)).not.toContain("quiet");
        expect(res.body.categories).toHaveLength(7);
    });
});

describe("assessing a place", () => {
    it("states only what the map recorded and marks the rest unknown", async () => {
        await prefer(["wheelchair", "step_free", "elevator", "public_transport", "accessible_restroom", "family_friendly", "quiet", "short_walking"]);
        const res = await assess();
        expect(res.status).toBe(201);
        const found = byKey(res.body);
        expect(found.wheelchair).toMatchObject({ status: "partial", basis: "open_data", explanation: "Mapped as limited.", difficulty: "Some parts may be hard." });
        expect(found.accessible_restroom.status).toBe("met");
        expect(found.family_friendly.status).toBe("met");
        expect(found.public_transport).toMatchObject({ status: "met", basis: "nearby" });
        // stairs or a lift AROUND the place say nothing about the place itself
        for (const key of ["step_free", "elevator", "quiet", "short_walking"]) expect(found[key]).toMatchObject({ status: "unknown", evidence: [] });
        // a claim of certification from the AI is dropped
        expect(found.quiet.explanation).toBe("");
        expect(res.body.overall).toBe("partial");
        expect(res.body.confidenceLevel).toBe("low");
        expect(res.body.aiStatus).toBe("used");
        expect(res.body.analysis.observations.map((o) => o.type)).toEqual(["place_steps", "elevation", "nearest_stop", "steps_nearby", "elevator_nearby"]);
        expect(res.body.analysis.missing.map((m) => m.key)).toContain("step_free");
        expect(res.body.sourceReferences).toEqual([expect.objectContaining({ kind: "open_data", name: "OpenStreetMap", url: "https://www.openstreetmap.org/way/1" })]);
        expect(store.state.usage).toMatchObject([{ kind: "assess", status: "ok", userId: OWNER }]);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi", target: "accessibility assessment" }));
        // nothing about who is asking goes to the providers
        expect(sendMessage.mock.calls[0][0]).not.toContain(OWNER);
    });

    it("does not ask the AI when nothing at all is recorded", async () => {
        axios.post.mockResolvedValue({ data: { elements: [] } });
        await prefer(["wheelchair"]);
        const res = await assess();
        expect(res.body).toMatchObject({ overall: "unknown", confidence: 0, confidenceLevel: "low", summary: "", aiStatus: "not_needed", sourceReferences: [] });
        expect(res.body.analysis.openDataStatus).toBe("no_match");
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it("says so when the place cannot be located or the map service is down", async () => {
        await prefer(["wheelchair"]);
        getLocationFromNameLocation.mockResolvedValueOnce(undefined);
        expect((await assess({ name: "Nowhere" })).body.analysis.openDataStatus).toBe("not_located");
        axios.post.mockRejectedValue(new Error("timeout"));
        const res = await assess({ name: "Somewhere" });
        expect(res.status).toBe(201);
        expect(res.body.analysis.openDataStatus).toBe("unavailable");
        expect(res.body.overall).toBe("unknown");
        expect(store.state.usage).toContainEqual(expect.objectContaining({ kind: "open_data", status: "failed", code: "OPEN_DATA_UNAVAILABLE" }));
        expect(new Date(res.body.expiresAt) - new Date(res.body.assessedAt)).toBeLessThanOrEqual(10 * 60 * 1000);
    });

    it("keeps the last map data when a refresh fails", async () => {
        await prefer(["wheelchair"]);
        await assess();
        store.state.destinations[0].openData.fetchedAt = new Date(Date.now() - 30 * 864e5);
        axios.post.mockResolvedValue({ data: "not json" });
        expect(byKey((await assess()).body).wheelchair.status).toBe("partial");
    });

    it("reuses a fresh assessment and makes a new one when the facts change", async () => {
        await prefer(["wheelchair"]);
        const first = await assess();
        const again = await assess();
        expect(again.body).toMatchObject({ id: first.body.id, cached: true });
        expect(sendMessage).toHaveBeenCalledTimes(1);
        expect(axios.post).toHaveBeenCalledTimes(1);

        const source = await newSource();
        const place = (await admin("get", "/destinations")).body.destinations[0];
        await recordFacts(place, [{ category: "wheelchair", status: "yes", note: "Ramp at the east gate", sourceId: source.id }]);
        const changed = await assess();
        expect(changed.body.cached).toBe(false);
        expect(byKey(changed.body).wheelchair).toMatchObject({ status: "met", basis: "verified", conflict: true });
        expect(changed.body.sourceReferences.map((s) => s.kind).sort()).toEqual(["open_data", "verified"]);
    });

    it("judges a custom requirement only with a cited fact", async () => {
        await prefer([], ["A place to change a baby", "Braille signs"]);
        sendMessage.mockImplementation(async (prompt) => {
            const id = /"id":"(f\d+)","category":"family_friendly"/.exec(prompt)[1];
            return { text: JSON.stringify({ summary: "See below.", custom: [{ index: 0, status: "met", factIds: [id], explanation: "A changing table is mapped." }, { index: 1, status: "met", factIds: ["f99"], explanation: "Surely." }] }) };
        });
        const res = await assess();
        expect(res.body.custom).toEqual([
            expect.objectContaining({ status: "met", basis: "ai", explanation: "A changing table is mapped." }),
            { text: "Braille signs", status: "unknown", basis: null, evidence: [], explanation: "" },
        ]);
        expect(res.body.overall).toBe("partial");
    });

    it.each([
        ["no text", () => sendMessage.mockResolvedValue({}), "blocked"],
        ["no summary", () => aiSays({ requirements: [] }), "blocked"],
        ["an outage", () => sendMessage.mockRejectedValue(Object.assign(new Error("busy"), { body: { code: "AI_BUSY" } })), "failed"],
        ["an unexpected error", () => sendMessage.mockRejectedValue(new Error("boom")), "failed"],
    ])("still answers from the facts after %s from the AI", async (_label, arrange, status) => {
        arrange();
        await prefer(["wheelchair"]);
        const res = await assess();
        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({ aiStatus: "failed", summary: "" });
        expect(byKey(res.body).wheelchair.status).toBe("partial");
        expect(store.state.usage.at(-1).status).toBe(status);
    });

    it("needs requirements, a place and a switched on feature", async () => {
        expect((await assess()).body.code).toBe("NO_REQUIREMENTS");
        expect((await assess({ requirements: ["quiet"] })).body.code).toBe("INVALID_PLACE");
        expect((await assess({ requirements: ["quiet"], destinationId: "nope" })).status).toBe(404);
        store.state.settings = { enabled: false };
        const res = await assess({ name: "X", requirements: ["quiet"] });
        expect(res.status).toBe(503);
        expect(res.body.code).toBe("ACCESSIBILITY_DISABLED");
    });

    it("leaves out a saved requirement the admin switched off since", async () => {
        noOpenData();
        await prefer(["wheelchair", "quiet"]);
        await admin("patch", "/categories/quiet", { enabled: false });
        const res = await assess();
        expect(res.body.requirements.map((r) => r.key)).toEqual(["wheelchair"]);
        expect(axios.post).not.toHaveBeenCalled();
    });

    it("stops at the person's quota", async () => {
        store.state.settings = { hourlyLimit: 1, dailyLimit: 1 };
        await prefer(["wheelchair"]);
        expect((await assess()).status).toBe(201);
        const res = await assess({ name: "Another place" });
        expect(res.status).toBe(429);
        expect(res.body).toMatchObject({ code: "ACCESSIBILITY_RATE_LIMITED", limit: 1 });
        expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
        expect(store.state.usage.at(-1).status).toBe("rate_limited");
    });

    it("keeps an assessment private to its owner", async () => {
        await prefer(["wheelchair"]);
        const { body } = await assess();
        expect((await send("get", `/accessibility/assessments/${body.id}`, OWNER)).body).toMatchObject({ id: body.id, stale: false });
        expect((await send("get", `/accessibility/assessments/${body.id}`, OTHER)).status).toBe(404);
        expect((await send("get", "/accessibility/assessments/nope", OWNER)).status).toBe(404);
    });

    it("never shows a typed name that no source knows to somebody else", async () => {
        noOpenData();
        const { body } = await assess({ name: "My aunt's house", requirements: ["quiet"] });
        const id = body.destination.id;
        expect((await send("get", "/accessibility/destinations", OWNER)).body.destinations).toHaveLength(1);
        expect((await send("get", "/accessibility/destinations", OTHER)).body.destinations).toEqual([]);
        expect((await send("get", `/accessibility/destinations/${id}`, OTHER)).status).toBe(404);
        expect((await assess({ destinationId: id, requirements: ["quiet"] }, OTHER)).status).toBe(404);
        expect((await admin("get", "/destinations")).body.destinations).toEqual([]);
    });
});

describe("browsing, alternatives and comparison", () => {
    beforeEach(noOpenData);

    it("filters places by recorded features and shows their details", async () => {
        const good = await verifiedPlace("Good place", [["wheelchair", "yes"], ["quiet", "yes"]]);
        await verifiedPlace("Hard place", [["wheelchair", "no"]]);
        const res = await send("get", "/accessibility/destinations?features=wheelchair&province=Đà Nẵng&q=place", OWNER);
        expect(res.body.destinations).toEqual([expect.objectContaining({ id: good.id, features: ["wheelchair", "quiet"], barriers: [], verified: true, unverified: [] })]);
        const detail = await send("get", `/accessibility/destinations/${good.id}`, OWNER);
        expect(detail.body.analysis.features.map((f) => f.key)).toEqual(["wheelchair", "quiet"]);
        expect(detail.body.analysis.missing).toHaveLength(6);
        expect(detail.body.sourceReferences[0]).toMatchObject({ kind: "verified", name: "City tourism office" });
    });

    it("suggests places of the province that have more of what is asked, and compares", async () => {
        const good = await verifiedPlace("Good place", [["wheelchair", "yes"], ["quiet", "yes"]]);
        const hard = await verifiedPlace("Hard place", [["wheelchair", "no"]]);
        const res = await assess({ destinationId: hard.id, requirements: ["wheelchair", "quiet"] });
        expect(res.body.overall).toBe("barriers");
        expect(res.body.alternatives).toEqual([expect.objectContaining({ id: good.id, met: 2, total: 2, overall: "compatible" })]);

        aiSays({ summary: "ok", custom: [] });
        const compared = await send("post", "/accessibility/compare", OWNER, { destinationIds: [hard.id, good.id], requirements: ["wheelchair"], customRequirements: ["Shade"] });
        expect(compared.status).toBe(200);
        expect(compared.body.best).toBe(good.id);
        expect(compared.body.criteria).toEqual([{ key: "wheelchair", results: ["not_met", "met"], bases: ["verified", "verified"] }, { key: "custom:0", label: "Shade", results: ["unknown", "unknown"], bases: [null, null] }]);
    });

    it("names no winner when nothing is known", async () => {
        const a = await newPlace("A");
        const b = await newPlace("B");
        const res = await send("post", "/accessibility/compare", OWNER, { destinationIds: [a.id, b.id], requirements: ["quiet"] });
        expect(res.body.best).toBeNull();
    });

    it.each([[undefined], [["x"]], [["a", "a"]], [["1", "2", "3", "4", "5"]]])("refuses to compare %j", async (destinationIds) => {
        const res = await send("post", "/accessibility/compare", OWNER, { destinationIds, requirements: ["quiet"] });
        expect(res.body.code).toBe("INVALID_COMPARISON");
    });

    it("stops using a fact that is too old or whose source was revoked", async () => {
        const place = await verifiedPlace("Old", [["wheelchair", "yes"], ["quiet", "yes"]]);
        store.state.destinations[0].facts[0].verifiedAt = new Date(Date.now() - 400 * 864e5);
        let detail = (await send("get", `/accessibility/destinations/${place.id}`, OWNER)).body;
        expect(detail.analysis.missing).toContainEqual({ key: "wheelchair", outdated: true });
        await admin("patch", `/sources/${store.state.sources[0]._id}`, { status: "revoked" });
        detail = (await send("get", `/accessibility/destinations/${place.id}`, OWNER)).body;
        expect(detail.analysis.features).toEqual([]);
    });
});

describe("admin", () => {
    it("is for admins only", async () => {
        expect((await send("get", "/admin/accessibility", OWNER)).status).toBe(403);
    });

    it("sees counts, failures and settings, never a person's needs", async () => {
        await prefer(["wheelchair"], ["secret need"]);
        sendMessage.mockRejectedValueOnce(Object.assign(new Error("busy"), { body: { code: "AI_BUSY" } }));
        await assess();
        await assess({ name: "Second" });
        const res = await admin("get", "?days=7");
        expect(res.body.stats).toMatchObject({ activeUsers: 1, requests: { total: 2, ok: 1, failed: 1, rateLimited: 0, openDataFailures: 0 }, failureRate: 0.5 });
        expect(res.body.failures).toEqual([{ code: "AI_BUSY", count: 1 }]);
        expect(res.body.daily).toHaveLength(7);
        expect(JSON.stringify(res.body)).not.toContain("secret need");
        expect((await admin("get", "")).body.period.days).toBe(14);
        expect((await admin("get", "?days=5")).body.code).toBe("INVALID_PERIOD");
    });

    it("counts the rate limited requests of a day", async () => {
        store.state.usage.push({ userId: OWNER, kind: "assess", status: "rate_limited", code: "hour", createdAt: new Date() });
        const res = await admin("get", "");
        expect(res.body.stats.requests.rateLimited).toBe(1);
        expect(res.body.stats.failureRate).toBeNull();
    });

    it("changes the settings and logs it", async () => {
        const res = await admin("put", "/settings", { enabled: false, hourlyLimit: 5, preferredModel: "model-b", cacheDays: 2, openDataEnabled: false });
        expect(res.body.settings).toMatchObject({ enabled: false, hourlyLimit: 5, preferredModel: "model-b", cacheDays: 2, openDataEnabled: false, updatedBy: "u9" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateAccessibility", level: "warning" }));
        expect((await admin("put", "/settings", { hourlyLimit: 5 })).body.message).toBe("Settings unchanged");
    });

    it.each([
        [[], "INVALID_BODY"], [{}, "NO_SETTINGS"], [{ enabled: 1 }, "INVALID_SETTINGS"], [{ cacheDays: 0 }, "INVALID_SETTINGS"],
        [{ preferredModel: "other" }, "INVALID_MODEL"], [{ preferredModel: 3 }, "INVALID_MODEL"], [{ hourlyLimit: 100 }, "INVALID_LIMITS"],
    ])("refuses the settings %j", async (body, code) => {
        expect((await admin("put", "/settings", body)).body.code).toBe(code);
    });

    it("adds, renames, switches and deletes categories", async () => {
        const created = await admin("post", "/categories", { labelEn: "Braille signs", labelVi: "Biển chữ nổi" });
        expect(created.body.categories.at(-1)).toMatchObject({ key: "custom_braille_signs", builtin: false, enabled: true });
        expect((await admin("post", "/categories", { labelEn: "Braille signs", labelVi: "x" })).body.code).toBe("CATEGORY_EXISTS");
        expect((await admin("post", "/categories", { labelEn: "!!", labelVi: "x" })).body.code).toBe("INVALID_CATEGORY");
        expect((await admin("post", "/categories", { labelEn: "a" })).body.code).toBe("INVALID_CATEGORY");
        expect((await admin("post", "/categories", { labelEn: "b", labelVi: "b", order: -1 })).body.code).toBe("INVALID_CATEGORY");

        const renamed = await admin("patch", "/categories/custom_braille_signs", { labelEn: "Braille", order: 0 });
        expect(renamed.body.categories[0]).toMatchObject({ labelEn: "Braille", labelVi: "Biển chữ nổi" });
        // the label of a custom category travels with the assessment
        noOpenData();
        const res = await assess({ name: "X", requirements: ["custom_braille_signs"] });
        expect(res.body.requirements[0].label).toBe("Braille");

        expect((await admin("patch", "/categories/quiet", { labelEn: "no" })).body.code).toBe("INVALID_CATEGORY");
        expect((await admin("patch", "/categories/quiet", { enabled: "no" })).body.code).toBe("INVALID_CATEGORY");
        expect((await admin("patch", "/categories/nope", { enabled: false })).status).toBe(404);
        expect((await admin("delete", "/categories/quiet")).body.code).toBe("BUILTIN_CATEGORY");
        expect((await admin("delete", "/categories/nope")).status).toBe(404);
        expect((await admin("delete", "/categories/custom_braille_signs")).body.categories).toHaveLength(8);
        expect((await admin("get", "/categories")).body.categories).toHaveLength(8);
    });

    it("limits the extra categories", async () => {
        store.state.categories = Array.from({ length: 20 }, (_, i) => ({ key: `custom_${i}`, labelEn: `${i}`, labelVi: `${i}` }));
        expect((await admin("post", "/categories", { labelEn: "one more", labelVi: "x" })).body.code).toBe("TOO_MANY_CATEGORIES");
    });

    it("manages verified sources", async () => {
        const source = await newSource({ publisher: "City", validForDays: 30 });
        expect(source).toMatchObject({ status: "active", validForDays: 30 });
        for (const body of [{}, { name: "a", url: "javascript:alert(1)" }, { name: "a", validForDays: 0 }, { name: "a", status: "x" }]) {
            expect((await admin("post", "/sources", body)).body.code).toBe("INVALID_SOURCE");
        }
        expect((await admin("patch", `/sources/${source.id}`, { name: "Renamed" })).body.source).toMatchObject({ name: "Renamed", validForDays: 30 });
        expect((await admin("patch", "/sources/nope", {})).status).toBe(404);
        const place = await newPlace();
        await recordFacts(place, [{ category: "quiet", status: "yes", sourceId: source.id, verifiedAt: "2026-01-01" }]);
        expect((await admin("delete", `/sources/${source.id}`)).body.code).toBe("SOURCE_IN_USE");
        await recordFacts(place, []);
        expect((await admin("delete", `/sources/${source.id}`)).status).toBe(200);
        expect((await admin("get", "/sources")).body.sources).toEqual([]);
    });

    it("accepts only facts that come from an active source", async () => {
        const source = await newSource();
        const place = await newPlace();
        const fact = { category: "quiet", status: "yes", sourceId: source.id };
        for (const [facts, code] of [
            ["x", "INVALID_FACTS"],
            [[{ ...fact, category: "nope" }], "INVALID_FACTS"],
            [[{ ...fact, status: "maybe" }], "INVALID_FACTS"],
            [[{ ...fact, sourceId: undefined }], "SOURCE_REQUIRED"],
            [[{ ...fact, verifiedAt: "2999-01-01" }], "INVALID_FACTS"],
            [[{ ...fact, verifiedAt: "soon" }], "INVALID_FACTS"],
        ]) {
            expect((await recordFacts(place, facts)).body.code).toBe(code);
        }
        expect((await recordFacts({ id: "nope" }, [])).status).toBe(404);
    });

    it("publishes a typed place when an admin records it, and deletes a place with its assessments", async () => {
        noOpenData();
        await assess({ name: "Chợ Hàn", province: "Đà Nẵng", requirements: ["quiet"] });
        const place = await newPlace("Chợ Hàn");
        expect((await admin("get", "/destinations?q=Chợ")).body.destinations).toHaveLength(1);
        expect((await admin("delete", `/destinations/${place.id}`)).status).toBe(200);
        expect(store.state.assessments).toEqual([]);
    });
});
