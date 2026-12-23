// In-memory stand-in for everything AI-009 reads and writes: one trip with three days, its places and progress rows,
// disruptions, suggestions, history, usage and settings. `install(mocks)` wires the mocked repositories to it, so the
// real services run on realistic data and a test can check what is really stored afterwards.

export const OWNER = "64b000000000000000000001";
export const EDITOR = "64b000000000000000000002";
export const VIEWER = "64b000000000000000000003";
export const STRANGER = "64b000000000000000000004";
export const ADMIN = "64b000000000000000000009";
export const TRIP = "64b0000000000000000000a1";
export const DAY1 = "64e0000000000000000000a1";
export const DAY2 = "64e0000000000000000000a2";
export const DAY3 = "64e0000000000000000000a3";
export const LAKE = "64f0000000000000000000a1";
export const MARKET = "64f0000000000000000000a2";
export const FALLS = "64f0000000000000000000a3";
export const SHOP = "64f0000000000000000000a4";

export const createDisruptionStore = () => {
    const state = {};
    const clone = (value) => (value === undefined || value === null ? value : structuredClone(value));
    const same = (a, b) => String(a) === String(b);
    let seq = 0;
    const nextId = () => `64d${String(++seq).padStart(21, "0")}`;

    const place = (id, tripDayId, name, order) => ({ _id: id, tripDayId, nameLocation: name, challengeSummary: `Thăm ${name}`, location: `${name}, Đà Lạt`, latitude: "11.9", longitude: "108.4", points: 20, order });

    const reset = () => {
        seq = 0;
        Object.assign(state, {
            trip: { _id: TRIP, userId: OWNER, nameTrip: "Da Lat", location: "Lâm Đồng", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-22T00:00:00.000Z", status: "active" },
            days: [
                { _id: DAY1, day: 0, date: "2026-12-20T00:00:00.000Z", title: "Ngày 1" },
                { _id: DAY2, day: 1, date: "2026-12-21T00:00:00.000Z", title: "Ngày 2" },
                { _id: DAY3, day: 2, date: "2026-12-22T00:00:00.000Z", title: "Ngày 3" },
            ],
            places: [place(LAKE, DAY1, "Hồ Xuân Hương", 0), place(MARKET, DAY1, "Chợ đêm", 1), place(FALLS, DAY2, "Thác Datanla", 0), place(SHOP, DAY3, "Chợ Đà Lạt", 0)],
            progress: [LAKE, MARKET, FALLS, SHOP].map((chaId) => ({ _id: `p-${chaId}`, userId: OWNER, chaId, completed: false })),
            disruptions: [],
            suggestions: [],
            history: [],
            usage: [],
            settings: null,
            changes: [],
        });
    };
    reset();

    const install = (mocks) => {
        const { tripPlan, tripMember, tripDay, challenge, progress, user, disruption, suggestion, history, assistant, tripChange } = mocks;
        const memberships = { [EDITOR]: { role: "edit" }, [VIEWER]: { role: "view" } };
        tripPlan.findOwnedById.mockImplementation(async (id, userId) => (same(id, TRIP) && same(userId, state.trip.userId) ? state.trip : null));
        tripPlan.findById.mockImplementation(async (id) => (same(id, TRIP) ? state.trip : null));
        tripMember.findOne.mockImplementation(async (tripId, userId) => (same(tripId, TRIP) ? memberships[userId] ?? null : null));
        tripDay.findByTripId.mockImplementation(async (tripId) => (same(tripId, TRIP) ? clone(state.days) : []));
        challenge.findByTripDayId.mockImplementation(async (dayId) => clone(state.places.filter((p) => same(p.tripDayId, dayId)).sort((a, b) => a.order - b.order)));
        challenge.restore.mockImplementation(async (doc) => {
            const next = clone(Object.fromEntries(Object.entries(doc).filter(([, value]) => value !== undefined)));
            const index = state.places.findIndex((p) => same(p._id, doc._id));
            if (index === -1) state.places.push(next);
            else state.places[index] = next;
        });
        challenge.deleteByIds.mockImplementation(async (ids) => {
            state.places = state.places.filter((p) => !ids.some((id) => same(id, p._id)));
        });
        progress.findByChallengeIds.mockImplementation(async (ids) => clone(state.progress.filter((row) => ids.some((id) => same(id, row.chaId)))));
        progress.deleteByChallengeIds.mockImplementation(async (ids) => {
            state.progress = state.progress.filter((row) => !ids.some((id) => same(id, row.chaId)));
        });
        progress.insertRows.mockImplementation(async (rows) => {
            state.progress.push(...clone(rows));
        });
        user.findCardsByIds.mockImplementation(async (ids) => ids.map((id) => ({ _id: id, fullname: `Person ${String(id).slice(-1)}`, username: `u${String(id).slice(-1)}` })));

        disruption.create.mockImplementation(async (data) => {
            const doc = { status: "reported", source: "user_reported", analysis: null, createdAt: new Date(), ...data, _id: nextId() };
            state.disruptions.push(doc);
            return clone(doc);
        });
        const find = (id) => state.disruptions.find((d) => same(d._id, id));
        disruption.findById.mockImplementation(async (id) => clone(find(id) ?? null));
        disruption.listByTrip.mockImplementation(async (tripId) => clone(state.disruptions.filter((d) => same(d.tripPlanId, tripId)).reverse()));
        disruption.countByTrip.mockImplementation(async (tripId) => state.disruptions.filter((d) => same(d.tripPlanId, tripId)).length);
        disruption.update.mockImplementation(async (id, data) => clone(Object.assign(find(id), data)));
        disruption.claim.mockImplementation(async (id, from, to) => {
            const doc = find(id);
            if (!doc || !from.includes(doc.status)) return null;
            const before = clone(doc);
            doc.status = to;
            return before;
        });
        disruption.countByCategory.mockImplementation(async () => [{ _id: "flight", count: 3 }]);
        disruption.countByStatus.mockImplementation(async () => [{ _id: "applied", count: 1 }]);

        suggestion.createMany.mockImplementation(async (docs) => {
            const made = docs.map((doc) => ({ status: "proposed", createdAt: new Date(), ...doc, _id: nextId() }));
            state.suggestions.push(...made);
            return clone(made);
        });
        suggestion.listByDisruption.mockImplementation(async (id) => clone(state.suggestions.filter((s) => same(s.disruptionId, id))));
        suggestion.setStatus.mockImplementation(async (id, status) => {
            Object.assign(state.suggestions.find((s) => same(s._id, id)) ?? {}, { status });
        });
        suggestion.removeProposed.mockImplementation(async (id) => {
            state.suggestions = state.suggestions.filter((s) => !(same(s.disruptionId, id) && s.status === "proposed"));
        });

        history.create.mockImplementation(async (data) => {
            const doc = { appliedSnapshot: null, undoneAt: null, createdAt: new Date(), ...data, _id: nextId() };
            state.history.push(clone(doc));
            return clone(doc);
        });
        history.update.mockImplementation(async (id, data) => {
            Object.assign(state.history.find((h) => same(h._id, id)), clone(data));
        });
        history.remove.mockImplementation(async (id) => {
            state.history = state.history.filter((h) => !same(h._id, id));
        });
        history.listByDisruption.mockImplementation(async (id) => clone(state.history.filter((h) => same(h.disruptionId, id)).reverse()));

        assistant.getSettings.mockImplementation(async () => clone(state.settings));
        assistant.saveSettings.mockImplementation(async (update) => {
            state.settings = { ...(state.settings ?? {}), ...update, updatedAt: new Date() };
            return clone(state.settings);
        });
        assistant.recordUsage.mockImplementation(async (data) => {
            state.usage.push({ createdAt: new Date(), ...data });
        });
        assistant.latestOkSince.mockImplementation(async (userId, since, limit) =>
            state.usage.filter((u) => same(u.userId, userId) && u.status === "ok" && u.createdAt >= since).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map((u) => u.createdAt),
        );
        assistant.countUsage.mockImplementation(async () => [
            { _id: { kind: "analysis", status: "ok" }, count: 6, latency: 12000, timed: 6 },
            { _id: { kind: "options", status: "ok" }, count: 2, latency: 8000, timed: 2 },
            { _id: { kind: "options", status: "failed" }, count: 1, latency: 100, timed: 1 },
            { _id: { kind: "analysis", status: "blocked" }, count: 1, latency: 100, timed: 1 },
            { _id: { kind: "analysis", status: "rate_limited" }, count: 3, latency: 0, timed: 0 },
        ]);
        assistant.countByDay.mockImplementation(async () => [
            { _id: { day: new Date().toISOString().slice(0, 10), status: "ok" }, count: 8 },
            { _id: { day: new Date().toISOString().slice(0, 10), status: "failed" }, count: 1 },
            { _id: { day: new Date().toISOString().slice(0, 10), status: "rate_limited" }, count: 3 },
        ]);
        assistant.countFailures.mockImplementation(async () => [{ _id: "AI_TIMEOUT", count: 1 }]);
        assistant.distinctUsers.mockImplementation(async () => [OWNER, EDITOR]);

        tripChange.create.mockImplementation(async (data) => {
            state.changes.push(data);
        });
    };

    return { state, install, reset };
};
