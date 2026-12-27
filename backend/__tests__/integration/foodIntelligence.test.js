// AI-010 AI Food & Menu Intelligence, over HTTP: photo analysis with a fake AI vision answer, the confirmed / estimated
// split, dietary compatibility, privacy between accounts, the photo's retention, questions, saved dishes and admin.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, createFoodStore, GIF, JPEG, MENU, OTHER, OWNER, TRIP } from "../helpers/foodStore.js";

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
vi.mock("../../src/repositories/menuImageRepository.js", () => ({ default: { save: vi.fn(), findById: vi.fn(), openDownloadStream: vi.fn(), remove: vi.fn() } }));
vi.mock("../../src/repositories/menuAnalysisRepository.js", () => ({ default: { create: vi.fn(), update: vi.fn(), findOwned: vi.fn(), listByUser: vi.fn(), countByUser: vi.fn(), remove: vi.fn(), listImagesOlderThan: vi.fn(), countImages: vi.fn(), createDishes: vi.fn(), listDishes: vi.fn(), findDishOwned: vi.fn(), addQuestion: vi.fn() } }));
vi.mock("../../src/repositories/foodPreferenceRepository.js", () => ({ default: { findByUser: vi.fn(), save: vi.fn() } }));
vi.mock("../../src/repositories/savedDishRepository.js", () => ({ default: { listByUser: vi.fn(), countByUser: vi.fn(), save: vi.fn(), findByDishIds: vi.fn(), removeOwned: vi.fn() } }));
vi.mock("../../src/repositories/foodIntelligenceRepository.js", () => ({ default: { getSettings: vi.fn(), saveSettings: vi.fn(), recordUsage: vi.fn(), latestCountedSince: vi.fn(), countUsage: vi.fn(), countByDay: vi.fn(), countFailures: vi.fn(), distinctUsers: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const repo = async (name) => (await import(`../../src/repositories/${name}.js`)).default;
const mocks = {
    image: await repo("menuImageRepository"),
    menu: await repo("menuAnalysisRepository"),
    preference: await repo("foodPreferenceRepository"),
    saved: await repo("savedDishRepository"),
    food: await repo("foodIntelligenceRepository"),
};
const users = await repo("userRepository");
const trips = await repo("tripPlanRepository");
const members = await repo("tripMemberRepository");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { default: service } = await import("../../src/services/foodIntelligenceService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const store = createFoodStore();
const sendMessage = vi.fn();
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", `Bearer ${generateAccessToken({ _id: who })}`);
    return body === undefined ? r : r.send(body);
};
const aiSays = (value) => sendMessage.mockResolvedValue({ text: typeof value === "string" ? value : JSON.stringify(value) });
const upload = (who = OWNER, buffer = JPEG, fields = {}) => {
    const r = send("post", "/food-intelligence/analyze", who);
    for (const [key, value] of Object.entries(fields)) r.field(key, value);
    return buffer ? r.attach("image", buffer, "menu.jpg") : r.field("tripPlanId", "");
};
const analysed = async () => {
    aiSays(MENU);
    return (await upload()).body;
};
const prefer = (preferenceType, excludedIngredients = [], who = OWNER) => send("put", "/food-intelligence/preferences", who, { preferenceType, excludedIngredients });
const byName = (body) => Object.fromEntries(body.dishes.map((dish) => [dish.name, dish]));

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install(mocks);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    users.findById.mockImplementation(async (id) => account(id));
    trips.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP && String(userId) === OWNER ? { _id: TRIP, userId: OWNER } : null));
    trips.findById.mockImplementation(async (id) => (id === TRIP ? { _id: TRIP, userId: OWNER } : null));
    members.findOne.mockResolvedValue(null);
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    aiSays(MENU);
});

