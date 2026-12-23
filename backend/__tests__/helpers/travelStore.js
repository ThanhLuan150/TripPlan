import { vi } from "vitest";

// A small in-memory replacement for the Travel Copilot repositories (AI-008), so the service and the HTTP tests run the
// real code on realistic data. `state.conversations` / `state.messages` / `state.usage` can be read and filled by the test.
// Ids are 24 hex characters (what mongoose.isValidObjectId accepts).
export const createTravelStore = ({ conversationRepo, messageRepo, usageRepo, settingsRepo }) => {
    const state = { conversations: [], messages: [], usage: [], settings: null, seq: 0 };
    const nextId = () => `64d${String(++state.seq).padStart(21, "0")}`;
    const clone = (value) => (value ? structuredClone(value) : null);
    const same = (a, b) => String(a) === String(b);
    const conversationOf = (id) => state.conversations.find((c) => same(c._id, id));

    const install = () => {
        conversationRepo.findOwned.mockImplementation(async (id, userId) => clone(state.conversations.find((c) => same(c._id, id) && same(c.userId, userId))));
        conversationRepo.create.mockImplementation(async (data) => {
            const conversation = { messageCount: 0, createdAt: new Date(), updatedAt: new Date(), ...data, _id: nextId() };
            state.conversations.push(conversation);
            return clone(conversation);
        });
        conversationRepo.listByUser.mockImplementation(async (userId, { tripPlanId = null } = {}) =>
            state.conversations
                .filter((c) => same(c.userId, userId) && (!tripPlanId || same(c.tripPlanId, tripPlanId)))
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .map(clone),
        );
        conversationRepo.countByUser.mockImplementation(async (userId) => state.conversations.filter((c) => same(c.userId, userId)).length);
        conversationRepo.rename.mockImplementation(async (id, title) => {
            Object.assign(conversationOf(id), { title, autoTitle: false, updatedAt: new Date() });
            return clone(conversationOf(id));
        });
        conversationRepo.recordExchange.mockImplementation(async (id, { title, selectedDate, messages = 2 }) => {
            const conversation = conversationOf(id);
            conversation.messageCount += messages;
            conversation.updatedAt = new Date();
            if (title !== undefined) conversation.title = title;
            if (selectedDate !== undefined) conversation.selectedDate = selectedDate;
            return clone(conversation);
        });
        conversationRepo.remove.mockImplementation(async (id) => {
            state.conversations = state.conversations.filter((c) => !same(c._id, id));
        });
        conversationRepo.countAll.mockImplementation(async () => state.conversations.length);
        conversationRepo.countBetween.mockImplementation(async () => state.conversations.length);

        messageRepo.findByConversation.mockImplementation(async (conversationId) =>
            state.messages.filter((m) => same(m.conversationId, conversationId)).sort((a, b) => a.createdAt - b.createdAt).map(clone),
        );
        messageRepo.findRecent.mockImplementation(async (conversationId, limit) =>
            state.messages.filter((m) => same(m.conversationId, conversationId)).sort((a, b) => a.createdAt - b.createdAt).slice(-limit).map(clone),
        );
        messageRepo.createMany.mockImplementation(async (docs) => {
            const made = docs.map((doc) => ({ ...doc, _id: nextId() }));
            state.messages.push(...made);
            return made.map(clone);
        });
        messageRepo.removeByConversation.mockImplementation(async (conversationId) => {
            state.messages = state.messages.filter((m) => !same(m.conversationId, conversationId));
        });
        messageRepo.countAll.mockImplementation(async () => state.messages.length);

        usageRepo.record.mockImplementation(async (data) => {
            state.usage.push({ createdAt: new Date(), ...data });
        });
        usageRepo.latestOkSince.mockImplementation(async (userId, since, limit) =>
            state.usage
                .filter((u) => same(u.userId, userId) && u.status === "ok" && u.createdAt >= since)
                .sort((a, b) => b.createdAt - a.createdAt)
                .slice(0, limit)
                .map((u) => u.createdAt),
        );

        settingsRepo.get.mockImplementation(async () => clone(state.settings));
        settingsRepo.save.mockImplementation(async (update) => {
            state.settings = { ...(state.settings ?? {}), ...update, updatedAt: new Date() };
            return clone(state.settings);
        });
    };

    return { state, install, reset: () => Object.assign(state, { conversations: [], messages: [], usage: [], settings: null, seq: 0 }) };
};

export const conversationRepoMock = () => ({
    findOwned: vi.fn(), create: vi.fn(), listByUser: vi.fn(), countByUser: vi.fn(), rename: vi.fn(), recordExchange: vi.fn(), remove: vi.fn(), countAll: vi.fn(), countBetween: vi.fn(),
});
export const messageRepoMock = () => ({
    findByConversation: vi.fn(), findRecent: vi.fn(), createMany: vi.fn(), removeByConversation: vi.fn(), countAll: vi.fn(),
});
export const usageRepoMock = () => ({
    record: vi.fn(), latestOkSince: vi.fn(), countByStatus: vi.fn(), countByDay: vi.fn(), countFailures: vi.fn(), topUsers: vi.fn(), distinctUsers: vi.fn(),
});
export const settingsRepoMock = () => ({ get: vi.fn(), save: vi.fn() });
