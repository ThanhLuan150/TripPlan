// TRIP-004: HTTP-level tests of the packing list and travel checklist: who may use it (owner / EDIT / VIEW, a stranger
// gets 404), a list per person, items, packed marks and progress, own categories, the AI suggestions (checked, and
// nothing saved on a bad answer) and the error format. The repositories are replaced by a small in-memory store, so
// the real routes, auth, access middleware and services run.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPackingStore } from "../helpers/packingStore.js";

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
vi.mock("../../src/repositories/packingListRepository.js", async () => ({ default: (await import("../helpers/packingStore.js")).listRepoMock() }));
vi.mock("../../src/repositories/packingItemRepository.js", async () => ({ default: (await import("../helpers/packingStore.js")).itemRepoMock() }));
vi.mock("../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripDayRepository } = await import("../../src/repositories/tripDayRepository.js");
const { default: challengeRepository } = await import("../../src/repositories/challengeRepository.js");
const { default: packingListRepository } = await import("../../src/repositories/packingListRepository.js");
const { default: packingItemRepository } = await import("../../src/repositories/packingItemRepository.js");
const { default: permissionRepository } = await import("../../src/repositories/permissionRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const OWNER = "64b000000000000000000001";
const EDITOR = "64b000000000000000000002";
const VIEWER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const ADMIN = "64b000000000000000000009";
const TRIP_ID = "64b0000000000000000000a1";
const roleOf = { [ADMIN]: "admin" };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const base = `/trip-plan/${TRIP_ID}/packing`;
const trip = { _id: TRIP_ID, userId: OWNER, nameTrip: "Da Lat", location: "Lâm Đồng", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-22T00:00:00.000Z", status: "active" };
const memberships = { [EDITOR]: { role: "edit" }, [VIEWER]: { role: "view" } };
const sendMessage = vi.fn();
const store = createPackingStore({ listRepo: packingListRepository, itemRepo: packingItemRepository });

const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", auth(who));
    return body ? r.send(body) : r;
};
const answer = (value) => getResponseText.mockReturnValue(JSON.stringify(value));
const suggestion = (name, category, extra = {}) => ({ name, category, quantity: 1, reason: "why", ...extra });
const aiList = () => ({
    items: [suggestion("Áo khoác", "clothing"), suggestion("Kem chống nắng", "toiletries"), suggestion("Thuốc đau đầu", "medical"), suggestion("CCCD", "documents"), suggestion("Sạc dự phòng", "electronics")],
    notes: ["Mát về đêm (ước đoán theo mùa)"],
});

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    permissionRepository.getDenied.mockResolvedValue([]);
    userRepository.findById.mockImplementation(async (id) => account(id));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP_ID && userId === OWNER ? trip : null));
    tripPlanRepository.findById.mockImplementation(async (id) => (id === TRIP_ID ? trip : null));
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => (tripId === TRIP_ID ? memberships[userId] ?? null : null));
    tripDayRepository.findByTripId.mockResolvedValue([{ _id: "d1", title: "Ngày 1" }]);
    challengeRepository.findByTripDayId.mockResolvedValue([{ nameLocation: "Hồ Xuân Hương" }]);
    startChat.mockReturnValue({ sendMessage });
    sendMessage.mockResolvedValue({});
});

const ITEM = `${base}/items/64c0000000000000000000aa`;
const CATEGORY = `${base}/categories/64c0000000000000000000aa`;
const ENDPOINTS = [
    ["get", base],
    ["post", base],
    ["delete", base],
    ["post", `${base}/generate`, {}],
    ["post", `${base}/items`, { name: "Hat" }],
    ["put", ITEM, { quantity: 2 }],
    ["patch", `${ITEM}/packed`, { packed: true }],
    ["delete", ITEM],
    ["post", `${base}/categories`, { name: "Beach" }],
    ["put", CATEGORY, { name: "Pool" }],
    ["delete", CATEGORY],
];

