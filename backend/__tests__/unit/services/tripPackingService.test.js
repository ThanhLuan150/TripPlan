import { beforeEach, describe, expect, it, vi } from "vitest";
import tripPackingService, { MAX_ITEMS, cleanOptions, validateAnswer } from "../../../src/services/tripPackingService.js";
import packingListRepository from "../../../src/repositories/packingListRepository.js";
import packingItemRepository from "../../../src/repositories/packingItemRepository.js";
import tripDayRepository from "../../../src/repositories/tripDayRepository.js";
import challengeRepository from "../../../src/repositories/challengeRepository.js";
import travelPreferenceService from "../../../src/services/travelPreferenceService.js";
import { getResponseText, startChat } from "../../../src/utils/gemini.js";
import { createPackingStore } from "../../helpers/packingStore.js";

vi.mock("../../../src/repositories/packingListRepository.js", async () => ({ default: (await import("../../helpers/packingStore.js")).listRepoMock() }));
vi.mock("../../../src/repositories/packingItemRepository.js", async () => ({ default: (await import("../../helpers/packingStore.js")).itemRepoMock() }));
vi.mock("../../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../../src/services/travelPreferenceService.js", () => ({ default: { promptSection: vi.fn() } }));
vi.mock("../../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));

const USER = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const trip = { _id: "64b0000000000000000000a1", nameTrip: "Đà Lạt 3N", location: "Lâm Đồng", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-22T00:00:00.000Z" };
const sendMessage = vi.fn();
const store = createPackingStore({ listRepo: packingListRepository, itemRepo: packingItemRepository });

const suggestion = (name, category = "clothing", extra = {}) => ({ name, category, quantity: 2, reason: `because ${name}`, ...extra });
const aiAnswer = (items, notes = ["Trời lạnh về đêm (ước đoán theo mùa)"]) => ({ items, notes });
const answer = (value) => getResponseText.mockReturnValue(typeof value === "string" ? value : JSON.stringify(value));
const sample = () => [suggestion("Áo khoác"), suggestion("Kem đánh răng", "toiletries"), suggestion("Hộ chiếu", "documents", { quantity: 1 }), suggestion("Sạc dự phòng", "electronics")];

const errorOf = async (promise) => promise.then(() => null, (err) => err);
const names = () => store.state.items.map((item) => item.name);

beforeEach(() => {
    vi.resetAllMocks();
    store.reset();
    store.install();
    startChat.mockReturnValue({ sendMessage });
    sendMessage.mockResolvedValue({});
    tripDayRepository.findByTripId.mockResolvedValue([{ _id: "d1", title: "Ngày 1" }, { _id: "d2", title: "Ngày 2" }, { _id: "d3", title: "Ngày 3" }]);
    challengeRepository.findByTripDayId.mockImplementation(async (id) => (id === "d1" ? [{ nameLocation: "Hồ Xuân Hương", challengeSummary: "Đạp vịt trên hồ" }, { nameLocation: "", challengeSummary: "" }] : id === "d2" ? [{ nameLocation: "Langbiang", challengeSummary: "Leo núi Langbiang ".repeat(20) }] : []));
    travelPreferenceService.promptSection.mockResolvedValue("");
});

describe("get / create / remove", () => {
    it("says there is no list yet, and never shows the list of somebody else", async () => {
        expect(await tripPackingService.get(trip, USER)).toMatchObject({ packing: null });

        await tripPackingService.addItem(trip, OTHER, { name: "Passport" });
        expect((await tripPackingService.get(trip, USER)).packing).toBeNull();
        expect((await tripPackingService.get(trip, OTHER)).packing.items).toHaveLength(1);
    });

    it("creates an empty list once and returns the same list the second time", async () => {
        const first = await tripPackingService.create(trip, USER);
        const second = await tripPackingService.create(trip, USER);

        expect(first).toMatchObject({ created: true, packing: { items: [], customCategories: [], aiNotes: [] } });
        expect(first.packing.progress).toEqual({ total: 0, packed: 0, percent: 0, complete: false, byCategory: [] });
        expect(second.created).toBe(false);
        expect(second.packing.id).toBe(first.packing.id);
        expect(store.state.lists).toHaveLength(1);
    });

    it("deletes the list and its items (and may be repeated)", async () => {
        await tripPackingService.addItem(trip, USER, { name: "Hat" });
        await tripPackingService.addItem(trip, OTHER, { name: "Hat" });

        expect(await tripPackingService.remove(trip, USER)).toEqual({ message: "Packing list deleted", packing: null });
        expect(await tripPackingService.remove(trip, USER)).toMatchObject({ packing: null });

        expect(store.state.lists).toHaveLength(1);
        expect(store.state.items).toHaveLength(1);
        expect(store.state.items[0].userId).toBe(OTHER);
    });
});

describe("addItem", () => {
    it("adds an item by hand, makes the list on the spot and fills in the defaults", async () => {
        const result = await tripPackingService.addItem(trip, USER, { name: "  Sun   cream " });

        expect(result.item).toMatchObject({ name: "Sun cream", category: "other", quantity: 1, note: "", packed: false, packedAt: null, source: "manual" });
        expect(result.progress).toMatchObject({ total: 1, packed: 0, percent: 0 });
        expect(store.state.lists).toHaveLength(1);
        expect(store.state.items[0]).toMatchObject({ tripId: trip._id, userId: USER, source: "manual" });
    });

    it("keeps the category, quantity and note that were sent", async () => {
        const { item } = await tripPackingService.addItem(trip, USER, { name: "Socks", category: "clothing", quantity: 5, note: " wool " });
        expect(item).toMatchObject({ category: "clothing", quantity: 5, note: "wool" });
    });

    it.each([
        [{}, "INVALID_NAME"],
        [{ name: "" }, "INVALID_NAME"],
        [{ name: "   " }, "INVALID_NAME"],
        [{ name: 5 }, "INVALID_NAME"],
        [{ name: "a".repeat(81) }, "INVALID_NAME"],
        [{ name: "Hat", quantity: 0 }, "INVALID_QUANTITY"],
        [{ name: "Hat", quantity: 100 }, "INVALID_QUANTITY"],
        [{ name: "Hat", quantity: 1.5 }, "INVALID_QUANTITY"],
        [{ name: "Hat", quantity: "2" }, "INVALID_QUANTITY"],
        [{ name: "Hat", note: 5 }, "INVALID_NOTE"],
        [{ name: "Hat", note: "n".repeat(201) }, "INVALID_NOTE"],
        [{ name: "Hat", category: "shoes" }, "INVALID_CATEGORY"],
        [{ name: "Hat", category: 3 }, "INVALID_CATEGORY"],
        [{ name: "Hat", category: "64c000000000000000000099" }, "INVALID_CATEGORY"],
        [null, "INVALID_BODY"],
        [["Hat"], "INVALID_BODY"],
    ])("refuses %j (400 %s) and creates nothing", async (body, code) => {
        const err = await errorOf(tripPackingService.addItem(trip, USER, body));

        expect(err).toMatchObject({ status: 400, body: { code } });
        expect(store.state.lists).toHaveLength(0);
        expect(store.state.items).toHaveLength(0);
    });

    it("refuses an item that is already on the list, whatever its case or accents", async () => {
        await tripPackingService.addItem(trip, USER, { name: "Áo khoác" });

        for (const name of ["áo khoác", "AO KHOAC", "ao   khoac"]) {
            expect(await errorOf(tripPackingService.addItem(trip, USER, { name }))).toMatchObject({ status: 409, body: { code: "ITEM_EXISTS" } });
        }
        // somebody else may have the same item on their own list
        await expect(tripPackingService.addItem(trip, OTHER, { name: "Áo khoác" })).resolves.toBeDefined();
    });

    it("accepts the id of an own category and refuses one of somebody else's list", async () => {
        const { packing } = await tripPackingService.addCategory(trip, USER, { name: "Beach" });
        const beach = packing.customCategories[0].id;
        const { packing: theirs } = await tripPackingService.addCategory(trip, OTHER, { name: "Kids" });

        await expect(tripPackingService.addItem(trip, USER, { name: "Towel", category: beach })).resolves.toMatchObject({ item: { category: beach } });
        expect(await errorOf(tripPackingService.addItem(trip, USER, { name: "Toy", category: theirs.customCategories[0].id }))).toMatchObject({ body: { code: "INVALID_CATEGORY" } });
    });

    it(`holds at most ${MAX_ITEMS} items`, async () => {
        const { list } = await packingListRepository.ensure(trip._id, USER);
        store.state.items.push(...Array.from({ length: MAX_ITEMS }, (_, i) => ({ _id: `64d${String(i).padStart(21, "0")}`, listId: list._id, name: `item ${i}`, category: "other", quantity: 1, packed: false })));

        expect(await errorOf(tripPackingService.addItem(trip, USER, { name: "one more" }))).toMatchObject({ status: 400, body: { code: "LIMIT" } });
    });
});

describe("updateItem", () => {
    const seed = async () => (await tripPackingService.addItem(trip, USER, { name: "Jacket", category: "clothing", quantity: 1 })).item.id;

    it("changes only what was sent, and an AI item becomes the user's own", async () => {
        const id = await seed();
        store.state.items[0].source = "ai";

        const { item } = await tripPackingService.updateItem(trip, USER, id, { quantity: 3, note: "  blue  " });

        expect(item).toMatchObject({ name: "Jacket", category: "clothing", quantity: 3, note: "blue", source: "manual" });
    });

    it("renames, moves to another category and clears the note with null", async () => {
        const id = await seed();
        await tripPackingService.updateItem(trip, USER, id, { note: "x" });

        const { item } = await tripPackingService.updateItem(trip, USER, id, { name: "Rain jacket", category: "accessories", note: null });

        expect(item).toMatchObject({ name: "Rain jacket", category: "accessories", note: "" });
    });

    it("lets an item keep its own name, but not take the name of another item", async () => {
        const id = await seed();
        await tripPackingService.addItem(trip, USER, { name: "Boots" });

        await expect(tripPackingService.updateItem(trip, USER, id, { name: "jacket" })).resolves.toBeDefined();
        expect(await errorOf(tripPackingService.updateItem(trip, USER, id, { name: "BOOTS" }))).toMatchObject({ status: 409, body: { code: "ITEM_EXISTS" } });
    });

    it.each([
        [{}, "NOTHING_TO_UPDATE"],
        [{ packed: true }, "NOTHING_TO_UPDATE"],
        [{ name: "" }, "INVALID_NAME"],
        [{ category: "nope" }, "INVALID_CATEGORY"],
        [{ quantity: 0 }, "INVALID_QUANTITY"],
        [{ note: 4 }, "INVALID_NOTE"],
    ])("refuses %j (%s)", async (body, code) => {
        const id = await seed();
        expect(await errorOf(tripPackingService.updateItem(trip, USER, id, body))).toMatchObject({ status: 400, body: { code } });
    });

    it("404 for a missing item, a bad id, an item of another list and when there is no list", async () => {
        const id = await seed();

        expect(await errorOf(tripPackingService.updateItem(trip, USER, "64c0000000000000000000ff", { quantity: 2 }))).toMatchObject({ status: 404, body: { code: "ITEM_NOT_FOUND" } });
        expect(await errorOf(tripPackingService.updateItem(trip, USER, "not-an-id", { quantity: 2 }))).toMatchObject({ status: 404 });
        await tripPackingService.addItem(trip, OTHER, { name: "Mine" });
        expect(await errorOf(tripPackingService.updateItem(trip, OTHER, id, { quantity: 2 }))).toMatchObject({ status: 404, body: { code: "ITEM_NOT_FOUND" } });
        expect(await errorOf(tripPackingService.updateItem({ ...trip, _id: "64b0000000000000000000b2" }, USER, id, { quantity: 2 }))).toMatchObject({ status: 404, body: { code: "PACKING_NOT_FOUND" } });
    });
});

describe("setPacked, removeItem and the progress", () => {
    it("marks and unmarks an item, stamps the time and reports the progress", async () => {
        const a = (await tripPackingService.addItem(trip, USER, { name: "A", category: "clothing" })).item.id;
        await tripPackingService.addItem(trip, USER, { name: "B", category: "clothing" });
        await tripPackingService.addItem(trip, USER, { name: "C", category: "documents" });

        const marked = await tripPackingService.setPacked(trip, USER, a, { packed: true });
        expect(marked.item).toMatchObject({ packed: true });
        expect(marked.item.packedAt).toBeInstanceOf(Date);
        expect(marked.progress).toMatchObject({ total: 3, packed: 1, percent: 33, complete: false });
        expect(marked.progress.byCategory).toEqual([{ category: "clothing", total: 2, packed: 1 }, { category: "documents", total: 1, packed: 0 }]);

        const unmarked = await tripPackingService.setPacked(trip, USER, a, { packed: false });
        expect(unmarked.item).toMatchObject({ packed: false, packedAt: null });
        expect(unmarked.progress.packed).toBe(0);
    });

    it("is complete when every item is packed", async () => {
        const { item } = await tripPackingService.addItem(trip, USER, { name: "A" });
        const { progress } = await tripPackingService.setPacked(trip, USER, item.id, { packed: true });
        expect(progress).toMatchObject({ total: 1, packed: 1, percent: 100, complete: true });
    });

    it.each([[{}], [{ packed: "yes" }], [{ packed: 1 }], [null]])("refuses %j", async (body) => {
        const { item } = await tripPackingService.addItem(trip, USER, { name: "A" });
        expect(await errorOf(tripPackingService.setPacked(trip, USER, item.id, body))).toMatchObject({ status: 400 });
    });

    it("deletes an item and answers with the new progress", async () => {
        const { item } = await tripPackingService.addItem(trip, USER, { name: "A" });
        await tripPackingService.addItem(trip, USER, { name: "B" });

        const result = await tripPackingService.removeItem(trip, USER, item.id);

        expect(result.progress.total).toBe(1);
        expect(names()).toEqual(["B"]);
        expect(await errorOf(tripPackingService.removeItem(trip, USER, item.id))).toMatchObject({ status: 404 });
    });
});

describe("custom categories", () => {
    it("adds, renames and lists them (with their progress even when empty)", async () => {
        const added = await tripPackingService.addCategory(trip, USER, { name: "  Beach   day " });
        const id = added.packing.customCategories[0].id;
        expect(added.packing.customCategories).toEqual([{ id, name: "Beach day" }]);
        expect(added.packing.progress.byCategory).toEqual([{ category: id, total: 0, packed: 0 }]);

        const renamed = await tripPackingService.renameCategory(trip, USER, id, { name: "Pool" });
        expect(renamed.packing.customCategories[0].name).toBe("Pool");
        // keeping its own name is not a clash
        await expect(tripPackingService.renameCategory(trip, USER, id, { name: "pool" })).resolves.toBeDefined();
    });

    it.each([[{}], [{ name: "" }], [{ name: 3 }], [{ name: "n".repeat(41) }]])("refuses the name %j and makes no list", async (body) => {
        expect(await errorOf(tripPackingService.addCategory(trip, USER, body))).toMatchObject({ status: 400, body: { code: "INVALID_CATEGORY_NAME" } });
        expect(store.state.lists).toHaveLength(0);
    });

    it("refuses a name that is taken, also by a standard category", async () => {
        await tripPackingService.addCategory(trip, USER, { name: "Kids" });

        expect(await errorOf(tripPackingService.addCategory(trip, USER, { name: "kids" }))).toMatchObject({ status: 409, body: { code: "CATEGORY_EXISTS" } });
        expect(await errorOf(tripPackingService.addCategory(trip, USER, { name: "Clothing" }))).toMatchObject({ status: 409, body: { code: "CATEGORY_EXISTS" } });
    });

    it("allows at most 10 own categories", async () => {
        for (let i = 0; i < 10; i++) {
            await tripPackingService.addCategory(trip, USER, { name: `Group ${i}` });
        }
        expect(await errorOf(tripPackingService.addCategory(trip, USER, { name: "One more" }))).toMatchObject({ status: 400, body: { code: "LIMIT" } });
    });

    it("renaming to the name of another category is refused; an unknown category is 404", async () => {
        await tripPackingService.addCategory(trip, USER, { name: "Kids" });
        const { packing } = await tripPackingService.addCategory(trip, USER, { name: "Beach" });
        const beach = packing.customCategories[1].id;

        expect(await errorOf(tripPackingService.renameCategory(trip, USER, beach, { name: "KIDS" }))).toMatchObject({ status: 409 });
        expect(await errorOf(tripPackingService.renameCategory(trip, USER, "64c0000000000000000000ff", { name: "X" }))).toMatchObject({ status: 404, body: { code: "CATEGORY_NOT_FOUND" } });
        expect(await errorOf(tripPackingService.renameCategory(trip, OTHER, beach, { name: "X" }))).toMatchObject({ status: 404, body: { code: "PACKING_NOT_FOUND" } });
        expect(await errorOf(tripPackingService.removeCategory(trip, USER, "64c0000000000000000000ff"))).toMatchObject({ status: 404 });
    });

    it("deleting a category keeps its items: they move to other", async () => {
        const { packing } = await tripPackingService.addCategory(trip, USER, { name: "Beach" });
        const beach = packing.customCategories[0].id;
        await tripPackingService.addItem(trip, USER, { name: "Towel", category: beach });

        const result = await tripPackingService.removeCategory(trip, USER, beach);

        expect(result.packing.customCategories).toEqual([]);
        expect(result.packing.items).toMatchObject([{ name: "Towel", category: "other" }]);
    });
});

describe("generate (AI suggestions)", () => {
    it("sends the trip, the dates, the days, the activities, the type and the weather rule, and stores the checked answer", async () => {
        answer("```json\n" + JSON.stringify(aiAnswer(sample())) + "\n```");
        travelPreferenceService.promptSection.mockResolvedValue("\n        - Sở thích: leo núi");

        const result = await tripPackingService.generate(trip, USER, { tripType: "adventure", notes: "đi cùng trẻ nhỏ" });

        const prompt = sendMessage.mock.calls[0][0];
        expect(travelPreferenceService.promptSection).toHaveBeenCalledWith(USER);
        for (const part of ["Đà Lạt 3N", "Lâm Đồng", "2026-12-20", "2026-12-22", "3 ngày", "Hồ Xuân Hương", "Đạp vịt trên hồ", "Langbiang", "Leo núi Langbiang", "adventure", "đi cùng trẻ nhỏ", "khí hậu điển hình", "Sở thích: leo núi", "clothing", "dùng tiếng Việt"]) {
            expect(prompt).toContain(part);
        }
        // an empty place + activity is left out, a very long activity is cut
        expect(prompt).not.toContain('"place":"","activity":""');
        expect(prompt).not.toContain("Leo núi Langbiang ".repeat(10));
        expect(result.summary).toEqual({ added: 4, removed: 0, kept: 0 });
        expect(result.packing.aiNotes).toEqual(["Trời lạnh về đêm (ước đoán theo mùa)"]);
        expect(result.packing.aiGeneratedAt).toBeInstanceOf(Date);
        expect(result.packing.items).toHaveLength(4);
        expect(result.packing.items[0]).toMatchObject({ name: "Áo khoác", category: "clothing", quantity: 2, note: "because Áo khoác", source: "ai", packed: false });
        expect(result.packing.progress).toMatchObject({ total: 4, packed: 0, percent: 0 });
    });

    it("works without dates or days, counting the days from the dates when the trip has none planned", async () => {
        tripDayRepository.findByTripId.mockResolvedValue([]);
        answer(aiAnswer(sample()));
        await tripPackingService.generate(trip, USER, undefined);
        expect(sendMessage.mock.calls[0][0]).toContain("3 ngày");
        expect(sendMessage.mock.calls[0][0]).toContain("không rõ");

        sendMessage.mockClear();
        await tripPackingService.generate({ ...trip, startDate: undefined, endDate: undefined }, OTHER, {});
        const prompt = sendMessage.mock.calls[0][0];
        expect(prompt).toContain("chưa rõ ngày khởi hành");
        expect(prompt).not.toMatch(/\d+ ngày/);
    });

    it("ignores the AI's unknown categories, repeated names, bad quantities and cuts the notes", async () => {
        answer(aiAnswer(
            [
                suggestion("Hat", "accessories", { quantity: 1.5 }),
                suggestion("HAT", "accessories"),
                suggestion("Boots", "shoes"),
                { name: "", category: "other" },
                suggestion("Socks", "clothing", { quantity: 500, reason: "r".repeat(500) }),
                suggestion("Map", "other"),
            ],
            ["a", "", 5, "b", "c", "d", "e", "f"],
        ));

        const { packing } = await tripPackingService.generate(trip, USER, {});

        expect(packing.items.map((i) => i.name)).toEqual(["Hat", "Socks", "Map"]);
        expect(packing.items[0].quantity).toBe(1);
        expect(packing.items[1]).toMatchObject({ quantity: 1 });
        expect(packing.items[1].note).toHaveLength(200);
        expect(packing.aiNotes).toEqual(["a", "b", "c", "d", "e"]);
    });

    it("asking again replaces the AI items that are not packed and keeps the user's items and packed ones", async () => {
        answer(aiAnswer(sample()));
        const first = await tripPackingService.generate(trip, USER, {});
        const jacket = first.packing.items.find((i) => i.name === "Áo khoác");
        await tripPackingService.setPacked(trip, USER, jacket.id, { packed: true });
        await tripPackingService.addItem(trip, USER, { name: "Máy ảnh", category: "electronics" });
        // an AI item the user edited is theirs from then on
        await tripPackingService.updateItem(trip, USER, first.packing.items.find((i) => i.name === "Hộ chiếu").id, { quantity: 2 });

        answer(aiAnswer([suggestion("Áo khoác"), suggestion("máy ảnh", "electronics"), suggestion("Hộ chiếu", "documents"), suggestion("Mũ", "accessories"), suggestion("Ô", "accessories")]));
        const again = await tripPackingService.generate(trip, USER, {});

        // kept: the packed jacket, the camera, the edited passport; replaced: the 2 other AI items; new: hat, umbrella
        expect(again.summary).toEqual({ added: 2, removed: 2, kept: 3 });
        expect(names().sort()).toEqual(["Hộ chiếu", "Máy ảnh", "Mũ", "Ô", "Áo khoác"].sort());
        expect(again.packing.items.find((i) => i.name === "Áo khoác")).toMatchObject({ packed: true, id: jacket.id });
        expect(again.packing.items.find((i) => i.name === "Máy ảnh").source).toBe("manual");
        // the kept names are given to the AI so it does not repeat them
        expect(sendMessage.mock.calls[1][0]).toContain("Máy ảnh");
    });

    it("does not go over the limit of items", async () => {
        const { list } = await packingListRepository.ensure(trip._id, USER);
        store.state.items.push(...Array.from({ length: MAX_ITEMS - 1 }, (_, i) => ({ _id: `64d${String(i).padStart(21, "0")}`, listId: list._id, name: `mine ${i}`, category: "other", quantity: 1, packed: false, source: "manual" })));
        answer(aiAnswer(sample()));

        const result = await tripPackingService.generate(trip, USER, {});

        expect(result.summary.added).toBe(1);
        expect(store.state.items).toHaveLength(MAX_ITEMS);
    });

    it("saves nothing when the AI is down, answers nothing, answers text or answers too little", async () => {
        await tripPackingService.addItem(trip, USER, { name: "Mine" });
        const before = structuredClone(store.state);

        sendMessage.mockRejectedValueOnce(Object.assign(new Error("down"), { status: 503, body: { code: "AI_BUSY" } }));
        expect(await errorOf(tripPackingService.generate(trip, USER, {}))).toMatchObject({ status: 503 });

        getResponseText.mockReturnValue(null);
        expect(await errorOf(tripPackingService.generate(trip, USER, {}))).toMatchObject({ status: 502, body: { code: "AI_INVALID_RESPONSE" } });

        answer("Sorry, I cannot do that");
        expect(await errorOf(tripPackingService.generate(trip, USER, {}))).toMatchObject({ status: 502, body: { code: "AI_INVALID_RESPONSE" } });

        answer({ notes: ["no items"] });
        expect(await errorOf(tripPackingService.generate(trip, USER, {}))).toMatchObject({ status: 502 });

        answer(aiAnswer([suggestion("Only one")]));
        expect(await errorOf(tripPackingService.generate(trip, USER, {}))).toMatchObject({ status: 502 });

        expect(store.state.items).toEqual(before.items);
        expect(store.state.lists[0].aiGeneratedAt).toBeUndefined();
    });

    it("does not create a list when the AI fails for a person without one", async () => {
        answer("nonsense");
        await errorOf(tripPackingService.generate(trip, USER, {}));
        expect(store.state.lists).toHaveLength(0);
    });

    it("refuses bad options before it calls the AI", async () => {
        for (const options of [{ tripType: "tourist" }, { tripType: 3 }, { notes: 5 }, { notes: "n".repeat(301) }]) {
            expect(await errorOf(tripPackingService.generate(trip, USER, options))).toMatchObject({ status: 400 });
        }
        expect(startChat).not.toHaveBeenCalled();
    });
});

describe("cleanOptions / validateAnswer", () => {
    it("takes no options, null options and the known ones", () => {
        expect(cleanOptions(undefined)).toEqual({ tripType: null, notes: "" });
        expect(cleanOptions({ tripType: null, notes: null })).toEqual({ tripType: null, notes: "" });
        expect(cleanOptions({ tripType: "family", notes: "  kids " })).toEqual({ tripType: "family", notes: "kids" });
    });

    it("needs a list of items, and at most 80 are kept", () => {
        expect(() => validateAnswer(undefined)).toThrowError(/no items/);
        expect(() => validateAnswer({ items: "x" })).toThrowError(/no items/);
        const many = Array.from({ length: 120 }, (_, i) => suggestion(`Thing ${i}`, "other"));
        expect(validateAnswer({ items: many }).items).toHaveLength(80);
    });
});

describe("stats", () => {
    it("counts lists, lists the AI worked on, items and packed items, never their content", async () => {
        answer(aiAnswer(sample()));
        await tripPackingService.generate(trip, USER, {});
        await tripPackingService.addItem(trip, OTHER, { name: "Hat" });
        await tripPackingService.setPacked(trip, OTHER, store.state.items.at(-1)._id, { packed: true });

        expect(await tripPackingService.stats()).toEqual({ lists: 2, aiLists: 1, items: 5, packed: 1 });
    });
});
