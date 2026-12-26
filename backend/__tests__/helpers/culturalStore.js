// In-memory stand-in for everything AI-012 reads and writes, so the real routes and services run.
export const OWNER = "64b000000000000000000001";
export const OTHER = "64b000000000000000000002";
export const ADMIN = "64b000000000000000000009";
export const TRIP = "64b0000000000000000000a1";

export const createCulturalStore = () => {
    const state = {};
    const clone = (value) => (value === undefined || value === null ? value : structuredClone(value));
    const same = (a, b) => String(a) === String(b);
    let seq = 0;
    const nextId = () => `64e${String(++seq).padStart(21, "0")}`;
    const reset = () => {
        seq = 0;
        Object.assign(state, { guides: [], queries: [], sources: [], usage: [], settings: null });
    };
    reset();

    const install = ({ data, admin }) => {
        const add = (list, value) => {
            const row = { _id: nextId(), saved: false, status: "visible", ...clone(value), userId: String(value.userId) };
            list.push(row);
            return clone(row);
        };
        const visible = (id, userId) => state.guides.find((g) => same(g._id, id) && same(g.userId, userId) && g.status === "visible");
        data.createGuide.mockImplementation(async (value) => add(state.guides, value));
        data.findGuideOwned.mockImplementation(async (id, userId) => clone(visible(id, userId) ?? null));
        data.findFreshGuide.mockImplementation(async (userId, cacheKey, now) =>
            clone(state.guides.findLast((g) => same(g.userId, userId) && g.cacheKey === cacheKey && g.status === "visible" && g.expiresAt > now) ?? null));
        data.listGuides.mockImplementation(async (userId, { saved }) =>
            clone(state.guides.filter((g) => same(g.userId, userId) && g.status === "visible" && (!saved || g.saved)).reverse()));
        data.setSaved.mockImplementation(async (id, userId, saved) => clone(Object.assign(visible(id, userId), { saved })));
        data.removeGuideOwned.mockImplementation(async (id) => {
            state.guides = state.guides.filter((g) => !same(g._id, id));
        });
        data.createQuery.mockImplementation(async (value) => add(state.queries, value));
        data.listQueries.mockImplementation(async (userId, { skip, limit }) =>
            clone(state.queries.filter((q) => same(q.userId, userId)).reverse().slice(skip, skip + limit)));
        data.countQueries.mockImplementation(async (userId) => state.queries.filter((q) => same(q.userId, userId)).length);
        data.removeQueryOwned.mockImplementation(async (id, userId) => {
            const before = state.queries.length;
            state.queries = state.queries.filter((q) => !(same(q._id, id) && same(q.userId, userId)));
            return { deletedCount: before - state.queries.length };
        });
        data.adminListGuides.mockImplementation(async ({ flagged, hidden }) =>
            clone(state.guides.filter((g) => (!flagged || g.flags.length) && (!hidden || g.status === "hidden")).map(({ userId, ...g }) => g)));
        data.adminFindGuide.mockImplementation(async (id) => clone(state.guides.find((g) => same(g._id, id)) ?? null));
        data.setGuideStatus.mockImplementation(async (id, status) => clone(Object.assign(state.guides.find((g) => same(g._id, id)), { status })));
        data.removeGuide.mockImplementation(async (id) => {
            state.guides = state.guides.filter((g) => !same(g._id, id));
        });
        data.listFlaggedAnswers.mockImplementation(async () => clone(state.queries.filter((q) => q.flags.length)));
        data.removeQuery.mockImplementation(async (id) => {
            const before = state.queries.length;
            state.queries = state.queries.filter((q) => !same(q._id, id));
            return { deletedCount: before - state.queries.length };
        });
        data.countContent.mockImplementation(async () => ({
            guides: state.guides.length,
            savedGuides: state.guides.filter((g) => g.saved).length,
            hiddenGuides: state.guides.filter((g) => g.status === "hidden").length,
            flaggedGuides: state.guides.filter((g) => g.flags.length).length,
            questions: state.queries.length,
            flaggedAnswers: state.queries.filter((q) => q.flags.length).length,
        }));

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
        admin.listSources.mockImplementation(async () => clone(state.sources));
        admin.findActiveSources.mockImplementation(async (code) => clone(state.sources.filter((s) => s.status === "active" && [code, ""].includes(s.countryCode))));
        admin.findSource.mockImplementation(async (id) => clone(state.sources.find((s) => same(s._id, id)) ?? null));
        admin.createSource.mockImplementation(async (value) => {
            const row = { _id: nextId(), createdAt: new Date(), updatedAt: new Date(), ...value };
            state.sources.push(row);
            return clone(row);
        });
        admin.updateSource.mockImplementation(async (id, value) => clone(Object.assign(state.sources.find((s) => same(s._id, id)), value, { updatedAt: new Date(Date.now() + 1000) })));
        admin.removeSource.mockImplementation(async (id) => {
            state.sources = state.sources.filter((s) => !same(s._id, id));
        });
    };

    return { state, reset, install };
};