describe("access: only the people of the trip, each with a list of their own", () => {
    it.each(ENDPOINTS)("%s %s needs sign-in", async (method, path, body) => {
        expect((await send(method, path, null, body)).status).toBe(401);
    });

    it.each(ENDPOINTS)("%s %s: a stranger gets 404, an admin who is not on the trip too, and nothing is written or asked", async (method, path, body) => {
        for (const who of [STRANGER, ADMIN]) {
            expect((await send(method, path, who, body)).status).toBe(404);
        }
        expect(packingListRepository.ensure).not.toHaveBeenCalled();
        expect(packingItemRepository.create).not.toHaveBeenCalled();
        expect(packingItemRepository.update).not.toHaveBeenCalled();
        expect(packingItemRepository.remove).not.toHaveBeenCalled();
        expect(startChat).not.toHaveBeenCalled();
    });

    it("a trip that does not exist is a 404, a bad id too", async () => {
        expect((await send("get", "/trip-plan/64b0000000000000000000ff/packing", OWNER)).status).toBe(404);
        expect((await send("get", "/trip-plan/nope/packing", OWNER)).status).toBe(404);
    });

    it("the owner, an EDIT member and a VIEW member each keep their own list, and cannot see each other's", async () => {
        for (const who of [OWNER, EDITOR, VIEWER]) {
            const res = await send("post", `${base}/items`, who, { name: `Bag of ${who.slice(-1)}` });
            expect(res.status).toBe(201);
        }

        for (const who of [OWNER, EDITOR, VIEWER]) {
            const res = await send("get", base, who);
            expect(res.status).toBe(200);
            expect(res.body.packing.items.map((i) => i.name)).toEqual([`Bag of ${who.slice(-1)}`]);
        }
        expect(store.state.lists).toHaveLength(3);
    });

    it("a person cannot touch an item of somebody else's list, even with its id", async () => {
        const mine = await send("post", `${base}/items`, OWNER, { name: "Mine" });
        const id = mine.body.item.id;
        await send("post", `${base}/items`, EDITOR, { name: "Theirs" });

        expect((await send("put", `${base}/items/${id}`, EDITOR, { quantity: 9 })).status).toBe(404);
        expect((await send("patch", `${base}/items/${id}/packed`, EDITOR, { packed: true })).status).toBe(404);
        expect((await send("delete", `${base}/items/${id}`, EDITOR)).status).toBe(404);
        expect(store.state.items.find((i) => i._id === id)).toMatchObject({ quantity: 1, packed: false });
    });

    it("is switched off for a user when an admin takes the trip planning permission away", async () => {
        permissionRepository.getDenied.mockResolvedValue(["planTrips"]);
        expect((await send("get", base, OWNER)).status).toBe(403);
    });
});

