// AI-014 AI Landmark Recognition, over HTTP: a fake vision provider and a fake encyclopedia; confidence, several
// candidates, unknown photos, grounded facts only, questions, history, the saved collection, privacy and admin.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, createLandmarkStore, GIF, JPEG, OTHER, OWNER, TRIP } from "../helpers/landmarkStore.js";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
const fns = (names) => ({ default: Object.fromEntries(names.split(" ").map((name) => [name, vi.fn()])) });
vi.mock("../../src/repositories/userRepository.js", () => fns("findById updateById"));
vi.mock("../../src/repositories/tripPlanRepository.js", () => fns("findOwnedById findById"));
vi.mock("../../src/repositories/tripMemberRepository.js", () => fns("findOne"));
vi.mock("../../src/repositories/landmarkImageRepository.js", () => fns("save findById openDownloadStream remove"));
vi.mock("../../src/repositories/landmarkRepository.js", () => fns("create update findOwned listByUser countByUser remove listImagesOlderThan countImages createCandidates listCandidates listTopCandidates addConversation listConversations listSaved countSaved findSavedByCandidates save findSavedOwned removeSavedOwned"));
vi.mock("../../src/repositories/landmarkAdminRepository.js", () => fns("getSettings saveSettings recordUsage latestCountedSince countUsage countByDay countFailures distinctUsers listRecentFailures listSources findActiveSources findSource createSource updateSource removeSource"));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));
vi.mock("axios", () => ({ default: { get: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const repo = async (name) => (await import(`../../src/repositories/${name}.js`)).default;
const mocks = { image: await repo("landmarkImageRepository"), landmark: await repo("landmarkRepository"), admin: await repo("landmarkAdminRepository") };
const users = await repo("userRepository");
const trips = await repo("tripPlanRepository");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { default: service } = await import("../../src/services/landmarkService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { default: axios } = await import("axios");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const store = createLandmarkStore();
const sendMessage = vi.fn();
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: id === ADMIN ? "admin" : "user", refreshToken: generateRefreshToken({ _id: id }) });
const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", `Bearer ${generateAccessToken({ _id: who })}`);
    return body === undefined ? r : r.send(body);
};
const upload = (who = OWNER, buffer = JPEG, fields = {}) => {
    const r = send("post", "/landmark-recognition/analyze", who).set("Accept-Language", "en");
    for (const [key, value] of Object.entries(fields)) r.field(key, value);
    return buffer ? r.attach("image", buffer, "photo.jpg") : r.field("tripPlanId", "");
};

const PAGE = { pageid: 7, title: "Temple of Literature, Hanoi", extract: "Built in 1070 under Emperor Ly Thanh Tong.", fullurl: "https://en.wikipedia.org/wiki/Temple_of_Literature", coordinates: [{ lat: 21.02, lon: 105.83 }] };
const wikipedia = (page = PAGE) =>
    axios.get.mockImplementation(async (url, { params }) => ({
        data: { query: params.list === "geosearch" ? { geosearch: [{ pageid: 7, title: PAGE.title, dist: 0 }, { pageid: 8, title: "Vietnam Museum of Fine Arts", dist: 250.4 }] } : { pages: page ? [page] : [] } },
    }));

const temple = { name: "Temple of Literature", englishName: "Temple of Literature", location: "Hanoi, Vietnam", confidence: 0.92, visualClues: "Khue Van pavilion" };
const DETAILS = {
    key: "c0",
    historicalBackground: [{ text: "Built in 1070.", sourceIds: ["wiki-en-7"] }, { text: "Invented fact.", sourceIds: [] }, { text: "Invented source.", sourceIds: ["nope"] }],
    visitorInfo: [{ text: "Dress modestly.", sourceIds: ["wiki-en-7"] }],
};
// the fake provider: the identification call carries the photo, the others are text prompts
const ai = ({ candidates = [temple], details = DETAILS, answer = { answer: "It was built in 1070.", sourceIds: ["wiki-en-7"] } } = {}) =>
    sendMessage.mockImplementation(async (message) => {
        if (Array.isArray(message)) return { text: JSON.stringify({ candidates }) };
        return { text: JSON.stringify(message.includes('Answer "question"') ? answer : { candidates: [details] }) };
    });
const analysed = async (options) => {
    ai(options);
    return (await upload()).body;
};
const askAbout = (id, question = "When was it built?", who = OWNER, extra = {}) => send("post", `/landmark-recognition/${id}/questions`, who, { question, ...extra });
const curated = (extra = {}) => send("post", "/admin/landmarks/sources", ADMIN, { name: "Heritage office", landmarks: ["Temple of Literature"], information: "First national university.", ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install(mocks);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    users.findById.mockImplementation(async (id) => account(id));
    trips.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP && String(userId) === OWNER ? { _id: TRIP, userId: OWNER } : null));
    trips.findById.mockImplementation(async (id) => (id === TRIP ? { _id: TRIP, userId: OWNER } : null));
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((result) => result?.text ?? null);
    wikipedia();
    ai();
});

