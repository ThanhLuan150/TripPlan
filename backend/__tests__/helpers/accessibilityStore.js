// In-memory stand-in for everything AI-011 reads and writes, so the real routes and services run.
export const OWNER = "64b000000000000000000001";
export const OTHER = "64b000000000000000000002";
export const ADMIN = "64b000000000000000000009";

export const AT = { latitude: 16.06, longitude: 108.22, location: "Đà Nẵng, Việt Nam" };

// what the Overpass API answers around the place (one element per kind of thing it can tell)
export const ELEMENTS = [
    { type: "way", id: 1, center: { lat: 16.06, lon: 108.22 }, tags: { name: "Bảo tàng Chăm", wheelchair: "limited", "toilets:wheelchair": "yes", changing_table: "yes", step_count: "12", ele: "6" } },
    { type: "node", id: 2, lat: 16.0603, lon: 108.22, tags: { highway: "steps" } },
    { type: "node", id: 3, lat: 16.0604, lon: 108.22, tags: { highway: "elevator" } },
    { type: "node", id: 4, lat: 16.061, lon: 108.22, tags: { highway: "bus_stop", name: "Trạm A" } },
    { type: "node", id: 5, lat: 16.062, lon: 108.22, tags: { public_transport: "platform", wheelchair: "yes" } },
    { type: "node", id: 6, lat: 16.0609, lon: 108.22, tags: { amenity: "toilets", wheelchair: "no" } },
    { type: "relation", id: 7, tags: { name: "no position" } },
];

export const createAccessibilityStore = () => {
    const state = {};
    const clone = (value) => (value === undefined || value === null ? value : structuredClone(value));
    const same = (a, b) => String(a) === String(b);
    let seq = 0;
    const nextId = () => `64e${String(++seq).padStart(21, "0")}`;

    const reset = () => {
        seq = 0;
        Object.assign(state, { preferences: {}, destinations: [], assessments: [], sources: [], categories: [], usage: [], settings: null });
    };
    reset();

    const install = ({ data, admin }) => {
        const destination = (id) => state.destinations.find((d) => same(d._id, id));
        data.findPreference.mockImplementation(async (userId) => clone(state.preferences[userId] ?? null));
        data.savePreference.mockImplementation(async (userId, value) => clone((state.preferences[userId] = { userId, ...value, updatedAt: new Date() })));
        data.createAssessment.mockImplementation(async (value) => {
            const row = { _id: nextId(), ...clone(value), destinationId: String(value.destinationId), userId: String(value.userId) };
            state.assessments.push(row);
            return clone(row);
        });
        data.findFreshAssessment.mockImplementation(async (userId, destinationId, cacheKey, now) =>
            clone(state.assessments.findLast((a) => same(a.userId, userId) && same(a.destinationId, destinationId) && a.cacheKey === cacheKey && a.expiresAt > now) ?? null));
        data.findAssessmentOwned.mockImplementation(async (id, userId) => clone(state.assessments.find((a) => same(a._id, id) && same(a.userId, userId)) ?? null));
        data.findDestination.mockImplementation(async (id) => clone(destination(id) ?? null));
        data.findDestinationByKey.mockImplementation(async (key) => clone(state.destinations.find((d) => d.key === key) ?? null));
        data.ensureDestination.mockImplementation(async (key, value) => {
            let row = state.destinations.find((d) => d.key === key);
            if (!row) {
                row = { _id: nextId(), key, facts: [], viewers: [], listed: false, ...value, updatedAt: new Date() };
                state.destinations.push(row);
            }
            return clone(row);
        });
        data.updateDestination.mockImplementation(async (id, value) => clone(Object.assign(destination(id), clone(value), { updatedAt: new Date() })));
        data.addViewer.mockImplementation(async (id, userId) => {
            const row = destination(id);
            if (!row.viewers.includes(String(userId))) row.viewers.push(String(userId));
        });
        const matching = (q, province) => (d) => (!q || d.name.toLowerCase().includes(q.toLowerCase())) && (!province || d.province === province);
        data.searchDestinations.mockImplementation(async ({ userId, q, province }) =>
            clone(state.destinations.filter(matching(q, province)).filter((d) => d.listed || d.viewers.includes(String(userId))).sort((a, b) => a.name.localeCompare(b.name))));
        data.listListed.mockImplementation(async ({ q }) => clone(state.destinations.filter(matching(q)).filter((d) => d.listed)));
        data.removeDestination.mockImplementation(async (id) => {
            state.assessments = state.assessments.filter((a) => !same(a.destinationId, id));
            state.destinations = state.destinations.filter((d) => !same(d._id, id));
        });
        data.countFactsOfSource.mockImplementation(async (id) => state.destinations.filter((d) => d.facts.some((f) => same(f.sourceId, id))).length);
        data.countListed.mockImplementation(async () => state.destinations.filter((d) => d.listed).length);

        admin.getSettings.mockImplementation(async () => clone(state.settings));
        admin.saveSettings.mockImplementation(async (update) => clone((state.settings = { ...state.settings, ...update, updatedAt: new Date() })));
        admin.recordUsage.mockImplementation(async (row) => {
            state.usage.push({ createdAt: new Date(), ...row, userId: String(row.userId) });
        });
        admin.latestCountedSince.mockImplementation(async (userId, since, limit) =>
            state.usage.filter((u) => same(u.userId, userId) && ["ok", "blocked"].includes(u.status) && u.createdAt >= since).map((u) => u.createdAt).reverse().slice(0, limit));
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
        admin.listCategories.mockImplementation(async () => clone(state.categories));
        admin.saveCategory.mockImplementation(async (key, value) => {
            let row = state.categories.find((c) => c.key === key);
            if (!row) state.categories.push((row = { key }));
            return clone(Object.assign(row, value));
        });
        admin.removeCategory.mockImplementation(async (key) => {
            state.categories = state.categories.filter((c) => c.key !== key);
        });
        admin.listSources.mockImplementation(async () => clone(state.sources));
        admin.findSource.mockImplementation(async (id) => clone(state.sources.find((s) => same(s._id, id)) ?? null));
        admin.createSource.mockImplementation(async (value) => {
            const row = { _id: nextId(), createdAt: new Date(), ...value };
            state.sources.push(row);
            return clone(row);
        });
        admin.updateSource.mockImplementation(async (id, value) => clone(Object.assign(state.sources.find((s) => same(s._id, id)), value)));
        admin.removeSource.mockImplementation(async (id) => {
            state.sources = state.sources.filter((s) => !same(s._id, id));
        });
    };

    return { state, reset, install };
};
