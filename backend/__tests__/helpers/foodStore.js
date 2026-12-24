// In-memory stand-in for everything AI-010 reads and writes, so the real routes and services run and a test can check
// what is really stored (including the private photo bucket).
import { Readable } from "node:stream";

export const OWNER = "64b000000000000000000001";
export const OTHER = "64b000000000000000000002";
export const ADMIN = "64b000000000000000000009";
export const TRIP = "64b0000000000000000000a1";

// a JPEG header is all the type check needs
export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
export const GIF = Buffer.from("GIF89a0000000000");

export const MENU = {
    readable: true,
    menuLanguage: "vi",
    text: "MÓN CHÍNH\nPhở bò - tái, nạm 45.000đ\nĐậu hũ sốt cà 35.000đ\nBánh flan 15.000đ",
    dishes: [
        {
            name: "Phở bò", translatedName: "Beef pho", description: "tái, nạm", category: "Main", cookingMethod: "Simmered",
            price: { text: "45.000đ", amount: 45000, currency: "vnd" },
            listedIngredients: [
                { name: "beef", asWritten: "bò", english: "beef", flags: ["meat"] },
                { name: "herbs", asWritten: "rau thơm", english: "herbs", flags: [] },
            ],
            inferredIngredients: [{ name: "fish sauce", english: "fish sauce", certainty: "possible", flags: ["fish"] }],
            uncertainties: ["Is the broth made with pork bones?", "This dish is 100% safe."],
            confidence: 0.92,
        },
        {
            name: "Đậu hũ sốt cà", translatedName: "Tofu in tomato sauce", description: "", category: "Main", cookingMethod: "",
            price: { text: "35.000đ", amount: 35000, currency: "VND" },
            listedIngredients: [{ name: "tofu", asWritten: "Đậu hũ", english: "tofu", flags: ["soy"] }],
            inferredIngredients: [{ name: "tomato", english: "tomato", certainty: "likely", flags: ["rock"] }],
            confidence: 0.8,
        },
        { name: "Bánh flan", category: "Dessert", price: null, inferredIngredients: [{ name: "egg", english: "egg" }, { name: "milk", english: "milk", certainty: "likely" }], confidence: 0.7 },
        { description: "no name, dropped" },
    ],
};

