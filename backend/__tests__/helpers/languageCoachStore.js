// In-memory stand-in for everything AI-013 reads and writes, so the real routes and services run.
export const OWNER = "64b000000000000000000001";
export const OTHER = "64b000000000000000000002";
export const ADMIN = "64b000000000000000000009";

export const createLanguageCoachStore = () => {
    const state = {};
    const clone = (value) => (value === undefined || value === null ? value : structuredClone(value));
    const same = (a, b) => String(a) === String(b);
    let seq = 0;
    const nextId = () => `64f${String(++seq).padStart(21, "0")}`;
    const reset = () => {
        seq = 0;
        Object.assign(state, { scenarios: [], sessions: [], messages: [], usage: [], settings: null });
    };
    reset();

    const install = ({ data, admin }) => {
        const scenario = (id) => state.scenarios.find((s) => same(s._id, id));
        const own = (id, userId) => state.sessions.find((s) => same(s._id, id) && same(s.userId, userId));
        const mine = (userId, status) => state.sessions.filter((s) => same(s.userId, userId) && (!status || s.status === status));
        const addScenario = (value) => {
            const row = { _id: nextId(), isActive: true, supportedLanguages: [], createdAt: new Date(), updatedAt: new Date(), ...clone(value) };
            state.scenarios.push(row);
            return clone(row);
        };
        data.insertMissingScenarios.mockImplementation(async (rows) => {
            rows.filter((row) => !state.scenarios.some((s) => s.key === row.key)).forEach(addScenario);
        });
        data.listScenarios.mockImplementation(async ({ activeOnly } = {}) => clone(state.scenarios.filter((s) => !activeOnly || s.isActive)));
        data.findScenario.mockImplementation(async (id) => clone(scenario(id) ?? null));
        data.createScenario.mockImplementation(async (value) => addScenario(value));
        data.updateScenario.mockImplementation(async (id, value) => clone(Object.assign(scenario(id), value)));
        data.removeScenario.mockImplementation(async (id) => {
            state.scenarios = state.scenarios.filter((s) => !same(s._id, id));
        });

        data.createSession.mockImplementation(async (value) => {
            const row = { _id: nextId(), status: "active", turnCount: 0, vocabulary: [], lockedUntil: null, completedAt: null, ...clone(value) };
            row.userId = String(value.userId);
            state.sessions.push(row);
            return clone(row);
        });
        data.findSessionOwned.mockImplementation(async (id, userId) => clone(own(id, userId) ?? null));
        data.listSessions.mockImplementation(async (userId, { status, skip, limit }) => clone([...mine(userId, status)].reverse().slice(skip, skip + limit)));
        data.countSessions.mockImplementation(async (userId, status) => mine(userId, status).length);
        data.listCompleted.mockImplementation(async (userId) => clone(mine(userId, "completed")));
        data.listWithVocabulary.mockImplementation(async (userId) => clone(mine(userId).filter((s) => s.vocabulary.length).reverse()));
        data.lockSession.mockImplementation(async (id, userId, now, until) => {
            const row = own(id, userId);
            if (!row || row.status !== "active" || (row.lockedUntil && row.lockedUntil > now)) return null;
            row.lockedUntil = until;
            return clone(row);
        });
        data.unlockSession.mockImplementation(async (id) => {
            state.sessions.find((s) => same(s._id, id)).lockedUntil = null;
        });
        data.saveTurn.mockImplementation(async (id, userId, value) => clone(Object.assign(own(id, userId), value, { lockedUntil: null })));
        data.completeSession.mockImplementation(async (id, userId, completedAt) => clone(Object.assign(own(id, userId), { status: "completed", completedAt })));
        data.removeSessionOwned.mockImplementation(async (id) => {
            state.sessions = state.sessions.filter((s) => !same(s._id, id));
        });
        data.addMessages.mockImplementation(async (rows) => rows.map((value) => {
            const row = { _id: nextId(), ...clone(value), sessionId: String(value.sessionId), userId: String(value.userId) };
            state.messages.push(row);
            return clone(row);
        }));
        data.listMessages.mockImplementation(async (sessionId) => clone(state.messages.filter((m) => same(m.sessionId, sessionId))));
        data.removeMessages.mockImplementation(async (sessionId) => {
            state.messages = state.messages.filter((m) => !same(m.sessionId, sessionId));
        });
        data.listPracticeTimes.mockImplementation(async (userId, since) =>
            state.messages.filter((m) => same(m.userId, userId) && m.role === "user" && m.createdAt >= since).map((m) => m.createdAt));
        data.countContent.mockImplementation(async () => ({
            sessions: state.sessions.length,
            completedSessions: state.sessions.filter((s) => s.status === "completed").length,
            answers: state.messages.filter((m) => m.role === "user").length,
        }));
        data.countByScenario.mockImplementation(async () =>
            [...new Set(state.sessions.map((s) => String(s.scenarioId)))].map((id) => ({
                _id: id,
                sessions: state.sessions.filter((s) => same(s.scenarioId, id)).length,
                completed: state.sessions.filter((s) => same(s.scenarioId, id) && s.status === "completed").length,
            })));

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
    };

    return { state, reset, install };
};