describe("analysing a menu photo", () => {
    it("needs sign-in", async () => {
        expect((await send("get", "/food-intelligence/analyses", null)).status).toBe(401);
        expect((await send("post", "/food-intelligence/analyze", null)).status).toBe(401);
    });

    it("reads dishes, prices and categories and keeps printed and guessed ingredients apart", async () => {
        const res = await upload();
        expect(res.status).toBe(201);
        expect(res.body.analysis).toMatchObject({ status: "completed", menuLanguage: "vi", dishCount: 3, hasImage: true, tripPlanId: null });
        expect(res.body.extractedText).toContain("Phở bò");
        const { "Phở bò": pho, "Bánh flan": flan } = byName(res.body);
        expect(pho).toMatchObject({ translatedName: "Beef pho", category: "Main", price: { text: "45.000đ", amount: 45000, currency: "VND" }, confidence: 0.92, requiresConfirmation: true });
        expect(pho.listedIngredients).toEqual([{ name: "beef" }]);
        // "herbs" was claimed as printed but is not on the menu: an estimate, not a fact
        expect(pho.inferredIngredients).toEqual([{ name: "herbs", certainty: "likely" }, { name: "fish sauce", certainty: "possible" }]);
        // a promise of safety from the AI is dropped
        expect(pho.uncertainties).toEqual(["Is the broth made with pork bones?"]);
        expect(flan.price).toBeNull();
        expect(flan.listedIngredients).toEqual([]);
        expect(flan.inferredIngredients).toEqual([{ name: "egg", certainty: "possible" }, { name: "milk", certainty: "likely" }]);

        // the photo goes to the AI as inline data
        const [parts] = sendMessage.mock.calls[0];
        expect(parts[0].inlineData).toEqual({ mimeType: "image/jpeg", data: JPEG.toString("base64") });
        expect(parts[1].text).toContain("OCR");
        expect(store.state.usage).toMatchObject([{ kind: "analyze", status: "ok", userId: OWNER }]);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi", target: "menu analysis" }));
    });

    it("asks the AI for, and records, the language of the person's app", async () => {
        const res = await upload().set("Accept-Language", "ja-JP,ja;q=0.9");
        expect(res.status).toBe(201);
        expect(sendMessage.mock.calls[0][0][1].text).toContain('"translatedName" in Japanese');
        expect(res.body.analysis.language).toBe("ja");
        expect(store.state.analyses).toMatchObject([{ language: "ja" }]);
    });

    it("can be linked to a trip the person may open, and only such a trip", async () => {
        expect((await upload(OWNER, JPEG, { tripPlanId: TRIP })).body.analysis.tripPlanId).toBe(TRIP);
        expect((await upload(OTHER, JPEG, { tripPlanId: TRIP })).status).toBe(404);
        expect((await upload(OWNER, JPEG, { tripPlanId: "nope" })).status).toBe(404);
        expect(store.state.images.size).toBe(1);
    });

    it.each([
        ["no image", null, 400, "IMAGE_MISSING"],
        ["an unsupported type", GIF, 400, "IMAGE_TYPE"],
        ["not an image", Buffer.from("hello world, not a picture"), 400, "IMAGE_TYPE"],
        ["a file over the admin's limit", Buffer.concat([JPEG, Buffer.alloc(2 * 1024 * 1024)]), 413, "IMAGE_TOO_LARGE"],
        ["a file over the hard limit", Buffer.concat([JPEG, Buffer.alloc(11 * 1024 * 1024)]), 413, "IMAGE_TOO_LARGE"],
    ])("refuses %s before asking the AI", async (_label, buffer, status, code) => {
        store.state.settings = { maxImageMb: 1 };
        const res = await upload(OWNER, buffer);
        expect(res.status).toBe(status);
        expect(res.body.code).toBe(code);
        expect(sendMessage).not.toHaveBeenCalled();
        expect(store.state.images.size).toBe(0);
    });

    it("refuses an unexpected file field", async () => {
        const res = await send("post", "/food-intelligence/analyze", OWNER).attach("photo", JPEG, "a.jpg");
        expect(res.body.code).toBe("UPLOAD_ERROR");
    });

    it.each([
        ["says it cannot read it", { readable: false }],
        ["finds no dish", { readable: true, dishes: [] }],
    ])("answers MENU_UNREADABLE when the AI %s, and keeps no photo", async (_label, answer) => {
        aiSays(answer);
        const res = await upload();
        expect(res.status).toBe(422);
        expect(res.body.code).toBe("MENU_UNREADABLE");
        expect(store.state.images.size).toBe(0);
        expect(store.state.analyses).toMatchObject([{ status: "failed", errorCode: "MENU_UNREADABLE", imageReference: null }]);
        expect(store.state.usage).toMatchObject([{ status: "unreadable" }]);
    });

    it.each([
        ["answers nonsense", () => aiSays("not json"), 502, "AI_INVALID_RESPONSE", "blocked"],
        ["answers nothing", () => sendMessage.mockResolvedValue({}), 502, "AI_INVALID_RESPONSE", "blocked"],
        ["is down", () => sendMessage.mockRejectedValue(new HttpError(503, "AI service unavailable", { code: "AI_TIMEOUT" })), 503, "AI_TIMEOUT", "failed"],
    ])("records the failure when the AI %s", async (_label, arrange, status, code, usage) => {
        arrange();
        const res = await upload();
        expect(res.status).toBe(status);
        expect(res.body.code).toBe(code);
        expect(store.state.usage).toMatchObject([{ status: usage, code }]);
        expect((await send("get", "/food-intelligence/analyses", OWNER)).body.analyses).toMatchObject([{ status: "failed", errorCode: code, hasImage: false }]);
    });

    it("can be switched off and is limited per person", async () => {
        store.state.settings = { enabled: false };
        expect((await upload()).body.code).toBe("FOOD_DISABLED");
        store.state.settings = { hourlyLimit: 1, dailyLimit: 1 };
        expect((await upload()).status).toBe(201);
        const res = await upload();
        expect(res.status).toBe(429);
        expect(res.body).toMatchObject({ code: "FOOD_RATE_LIMITED", scope: "day", limit: 1 });
        expect(res.body.retryAfterSeconds).toBeGreaterThan(80000);
        expect(store.state.usage.at(-1)).toMatchObject({ status: "rate_limited", code: "day" });
        expect((await upload(OTHER)).status).toBe(201);
    });

    it("uses the model and time limit the admin chose", async () => {
        store.state.settings = { preferredModel: "model-b", timeoutSeconds: 15 };
        await upload();
        expect(startChat).toHaveBeenCalledWith(expect.objectContaining({ preferredModel: "model-b", timeoutMs: 15000, responseMimeType: "application/json" }));
    });
});