describe("recognising a photo", () => {
    it("needs sign-in", async () => {
        expect((await send("get", "/landmark-recognition/history", null)).status).toBe(401);
        expect((await send("post", "/landmark-recognition/analyze", null)).status).toBe(401);
    });

    it("identifies the landmark and writes only statements backed by a source", async () => {
        const res = await upload(OWNER, JPEG, { tripPlanId: TRIP });
        expect(res.status).toBe(201);
        expect(res.body.recognition).toMatchObject({ status: "completed", hasImage: true, tripPlanId: TRIP });
        expect(res.body.certain).toBe(true);
        const [found] = res.body.candidates;
        expect(found).toMatchObject({ landmarkName: "Temple of Literature", location: "Hanoi, Vietnam", confidence: 0.92, confidenceLevel: "high", hasDetails: true });
        expect(found.details.historicalBackground).toEqual([{ text: "Built in 1070.", sourceIds: ["wiki-en-7"] }]);
        expect(found.details.architecture).toEqual([]);
        expect(found.sourceReferences).toEqual([{ id: "wiki-en-7", type: "wikipedia", name: PAGE.title, publisher: "Wikipedia", url: PAGE.fullurl }]);
        expect(found.nearby).toEqual([{ name: "Vietnam Museum of Fine Arts", distanceM: 250, url: "https://en.wikipedia.org/?curid=8" }]);
        const [parts] = sendMessage.mock.calls[0];
        expect(parts[0].inlineData).toEqual({ mimeType: "image/jpeg", data: JPEG.toString("base64") });
        expect(store.state.usage).toMatchObject([{ kind: "analyze", status: "ok", userId: OWNER }]);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi", target: "landmark recognition" }));
    });

    it.each([
        ["a low confidence", [{ ...temple, confidence: 0.4 }], "low"],
        ["a medium confidence", [{ ...temple, confidence: 65 }], "medium"],
        ["two close candidates", [temple, { name: "One Pillar Pagoda", confidence: 0.85 }], "high"],
    ])("is not certain with %s", async (_label, candidates, level) => {
        const body = await analysed({ candidates });
        expect(body.certain).toBe(false);
        expect(body.candidates[0].confidenceLevel).toBe(level);
    });

    it("returns several candidates, most likely first, at most the admin's number", async () => {
        store.state.settings = { maxCandidates: 2 };
        const body = await analysed({
            candidates: [{ name: "B", confidence: 0.4 }, temple, { name: "C", confidence: 0.3 }, { name: "noise", confidence: 0.05 }, { confidence: 0.9 }, { ...temple, confidence: 0.1 }],
        });
        expect(body.candidates.map((c) => c.landmarkName)).toEqual(["Temple of Literature", "B"]);
        // "B" has no matching article: no facts and no reference are made up for it
        expect(body.candidates[1]).toMatchObject({ hasDetails: false, sourceReferences: [], nearby: [] });
    });

    it("answers unknown when nothing is recognised, without inventing one", async () => {
        const body = await analysed({ candidates: [] });
        expect(body.recognition.status).toBe("unknown");
        expect(body.candidates).toEqual([]);
        expect(body.certain).toBe(false);
        expect(sendMessage).toHaveBeenCalledTimes(1);
        expect(axios.get).not.toHaveBeenCalled();
        expect(store.state.usage).toMatchObject([{ status: "unknown" }]);
    });

    it("keeps the identification when the references or the explanation fail", async () => {
        axios.get.mockRejectedValue(new Error("offline"));
        let body = await analysed();
        expect(body.candidates[0]).toMatchObject({ hasDetails: false, sourceReferences: [] });

        wikipedia();
        sendMessage.mockImplementation(async (message) => {
            if (Array.isArray(message)) return { text: JSON.stringify({ candidates: [temple] }) };
            throw new HttpError(503, "busy", { code: "AI_BUSY" });
        });
        body = (await upload()).body;
        expect(body.recognition.status).toBe("completed");
        expect(body.candidates[0]).toMatchObject({ hasDetails: false });
    });

    it("ignores an article about something else", async () => {
        wikipedia({ ...PAGE, title: "Hanoi" });
        expect((await analysed()).candidates[0].sourceReferences).toEqual([]);
    });

    it.each([
        ["no image", null, 400, "IMAGE_MISSING"],
        ["an unsupported type", GIF, 400, "IMAGE_TYPE"],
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

    it("refuses another person's trip and an unexpected file field", async () => {
        expect((await upload(OTHER, JPEG, { tripPlanId: TRIP })).status).toBe(404);
        const res = await send("post", "/landmark-recognition/analyze", OWNER).attach("photo", JPEG, "a.jpg");
        expect(res.body.code).toBe("UPLOAD_ERROR");
    });

    it.each([
        ["the provider fails", () => sendMessage.mockRejectedValue(new HttpError(503, "busy", { code: "AI_BUSY" })), 503, "AI_BUSY", "failed"],
        ["the answer is not JSON", () => sendMessage.mockResolvedValue({ text: "a temple" }), 502, "AI_INVALID_RESPONSE", "blocked"],
        ["the answer has no list", () => sendMessage.mockResolvedValue({ text: "{}" }), 502, "AI_INVALID_RESPONSE", "blocked"],
    ])("records a failed request and keeps no photo when %s", async (_label, arrange, status, code, usage) => {
        arrange();
        const res = await upload();
        expect(res.status).toBe(status);
        expect(res.body.code).toBe(code);
        expect(store.state.images.size).toBe(0);
        expect(store.state.recognitions).toMatchObject([{ status: "failed", errorCode: code, imageReference: null }]);
        expect(store.state.usage).toMatchObject([{ status: usage, code }]);
    });

    it("is switched off and limited by the admin's settings", async () => {
        store.state.settings = { enabled: false };
        expect((await upload()).body.code).toBe("LANDMARK_DISABLED");
        store.state.settings = { hourlyLimit: 1, dailyLimit: 5 };
        expect((await upload()).status).toBe(201);
        const res = await upload();
        expect(res.status).toBe(429);
        expect(res.body).toMatchObject({ code: "LANDMARK_RATE_LIMITED", scope: "hour", limit: 1 });
    });

    it("asks only the admin's sources when the encyclopedia is switched off", async () => {
        await curated();
        store.state.settings = { wikipediaEnabled: false };
        const body = await analysed();
        expect(axios.get).not.toHaveBeenCalled();
        expect(body.candidates[0].sourceReferences).toEqual([expect.objectContaining({ type: "curated", name: "Heritage office" })]);
    });
});

describe("follow-up questions", () => {
    it("answers from the sources and keeps the conversation", async () => {
        const { recognition, candidates } = await analysed();
        const res = await askAbout(recognition.id);
        expect(res.status).toBe(201);
        expect(res.body.turn).toMatchObject({ answer: "It was built in 1070.", grounded: true, sourceIds: ["wiki-en-7"], candidateId: candidates[0].id });
        ai({ answer: { answer: "The museum.", sourceIds: ["nearby"] } });
        expect((await askAbout(recognition.id, "What else is nearby?", OWNER, { candidateId: candidates[0].id })).body.turn.grounded).toBe(true);
        expect(sendMessage.mock.calls.at(-1)[0]).toContain("It was built in 1070.");
        expect((await send("get", `/landmark-recognition/${recognition.id}`, OWNER)).body.conversation).toHaveLength(2);
    });

    it("shows no answer that no source backs", async () => {
        const { recognition } = await analysed();
        ai({ answer: { answer: "A dragon built it.", sourceIds: ["invented"] } });
        expect((await askAbout(recognition.id)).body.turn).toMatchObject({ answer: "", grounded: false, sourceIds: [] });
    });

    it("does not ask the AI when there is nothing to rely on", async () => {
        wikipedia(null);
        const { recognition } = await analysed();
        sendMessage.mockClear();
        expect((await askAbout(recognition.id)).body.turn.grounded).toBe(false);
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it("checks the question, the owner and the candidate", async () => {
        const { recognition } = await analysed();
        expect((await askAbout(recognition.id, "  ")).body.code).toBe("INVALID_QUESTION");
        expect((await askAbout(recognition.id, "x".repeat(301))).body.code).toBe("INVALID_QUESTION");
        expect((await askAbout(recognition.id, "Why?", OTHER)).status).toBe(404);
        expect((await askAbout(recognition.id, "Why?", OWNER, { candidateId: "64b0000000000000000000ff" })).status).toBe(404);
    });
});

describe("history and the saved collection", () => {
    it("does not state a match in the history when the second candidate is close", async () => {
        await analysed({ candidates: [{ name: "A", confidence: 0.85 }, { name: "B", confidence: 0.8 }] });
        const list = (await send("get", "/landmark-recognition/history", OWNER)).body;
        expect(list.recognitions[0].top).toMatchObject({ landmarkName: "A", certain: false });
    });

    it("lists, shows the photo to its owner only and removes", async () => {
        const { recognition } = await analysed();
        const list = (await send("get", "/landmark-recognition/history?page=1", OWNER)).body;
        expect(list).toMatchObject({ total: 1, pages: 1, limits: { enabled: true, maxImageMb: 5, retentionDays: 30 } });
        expect(list.recognitions[0].top).toMatchObject({ landmarkName: "Temple of Literature", confidence: 0.92, certain: true });
        expect((await send("get", "/landmark-recognition/history", OTHER)).body.total).toBe(0);

        const photo = await send("get", `/landmark-recognition/${recognition.id}/image`, OWNER);
        expect(photo.headers["cache-control"]).toBe("private, no-store");
        expect(photo.body).toEqual(JPEG);
        for (const path of [`/landmark-recognition/${recognition.id}`, `/landmark-recognition/${recognition.id}/image`, "/landmark-recognition/nope"]) {
            expect((await send("get", path, OTHER)).status).toBe(404);
        }
        expect((await send("delete", `/landmark-recognition/${recognition.id}`, OTHER)).status).toBe(404);
        expect((await send("delete", `/landmark-recognition/${recognition.id}`, OWNER)).status).toBe(200);
        expect(store.state).toMatchObject({ recognitions: [], candidates: [] });
        expect(store.state.images.size).toBe(0);
    });

    it("keeps a saved landmark once, also after the recognition is removed", async () => {
        const { recognition, candidates } = await analysed();
        const first = await send("post", `/landmark-recognition/${recognition.id}/save`, OWNER, {});
        expect(first.status).toBe(201);
        await send("post", `/landmark-recognition/${recognition.id}/save`, OWNER, { candidateId: candidates[0].id });
        expect(store.state.saved).toHaveLength(1);
        expect((await send("get", `/landmark-recognition/${recognition.id}`, OWNER)).body.candidates[0].savedId).toBe(first.body.saved.id);

        await send("delete", `/landmark-recognition/${recognition.id}`, OWNER);
        const list = (await send("get", "/landmark-recognition/saved", OWNER)).body.landmarks;
        expect(list).toMatchObject([{ landmarkName: "Temple of Literature", hasDetails: true }]);
        const { id } = list[0];
        expect((await send("get", `/landmark-recognition/saved/${id}`, OWNER)).body.saved.id).toBe(id);
        expect((await send("get", `/landmark-recognition/saved/${id}`, OTHER)).status).toBe(404);
        expect((await send("delete", `/landmark-recognition/saved/${id}`, OTHER)).status).toBe(404);
        expect((await send("delete", `/landmark-recognition/saved/${id}`, OWNER)).status).toBe(200);
    });

    it("has a limit on the collection", async () => {
        const { recognition } = await analysed();
        mocks.landmark.countSaved.mockResolvedValue(200);
        expect((await send("post", `/landmark-recognition/${recognition.id}/save`, OWNER, {})).body.code).toBe("COLLECTION_FULL");
    });

    it("deletes photos past their retention and keeps what was recognised", async () => {
        const { recognition } = await analysed();
        expect(await service.purgeExpiredImages(new Date())).toBe(0);
        expect(await service.purgeExpiredImages(new Date(Date.now() + 31 * 86400000))).toBe(1);
        expect(store.state.images.size).toBe(0);
        expect((await send("get", `/landmark-recognition/${recognition.id}`, OWNER)).body.recognition.hasImage).toBe(false);
    });

    it("keeps the record when the photo cannot be deleted", async () => {
        const { recognition } = await analysed();
        mocks.image.remove.mockRejectedValue(new Error("disk"));
        expect((await send("delete", `/landmark-recognition/${recognition.id}`, OWNER)).status).toBe(500);
        mocks.image.remove.mockRejectedValue(new Error("FileNotFound"));
        expect((await send("delete", `/landmark-recognition/${recognition.id}`, OWNER)).status).toBe(200);
    });
});

describe("admin", () => {
    it("is for administrators", async () => {
        expect((await send("get", "/admin/landmarks", OWNER)).status).toBe(403);
        expect((await send("get", "/admin/landmarks/sources", OWNER)).status).toBe(403);
    });

    it("shows usage and failures without saying who or what", async () => {
        await analysed();
        sendMessage.mockRejectedValue(new HttpError(503, "busy", { code: "AI_BUSY" }));
        await upload(OTHER);
        const res = await send("get", "/admin/landmarks?days=7", ADMIN);
        expect(res.body.stats).toMatchObject({ activeUsers: 2, storedImages: 1, requests: { total: 2, ok: 1, failed: 1, unknown: 0, analyses: 2 }, failureRate: 0.5 });
        expect(res.body.provider).toMatchObject({ name: "Google Gemini", configured: true });
        expect(res.body.failures).toEqual([{ code: "AI_BUSY", count: 1 }]);
        expect(res.body.recentFailures).toEqual([expect.objectContaining({ code: "AI_BUSY", kind: "analyze" })]);
        expect(res.body.daily).toHaveLength(7);
        expect(JSON.stringify(res.body)).not.toContain(OTHER);
        expect((await send("get", "/admin/landmarks?days=5", ADMIN)).body.code).toBe("INVALID_PERIOD");
    });

    it("configures the provider, the limits and the upload size", async () => {
        const res = await send("put", "/admin/landmarks/settings", ADMIN, { enabled: false, wikipediaEnabled: false, maxImageMb: 2, maxCandidates: 4, preferredModel: "model-b" });
        expect(res.body.settings).toMatchObject({ enabled: false, wikipediaEnabled: false, maxImageMb: 2, maxCandidates: 4, preferredModel: "model-b" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateLandmarks", level: "warning" }));
        expect((await send("put", "/admin/landmarks/settings", ADMIN, { maxImageMb: 2 })).body.message).toBe("Settings unchanged");
        for (const [body, code] of [
            [{ enabled: "yes" }, "INVALID_SETTINGS"], [{ maxImageMb: 50 }, "INVALID_SETTINGS"], [{ preferredModel: "other" }, "INVALID_MODEL"],
            [{ preferredModel: 1 }, "INVALID_MODEL"], [{}, "NO_SETTINGS"], [{ hourlyLimit: 100, dailyLimit: 5 }, "INVALID_LIMITS"], [[], "INVALID_BODY"],
        ]) {
            expect((await send("put", "/admin/landmarks/settings", ADMIN, body)).body.code).toBe(code);
        }
    });

    it("manages trusted sources; revoking one takes its statements away", async () => {
        const source = (await curated({ url: "https://heritage.example/temple", publisher: "City" })).body.source;
        wikipedia(null);
        const { recognition } = await analysed({ details: { key: "c0", culturalSignificance: [{ text: "A school.", sourceIds: [source.id] }] } });
        const read = async () => (await send("get", `/landmark-recognition/${recognition.id}`, OWNER)).body.candidates[0];
        expect((await read()).details.culturalSignificance).toHaveLength(1);

        const patched = await send("patch", `/admin/landmarks/sources/${source.id}`, ADMIN, { status: "revoked" });
        expect(patched.body.source).toMatchObject({ status: "revoked", name: "Heritage office" });
        expect(await read()).toMatchObject({ hasDetails: false, sourceReferences: [] });
        expect((await send("get", "/admin/landmarks/sources", ADMIN)).body.sources).toHaveLength(1);
        expect((await send("delete", `/admin/landmarks/sources/${source.id}`, ADMIN)).status).toBe(200);
        expect((await send("delete", `/admin/landmarks/sources/${source.id}`, ADMIN)).status).toBe(404);
        expect((await send("patch", "/admin/landmarks/sources/nope", ADMIN, {})).status).toBe(404);
    });

    it.each([
        [{ name: "" }], [{ url: "ftp://x" }], [{ landmarks: "Temple" }], [{ landmarks: [] }], [{ information: " " }], [{ status: "old" }],
    ])("refuses the source %o", async (extra) => {
        expect((await curated(extra)).body.code).toBe("INVALID_SOURCE");
    });
});