export const createFoodStore = () => {
    const state = {};
    const clone = (value) => (value === undefined || value === null ? value : structuredClone(value));
    const same = (a, b) => String(a) === String(b);
    let seq = 0;
    const nextId = () => `64d${String(++seq).padStart(21, "0")}`;

    const reset = () => {
        seq = 0;
        Object.assign(state, { images: new Map(), analyses: [], dishes: [], preferences: {}, saved: [], usage: [], settings: null });
    };
    reset();

    const install = ({ image, menu, preference, saved, food }) => {
        image.save.mockImplementation(async (buffer, meta) => {
            const id = nextId();
            state.images.set(id, { _id: id, length: buffer.length, buffer, ...meta });
            return id;
        });
        image.findById.mockImplementation(async (id) => state.images.get(String(id)) ?? null);
        image.openDownloadStream.mockImplementation((id) => Readable.from([state.images.get(String(id)).buffer]));
        image.remove.mockImplementation(async (id) => {
            state.images.delete(String(id));
        });

        const analysisOf = (id) => state.analyses.find((a) => same(a._id, id));
        menu.create.mockImplementation(async (data) => {
            const row = { _id: nextId(), createdAt: new Date(), dishCount: 0, menuLanguage: "", extractedText: "", ...data };
            state.analyses.push(row);
            return clone(row);
        });
        menu.update.mockImplementation(async (id, data) => clone(Object.assign(analysisOf(id), data)));
        menu.findOwned.mockImplementation(async (id, userId) => clone(state.analyses.find((a) => same(a._id, id) && same(a.userId, userId)) ?? null));
        menu.listByUser.mockImplementation(async (userId, { skip, limit }) => clone(state.analyses.filter((a) => same(a.userId, userId)).reverse().slice(skip, skip + limit)));
        menu.countByUser.mockImplementation(async (userId) => state.analyses.filter((a) => same(a.userId, userId)).length);
        menu.remove.mockImplementation(async (id) => {
            state.analyses = state.analyses.filter((a) => !same(a._id, id));
            state.dishes = state.dishes.filter((d) => !same(d.analysisId, id));
        });
        menu.listImagesOlderThan.mockImplementation(async (before) => clone(state.analyses.filter((a) => a.imageReference && a.createdAt < before)));
        menu.countImages.mockImplementation(async () => state.analyses.filter((a) => a.imageReference).length);
        menu.createDishes.mockImplementation(async (dishes) => {
            const rows = dishes.map((dish) => ({ _id: nextId(), ...dish, analysisId: String(dish.analysisId) }));
            state.dishes.push(...rows);
            return clone(rows);
        });
        menu.listDishes.mockImplementation(async (id) => clone(state.dishes.filter((d) => same(d.analysisId, id))));
        menu.findDishOwned.mockImplementation(async (id, userId) => clone(state.dishes.find((d) => same(d._id, id) && same(d.userId, userId)) ?? null));
        menu.addQuestion.mockImplementation(async (id, entry, keep) => {
            const dish = state.dishes.find((d) => same(d._id, id));
            dish.metadata.questions = [...dish.metadata.questions, entry].slice(-keep);
            return clone(dish);
        });

        preference.findByUser.mockImplementation(async (userId) => clone(state.preferences[userId] ?? null));
        preference.save.mockImplementation(async (userId, data) => {
            state.preferences[userId] = { userId, ...data, updatedAt: new Date() };
            return clone(state.preferences[userId]);
        });

        saved.listByUser.mockImplementation(async (userId) => clone(state.saved.filter((s) => same(s.userId, userId)).reverse()));
        saved.countByUser.mockImplementation(async (userId) => state.saved.filter((s) => same(s.userId, userId)).length);
        saved.save.mockImplementation(async (userId, dishId, dish) => {
            let row = state.saved.find((s) => same(s.userId, userId) && same(s.dishId, dishId));
            if (!row) {
                row = { _id: nextId(), userId: String(userId), dishId: String(dishId), dish: clone(dish), createdAt: new Date() };
                state.saved.push(row);
            }
            return clone(row);
        });
        saved.findByDishIds.mockImplementation(async (userId, ids) => clone(state.saved.filter((s) => same(s.userId, userId) && ids.some((id) => same(id, s.dishId)))));
        saved.removeOwned.mockImplementation(async (id, userId) => {
            const before = state.saved.length;
            state.saved = state.saved.filter((s) => !(same(s._id, id) && same(s.userId, userId)));
            return state.saved.length < before;
        });

        food.getSettings.mockImplementation(async () => clone(state.settings));
        food.saveSettings.mockImplementation(async (update) => clone((state.settings = { ...state.settings, ...update, updatedAt: new Date() })));
        food.recordUsage.mockImplementation(async (row) => {
            state.usage.push({ createdAt: new Date(), ...row, userId: String(row.userId) });
        });
        food.latestCountedSince.mockImplementation(async (userId, since, limit) =>
            state.usage.filter((u) => same(u.userId, userId) && ["ok", "unreadable"].includes(u.status) && u.createdAt >= since).map((u) => u.createdAt).reverse().slice(0, limit));
        const group = (from, to, key) => {
            const groups = new Map();
            for (const row of state.usage.filter((u) => u.createdAt >= from && u.createdAt < to)) {
                const id = key(row);
                if (!id) continue;
                const found = groups.get(JSON.stringify(id)) ?? { _id: id, count: 0, latency: 0, timed: 0 };
                found.count += 1;
                if (row.latencyMs !== undefined) {
                    found.latency += row.latencyMs;
                    found.timed += 1;
                }
                groups.set(JSON.stringify(id), found);
            }
            return [...groups.values()];
        };
        food.countUsage.mockImplementation(async (from, to) => group(from, to, (u) => ({ kind: u.kind, status: u.status })));
        food.countByDay.mockImplementation(async (from, to) => group(from, to, (u) => ({ day: u.createdAt.toISOString().slice(0, 10), status: u.status })));
        food.countFailures.mockImplementation(async (from, to) => group(from, to, (u) => (["failed", "blocked", "unreadable"].includes(u.status) ? u.code : null)));
        food.distinctUsers.mockImplementation(async (from, to) => [...new Set(state.usage.filter((u) => u.createdAt >= from && u.createdAt < to).map((u) => u.userId))]);
    };

    return { state, reset, install };
};