describe("the list and its items", () => {
    it("starts without a list, creates it (201) once (200 after), then shows items and progress", async () => {
        expect((await send("get", base, OWNER)).body).toMatchObject({ packing: null });

        const created = await send("post", base, OWNER);
        expect(created.status).toBe(201);
        expect(created.body.packing).toMatchObject({ items: [], progress: { total: 0, percent: 0 } });
        const again = await send("post", base, OWNER);
        expect(again.status).toBe(200);
        expect(again.body.packing.id).toBe(created.body.packing.id);
    });

    it("adds, edits, packs, unpacks and deletes an item, and the progress follows", async () => {
        const hat = (await send("post", `${base}/items`, OWNER, { name: "Hat", category: "accessories", quantity: 2, note: "sun" })).body.item;
        const passport = (await send("post", `${base}/items`, OWNER, { name: "Passport", category: "documents" })).body.item;
        expect(hat).toMatchObject({ name: "Hat", category: "accessories", quantity: 2, note: "sun", packed: false, source: "manual" });

        const edited = await send("put", `${base}/items/${hat.id}`, OWNER, { name: "Sun hat", quantity: 3 });
        expect(edited.status).toBe(200);
        expect(edited.body.item).toMatchObject({ name: "Sun hat", quantity: 3 });

        const packed = await send("patch", `${base}/items/${passport.id}/packed`, OWNER, { packed: true });
        expect(packed.status).toBe(200);
        expect(packed.body.item.packed).toBe(true);
        expect(packed.body.progress).toMatchObject({ total: 2, packed: 1, percent: 50, complete: false });

        const unpacked = await send("patch", `${base}/items/${passport.id}/packed`, OWNER, { packed: false });
        expect(unpacked.body.item).toMatchObject({ packed: false, packedAt: null });
        expect(unpacked.body.progress.packed).toBe(0);

        const removed = await send("delete", `${base}/items/${hat.id}`, OWNER);
        expect(removed.status).toBe(200);
        expect(removed.body.progress.total).toBe(1);
        expect((await send("get", base, OWNER)).body.packing.items.map((i) => i.name)).toEqual(["Passport"]);
    });

    it("answers 400 with a code for what cannot be accepted", async () => {
        const item = (await send("post", `${base}/items`, OWNER, { name: "Hat" })).body.item;

        const cases = [
            [send("post", `${base}/items`, OWNER, {}), 400, "INVALID_NAME"],
            [send("post", `${base}/items`, OWNER, { name: "X", quantity: 0 }), 400, "INVALID_QUANTITY"],
            [send("post", `${base}/items`, OWNER, { name: "X", category: "shoes" }), 400, "INVALID_CATEGORY"],
            [send("post", `${base}/items`, OWNER, { name: "hat" }), 409, "ITEM_EXISTS"],
            [send("put", `${base}/items/${item.id}`, OWNER, {}), 400, "NOTHING_TO_UPDATE"],
            [send("patch", `${base}/items/${item.id}/packed`, OWNER, { packed: "yes" }), 400, "INVALID_PACKED"],
            [send("put", `${base}/items/64c0000000000000000000ff`, OWNER, { quantity: 2 }), 404, "ITEM_NOT_FOUND"],
            [send("put", `${base}/items/nope`, OWNER, { quantity: 2 }), 404, "ITEM_NOT_FOUND"],
        ];
        for (const [pending, status, code] of cases) {
            const res = await pending;
            expect([res.status, res.body.code]).toEqual([status, code]);
            expect(res.body.message).toEqual(expect.any(String));
        }
    });

    it("does not edit an item of a person who has no list yet (404)", async () => {
        const res = await send("put", ITEM, OWNER, { quantity: 2 });
        expect(res.status).toBe(404);
        expect(res.body.code).toBe("PACKING_NOT_FOUND");
    });

    it("deletes the whole list, and only the caller's own", async () => {
        await send("post", `${base}/items`, OWNER, { name: "Hat" });
        await send("post", `${base}/items`, EDITOR, { name: "Hat" });

        expect((await send("delete", base, OWNER)).body).toMatchObject({ packing: null });

        expect((await send("get", base, OWNER)).body.packing).toBeNull();
        expect((await send("get", base, EDITOR)).body.packing.items).toHaveLength(1);
    });
});

describe("own categories", () => {
    it("adds a category, puts an item in it, renames it, and deleting it moves the item to other", async () => {
        const added = await send("post", `${base}/categories`, OWNER, { name: "Beach" });
        expect(added.status).toBe(201);
        const id = added.body.packing.customCategories[0].id;

        const item = await send("post", `${base}/items`, OWNER, { name: "Towel", category: id });
        expect(item.body.item.category).toBe(id);

        const renamed = await send("put", `${base}/categories/${id}`, OWNER, { name: "Pool" });
        expect(renamed.body.packing.customCategories).toEqual([{ id, name: "Pool" }]);

        const removed = await send("delete", `${base}/categories/${id}`, OWNER);
        expect(removed.status).toBe(200);
        expect(removed.body.packing.items[0]).toMatchObject({ name: "Towel", category: "other" });
        expect(removed.body.packing.customCategories).toEqual([]);
    });

    it("refuses a bad or repeated name and an unknown category", async () => {
        await send("post", `${base}/categories`, OWNER, { name: "Beach" });

        expect((await send("post", `${base}/categories`, OWNER, { name: "" })).body.code).toBe("INVALID_CATEGORY_NAME");
        const repeated = await send("post", `${base}/categories`, OWNER, { name: "beach" });
        expect([repeated.status, repeated.body.code]).toEqual([409, "CATEGORY_EXISTS"]);
        expect((await send("put", `${base}/categories/64c0000000000000000000ff`, OWNER, { name: "X" })).status).toBe(404);
        expect((await send("delete", `${base}/categories/64c0000000000000000000ff`, OWNER)).status).toBe(404);
    });
});