describe("history and privacy", () => {
    it("lists, reads and deletes the person's own analyses with their photo", async () => {
        const { analysis, dishes } = await analysed();
        const list = await send("get", "/food-intelligence/analyses?page=1", OWNER);
        expect(list.body).toMatchObject({ page: 1, pages: 1, total: 1, limits: { enabled: true, maxImageMb: 5, retentionDays: 30 } });
        expect((await send("get", `/food-intelligence/analyses/${analysis.id}`, OWNER)).body.dishes).toHaveLength(3);

        const image = await send("get", `/food-intelligence/analyses/${analysis.id}/image`, OWNER);
        expect(image.status).toBe(200);
        expect(image.headers["cache-control"]).toBe("private, no-store");
        expect(image.headers["content-type"]).toBe("image/jpeg");

        for (const who of [OTHER, ADMIN]) {
            expect((await send("get", `/food-intelligence/analyses/${analysis.id}`, who)).status).toBe(404);
            expect((await send("get", `/food-intelligence/analyses/${analysis.id}/image`, who)).status).toBe(404);
            expect((await send("delete", `/food-intelligence/analyses/${analysis.id}`, who)).status).toBe(404);
            expect((await send("get", `/food-intelligence/dishes/${dishes[0].id}`, who)).status).toBe(404);
            expect((await send("post", `/food-intelligence/dishes/${dishes[0].id}/save`, who)).status).toBe(404);
            expect((await send("get", "/food-intelligence/analyses", who)).body.analyses).toEqual([]);
        }
        expect((await send("get", "/food-intelligence/analyses/not-an-id", OWNER)).status).toBe(404);

        expect((await send("delete", `/food-intelligence/analyses/${analysis.id}`, OWNER)).status).toBe(200);
        expect(store.state.images.size).toBe(0);
        expect(store.state.dishes).toEqual([]);
    });

    it("keeps the analysis when its photo cannot be deleted, unless the photo is already gone", async () => {
        const { analysis } = await analysed();
        mocks.image.remove.mockRejectedValueOnce(new Error("database down"));
        expect((await send("delete", `/food-intelligence/analyses/${analysis.id}`, OWNER)).status).toBe(500);
        expect(store.state.analyses).toHaveLength(1);
        mocks.image.remove.mockRejectedValueOnce(new Error("File not found for id x"));
        expect((await send("delete", `/food-intelligence/analyses/${analysis.id}`, OWNER)).status).toBe(200);
    });

    it("deletes photos past their retention and stops serving them, keeping the dishes", async () => {
        const { analysis } = await analysed();
        store.state.analyses[0].createdAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
        expect((await send("get", `/food-intelligence/analyses/${analysis.id}/image`, OWNER)).status).toBe(404);
        expect((await send("get", `/food-intelligence/analyses/${analysis.id}`, OWNER)).body.analysis).toMatchObject({ hasImage: false, imageExpiresAt: null });

        mocks.image.remove.mockRejectedValueOnce(new Error("busy"));
        expect(await service.purgeExpiredImages()).toBe(0);
        expect(await service.purgeExpiredImages()).toBe(1);
        expect(store.state.images.size).toBe(0);
        expect(store.state.analyses[0].imageReference).toBeNull();
        expect(store.state.dishes).toHaveLength(3);
    });
});

