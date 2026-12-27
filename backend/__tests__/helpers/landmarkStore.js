// In-memory stand-in for everything AI-014 reads and writes, so the real routes and services run and a test can check
// what is really stored (including the private photo bucket).
import { Readable } from "node:stream";

export const OWNER = "64b000000000000000000001";
export const OTHER = "64b000000000000000000002";
export const ADMIN = "64b000000000000000000009";
export const TRIP = "64b0000000000000000000a1";

// a JPEG header is all the type check needs
export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
export const GIF = Buffer.from("GIF89a0000000000");

export const createLandmarkStore = () => {
    const state = {};
    const clone = (value) => (value === undefined || value === null ? value : structuredClone(value));
    const same = (a, b) => String(a) === String(b);
    let seq = 0;
    const nextId = () => `64d${String(++seq).padStart(21, "0")}`;

    const reset = () => {
        seq = 0;
        Object.assign(state, { images: new Map(), recognitions: [], candidates: [], turns: [], saved: [], sources: [], usage: [], settings: null });
    };
    reset();

    const install = ({ image, landmark, admin }) => {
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

        const own = (list, id, userId) => clone(list.find((r) => same(r._id, id) && same(r.userId, userId)) ?? null);
        const insert = (list, data) => {
            const row = { _id: nextId(), createdAt: new Date(), ...data };
            list.push(row);
            return clone(row);
        };
        landmark.create.mockImplementation(async (data) => insert(state.recognitions, data));
        landmark.update.mockImplementation(async (id, data) => clone(Object.assign(state.recognitions.find((r) => same(r._id, id)), data)));
        landmark.findOwned.mockImplementation(async (id, userId) => own(state.recognitions, id, userId));
        landmark.listByUser.mockImplementation(async (userId, { skip, limit }) => clone(state.recognitions.filter((r) => same(r.userId, userId)).reverse().slice(skip, skip + limit)));
        landmark.countByUser.mockImplementation(async (userId) => state.recognitions.filter((r) => same(r.userId, userId)).length);
        landmark.remove.mockImplementation(async (id) => {
            state.recognitions = state.recognitions.filter((r) => !same(r._id, id));
            state.candidates = state.candidates.filter((c) => !same(c.recognitionId, id));
            state.turns = state.turns.filter((t) => !same(t.recognitionId, id));
        });
        landmark.listImagesOlderThan.mockImplementation(async (before) => clone(state.recognitions.filter((r) => r.imageReference && r.createdAt < before)));
        landmark.countImages.mockImplementation(async () => state.recognitions.filter((r) => r.imageReference).length);
        landmark.createCandidates.mockImplementation(async (rows) => rows.map((row) => insert(state.candidates, row)));
        landmark.listCandidates.mockImplementation(async (id) => clone(state.candidates.filter((c) => same(c.recognitionId, id))));
        landmark.listTopCandidates.mockImplementation(async (ids) => clone(state.candidates.filter((c) => c.position <= 1 && ids.some((id) => same(id, c.recognitionId)))));
        landmark.addConversation.mockImplementation(async (data) => insert(state.turns, data));
        landmark.listConversations.mockImplementation(async (id, userId) => clone(state.turns.filter((t) => same(t.recognitionId, id) && same(t.userId, userId))));
        landmark.listSaved.mockImplementation(async (userId) => clone(state.saved.filter((s) => same(s.userId, userId)).reverse()));
        landmark.countSaved.mockImplementation(async (userId) => state.saved.filter((s) => same(s.userId, userId)).length);
        landmark.findSavedByCandidates.mockImplementation(async (userId, ids) => clone(state.saved.filter((s) => same(s.userId, userId) && ids.some((id) => same(id, s.candidateId)))));
        landmark.save.mockImplementation(async (userId, candidateId, data) => {
            const found = state.saved.find((s) => same(s.userId, userId) && same(s.candidateId, candidateId));
            return found ? clone(found) : insert(state.saved, { ...clone(data), userId: String(userId), candidateId: String(candidateId) });
        });
        landmark.findSavedOwned.mockImplementation(async (id, userId) => own(state.saved, id, userId));
        landmark.removeSavedOwned.mockImplementation(async (id, userId) => {
            const before = state.saved.length;
            state.saved = state.saved.filter((s) => !(same(s._id, id) && same(s.userId, userId)));
            return state.saved.length < before;
        });

        admin.getSettings.mockImplementation(async () => clone(state.settings));
        admin.saveSettings.mockImplementation(async (update) => clone((state.settings = { ...state.settings, ...update, updatedAt: new Date() })));
        admin.recordUsage.mockImplementation(async (row) => {
            state.usage.push({ createdAt: new Date(), ...row, userId: String(row.userId) });
        });
        admin.latestCountedSince.mockImplementation(async (userId, since, limit) =>
            state.usage.filter((u) => same(u.userId, userId) && ["ok", "unknown"].includes(u.status) && u.createdAt >= since).map((u) => u.createdAt).reverse().slice(0, limit));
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
        admin.countUsage.mockImplementation(async (from, to) => group(from, to, (u) => ({ kind: u.kind, status: u.status })));
        admin.countByDay.mockImplementation(async (from, to) => group(from, to, (u) => ({ day: u.createdAt.toISOString().slice(0, 10), status: u.status })));
        admin.countFailures.mockImplementation(async (from, to) => group(from, to, (u) => (["failed", "blocked"].includes(u.status) ? u.code : null)));
        admin.distinctUsers.mockImplementation(async (from, to) => [...new Set(state.usage.filter((u) => u.createdAt >= from && u.createdAt < to).map((u) => u.userId))]);
        admin.listRecentFailures.mockImplementation(async (limit) => clone(state.usage.filter((u) => ["failed", "blocked"].includes(u.status)).reverse().slice(0, limit)));
        admin.listSources.mockImplementation(async () => clone([...state.sources].reverse()));
        admin.findActiveSources.mockImplementation(async () => clone(state.sources.filter((s) => s.status === "active")));
        admin.findSource.mockImplementation(async (id) => clone(state.sources.find((s) => same(s._id, id)) ?? null));
        admin.createSource.mockImplementation(async (data) => insert(state.sources, data));
        admin.updateSource.mockImplementation(async (id, data) => clone(Object.assign(state.sources.find((s) => same(s._id, id)), data)));
        admin.removeSource.mockImplementation(async (id) => {
            state.sources = state.sources.filter((s) => !same(s._id, id));
        });
    };

    return { state, reset, install };
};