describe("AI suggestions", () => {
    it("puts the checked suggestions on the list and logs the AI use", async () => {
        answer(aiList());

        const res = await send("post", `${base}/generate`, OWNER, { tripType: "family", notes: "with a baby" });

        expect(res.status).toBe(200);
        expect(res.body.summary).toEqual({ added: 5, removed: 0, kept: 0 });
        expect(res.body.packing.items.map((i) => [i.name, i.category, i.source])).toEqual([
            ["Áo khoác", "clothing", "ai"], ["Kem chống nắng", "toiletries", "ai"], ["Thuốc đau đầu", "medical", "ai"], ["CCCD", "documents", "ai"], ["Sạc dự phòng", "electronics", "ai"],
        ]);
        expect(res.body.packing.aiNotes).toEqual(["Mát về đêm (ước đoán theo mùa)"]);
        const prompt = sendMessage.mock.calls[0][0];
        expect(prompt).toContain("Lâm Đồng");
        expect(prompt).toContain("family");
        expect(prompt).toContain("with a baby");
        expect(prompt).toContain("Hồ Xuân Hương");
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi", target: "packing: Da Lat" }));
    });

    it("a VIEW member can ask too: it is their own list and does not change the trip", async () => {
        answer(aiList());
        expect((await send("post", `${base}/generate`, VIEWER, {})).status).toBe(200);
        expect((await send("get", base, OWNER)).body.packing).toBeNull();
    });

    it("asking again keeps what the user packed and replaces the other suggestions", async () => {
        answer(aiList());
        const first = await send("post", `${base}/generate`, OWNER, {});
        await send("patch", `${base}/items/${first.body.packing.items[0].id}/packed`, OWNER, { packed: true });

        answer({ items: [suggestion("Áo khoác", "clothing"), suggestion("Mũ", "accessories"), suggestion("Ô", "accessories"), suggestion("Giày", "clothing")], notes: [] });
        const again = await send("post", `${base}/generate`, OWNER, {});

        expect(again.body.summary).toEqual({ added: 3, removed: 4, kept: 1 });
        expect(again.body.packing.items.map((i) => i.name).sort()).toEqual(["Giày", "Mũ", "Áo khoác", "Ô"]);
        expect(again.body.packing.items.find((i) => i.name === "Áo khoác").packed).toBe(true);
    });

    it("saves nothing and says why when the answer is no good (502) or the AI is down (503)", async () => {
        answer({ items: [suggestion("One", "other")] });
        const invalid = await send("post", `${base}/generate`, OWNER, {});
        expect([invalid.status, invalid.body.code]).toEqual([502, "AI_INVALID_RESPONSE"]);

        getResponseText.mockReturnValue("not json");
        expect((await send("post", `${base}/generate`, OWNER, {})).status).toBe(502);

        sendMessage.mockRejectedValue(new HttpError(503, "AI service unavailable", { code: "AI_BUSY" }));
        const down = await send("post", `${base}/generate`, OWNER, {});
        expect([down.status, down.body.code]).toEqual([503, "AI_BUSY"]);

        expect(store.state.items).toHaveLength(0);
        expect(store.state.lists).toHaveLength(0);
        expect(activityLogService.record).not.toHaveBeenCalled();
    });

    it("refuses bad options (400) without calling the AI", async () => {
        const res = await send("post", `${base}/generate`, OWNER, { tripType: "tourist" });
        expect([res.status, res.body.code]).toEqual([400, "INVALID_TRIP_TYPE"]);
        expect((await send("post", `${base}/generate`, OWNER, { notes: "n".repeat(301) })).status).toBe(400);
        expect(startChat).not.toHaveBeenCalled();
    });
});