describe("dietary compatibility", () => {
    it("saves the preferences, without duplicates", async () => {
        const res = await prefer(["vegan", "halal", "vegan"], ["Peanut", " peanut ", ""]);
        expect(res.body).toMatchObject({ preferenceType: ["vegan", "halal"], excludedIngredients: ["peanut"] });
        expect((await send("get", "/food-intelligence/preferences", OWNER)).body.preferenceType).toEqual(["vegan", "halal"]);
        expect((await send("get", "/food-intelligence/preferences", OTHER)).body).toEqual({ preferenceType: [], excludedIngredients: [], updatedAt: null });
    });

    it.each([
        [{ preferenceType: ["carnivore"] }],
        [{ preferenceType: "vegan" }],
        [{ excludedIngredients: [1] }],
        [{ excludedIngredients: ["x".repeat(41)] }],
        [{ excludedIngredients: Array.from({ length: 31 }, (_, i) => `item ${i}`) }],
    ])("refuses preferences %j", async (body) => {
        const res = await send("put", "/food-intelligence/preferences", OWNER, body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe("INVALID_PREFERENCES");
    });

    it("says why a dish does not match, what is only a guess and what to order instead", async () => {
        const { analysis } = await analysed();
        const read = async () => byName((await send("get", `/food-intelligence/analyses/${analysis.id}`, OWNER)).body);

        expect((await read())["Phở bò"].compatibility).toEqual({ status: "not_checked", reasons: [] });

        await prefer(["vegetarian"]);
        let dishes = await read();
        expect(dishes["Phở bò"].compatibility.status).toBe("conflict");
        expect(dishes["Phở bò"].compatibility.reasons[0]).toMatchObject({ preference: "vegetarian", ingredient: "beef", source: "menu" });
        expect(dishes["Phở bò"].alternatives.map((d) => d.name)).toEqual(["Đậu hũ sốt cà", "Bánh flan"]);
        expect(dishes["Đậu hũ sốt cà"].compatibility.status).toBe("no_conflict_found");
        expect(dishes["Đậu hũ sốt cà"].alternatives).toEqual([]);

        // a guessed ingredient is only a possible conflict
        await prefer(["vegan"]);
        dishes = await read();
        expect(dishes["Bánh flan"].compatibility).toMatchObject({ status: "possible_conflict" });
        expect(dishes["Bánh flan"].compatibility.reasons.every((r) => r.source === "inferred")).toBe(true);

        await prefer(["halal"]);
        dishes = await read();
        expect(dishes["Phở bò"].compatibility.status).toBe("possible_conflict");
        expect(dishes["Phở bò"].compatibility.reasons[0]).toMatchObject({ needsCertification: true });

        // a custom word printed in the menu name is confirmed by the menu itself
        await prefer([], ["đậu hũ"]);
        dishes = await read();
        expect(dishes["Đậu hũ sốt cà"].compatibility).toMatchObject({ status: "conflict" });
    });
});

describe("questions about a dish", () => {
    const first = async () => (await analysed()).dishes[0].id;
    const ask = (id, question) => send("post", `/food-intelligence/dishes/${id}/questions`, OWNER, { question });

    it("answers and keeps the conversation", async () => {
        const id = await first();
        aiSays({ answer: "The menu lists beef. I cannot guarantee it is free of pork: ask the restaurant." });
        const res = await ask(id, "Is there pork?");
        expect(res.status).toBe(201);
        expect(res.body.questions).toMatchObject([{ question: "Is there pork?" }]);
        expect(sendMessage.mock.calls.at(-1)[0]).toContain('"ingredientsOnlyEstimated":["herbs","fish sauce"]');
        const dish = await send("get", `/food-intelligence/dishes/${id}`, OWNER);
        expect(dish.body.questions).toHaveLength(1);
        expect(dish.body.dish.name).toBe("Phở bò");
        expect(store.state.usage.at(-1)).toMatchObject({ kind: "question", status: "ok" });
    });

    it.each(["It is completely safe to eat.", "This dish is allergen-free.", "It does not contain any nuts.", "Món này hoàn toàn an toàn.", ""])(
        "never shows the promise %j",
        async (answer) => {
            const id = await first();
            aiSays({ answer });
            expect((await ask(id, "Safe?")).body.code).toBe("AI_INVALID_RESPONSE");
            expect(store.state.dishes[0].metadata.questions).toEqual([]);
        },
    );

    it.each(["", "   ", "x".repeat(301), 7])("refuses the question %j", async (question) => {
        const res = await ask(await first(), question);
        expect(res.body.code).toBe("INVALID_QUESTION");
    });
});

describe("the personal collection", () => {
    it("saves once, survives deleting the analysis and can be removed", async () => {
        const { analysis, dishes } = await analysed();
        const save = () => send("post", `/food-intelligence/dishes/${dishes[0].id}/save`, OWNER);
        const res = await save();
        expect(res.status).toBe(201);
        await save();
        expect(store.state.saved).toHaveLength(1);
        expect((await send("get", `/food-intelligence/analyses/${analysis.id}`, OWNER)).body.dishes[0].savedId).toBe(res.body.saved.id);

        await send("delete", `/food-intelligence/analyses/${analysis.id}`, OWNER);
        await prefer(["vegan"]);
        const list = await send("get", "/food-intelligence/saved-dishes", OWNER);
        expect(list.body.dishes).toMatchObject([{ name: "Phở bò", listedIngredients: [{ name: "beef" }], compatibility: { status: "conflict" } }]);
        expect((await send("get", "/food-intelligence/saved-dishes", OTHER)).body.dishes).toEqual([]);
        expect((await send("delete", `/food-intelligence/saved-dishes/${res.body.saved.id}`, OTHER)).status).toBe(404);
        expect((await send("delete", "/food-intelligence/saved-dishes/bad", OWNER)).status).toBe(404);
        expect((await send("delete", `/food-intelligence/saved-dishes/${res.body.saved.id}`, OWNER)).status).toBe(200);
    });

    it("has a maximum size", async () => {
        const { dishes } = await analysed();
        mocks.saved.countByUser.mockResolvedValue(500);
        const res = await send("post", `/food-intelligence/dishes/${dishes[0].id}/save`, OWNER);
        expect(res.body.code).toBe("COLLECTION_FULL");
    });
});

describe("admin", () => {
    it("is for admins only", async () => {
        expect((await send("get", "/admin/food-intelligence", OWNER)).status).toBe(403);
        expect((await send("put", "/admin/food-intelligence/settings", OWNER, { enabled: false })).status).toBe(403);
    });

    it("shows counts, errors and processing time only", async () => {
        await analysed();
        aiSays({ readable: false });
        await upload();
        sendMessage.mockRejectedValue(new HttpError(503, "down", { code: "AI_BUSY" }));
        await upload(OTHER);
        store.state.usage.push({ userId: OWNER, kind: "question", status: "rate_limited", code: "hour", createdAt: new Date() });

        const res = await send("get", "/admin/food-intelligence?days=7", ADMIN);
        expect(res.status).toBe(200);
        expect(res.body.stats).toMatchObject({ activeUsers: 2, storedImages: 1, failureRate: 0.333, requests: { total: 4, ok: 1, unreadable: 1, failed: 1, rateLimited: 1, analyses: 3, questions: 1 } });
        expect(res.body.stats.avgLatencyMs).toEqual(expect.any(Number));
        expect(res.body.daily).toHaveLength(7);
        expect(res.body.daily.at(-1)).toMatchObject({ total: 4, ok: 1, failed: 2, rateLimited: 1 });
        expect(res.body.failures).toContainEqual({ code: "AI_BUSY", count: 1 });
        expect(res.body.provider).toEqual({ name: "Google Gemini", configured: true, models: ["model-a", "model-b", "model-c"] });
        expect(JSON.stringify(res.body)).not.toMatch(/Phở|beef|test-gemini-key/);
    });

    it("has no rates before anything happened and refuses other periods", async () => {
        const res = await send("get", "/admin/food-intelligence", ADMIN);
        expect(res.body.stats).toMatchObject({ failureRate: null, avgLatencyMs: null });
        expect(res.body.period.days).toBe(14);
        expect((await send("get", "/admin/food-intelligence?days=5", ADMIN)).body.code).toBe("INVALID_PERIOD");
    });

    it("changes the upload limits, retention and model, and logs it", async () => {
        const body = { enabled: false, maxImageMb: 8, retentionDays: 7, preferredModel: "model-c" };
        const res = await send("put", "/admin/food-intelligence/settings", ADMIN, body);
        expect(res.body.settings).toMatchObject({ ...body, updatedBy: "u9" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateFoodIntelligence", level: "warning" }));
        expect((await send("put", "/admin/food-intelligence/settings", ADMIN, body)).body.message).toBe("Settings unchanged");
    });

    it.each([
        [{ maxImageMb: 11 }, "INVALID_SETTINGS"],
        [{ retentionDays: 0 }, "INVALID_SETTINGS"],
        [{ enabled: 1 }, "INVALID_SETTINGS"],
        [{ preferredModel: "gpt" }, "INVALID_MODEL"],
        [{ preferredModel: 3 }, "INVALID_MODEL"],
        [{}, "NO_SETTINGS"],
        [{ hourlyLimit: 100 }, "INVALID_LIMITS"],
        [[1], "INVALID_BODY"],
    ])("refuses settings %j", async (body, code) => {
        const res = await send("put", "/admin/food-intelligence/settings", ADMIN, body);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(code);
    });
});
