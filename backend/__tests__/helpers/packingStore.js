import { vi } from "vitest";

// A small in-memory replacement for the two packing repositories (TRIP-004), so the service and the HTTP tests
// run the real code on realistic data. `state.lists` / `state.items` can be read and filled by the test.
// Ids are 24 hex characters (what mongoose.isValidObjectId accepts).
export const createPackingStore = ({ listRepo, itemRepo }) => {
    const state = { lists: [], items: [], seq: 0 };
    const nextId = () => `64c${String(++state.seq).padStart(21, "0")}`;
    const clone = (value) => (value ? structuredClone(value) : null);
    const same = (a, b) => String(a) === String(b);
    const listOf = (id) => state.lists.find((list) => same(list._id, id));
    const itemOf = (id) => state.items.find((item) => same(item._id, id));

    const install = () => {
        listRepo.findByTripUser.mockImplementation(async (tripId, userId) => clone(state.lists.find((l) => same(l.tripId, tripId) && same(l.userId, userId))));
        listRepo.ensure.mockImplementation(async (tripId, userId) => {
            const found = state.lists.find((l) => same(l.tripId, tripId) && same(l.userId, userId));
            if (found) {
                return { list: clone(found), created: false };
            }
            const list = { _id: nextId(), tripId, userId, customCategories: [], aiNotes: [], createdAt: new Date(), updatedAt: new Date() };
            state.lists.push(list);
            return { list: clone(list), created: true };
        });
        listRepo.addCategory.mockImplementation(async (id, name) => {
            listOf(id).customCategories.push({ _id: nextId(), name });
            return clone(listOf(id));
        });
        listRepo.renameCategory.mockImplementation(async (id, categoryId, name) => {
            const category = listOf(id)?.customCategories.find((c) => same(c._id, categoryId));
            if (category) category.name = name;
            return category ? clone(listOf(id)) : null;
        });
        listRepo.removeCategory.mockImplementation(async (id, categoryId) => {
            const list = listOf(id);
            list.customCategories = list.customCategories.filter((c) => !same(c._id, categoryId));
            return clone(list);
        });
        listRepo.setAi.mockImplementation(async (id, aiNotes) => {
            Object.assign(listOf(id), { aiNotes, aiGeneratedAt: new Date() });
            return clone(listOf(id));
        });
        listRepo.remove.mockImplementation(async (id) => {
            state.lists = state.lists.filter((l) => !same(l._id, id));
        });
        listRepo.statsAll.mockImplementation(async () => ({ lists: state.lists.length, withAi: state.lists.filter((l) => l.aiGeneratedAt).length }));

        itemRepo.findByList.mockImplementation(async (listId) => state.items.filter((i) => same(i.listId, listId)).map(clone));
        itemRepo.findOne.mockImplementation(async (id, listId) => clone(state.items.find((i) => same(i._id, id) && same(i.listId, listId))));
        const make = (data) => ({ packed: false, note: "", quantity: 1, source: "manual", ...data, _id: nextId(), createdAt: new Date(), updatedAt: new Date() });
        itemRepo.create.mockImplementation(async (data) => {
            const item = make(data);
            state.items.push(item);
            return clone(item);
        });
        itemRepo.createMany.mockImplementation(async (docs) => {
            const made = docs.map(make);
            state.items.push(...made);
            return made.map(clone);
        });
        itemRepo.update.mockImplementation(async (id, data) => Object.assign(itemOf(id), data) && clone(itemOf(id)));
        itemRepo.setPacked.mockImplementation(async (id, packed) => {
            const item = itemOf(id);
            item.packed = packed;
            item.packedAt = packed ? new Date() : undefined;
            return clone(item);
        });
        itemRepo.remove.mockImplementation(async (id) => {
            state.items = state.items.filter((i) => !same(i._id, id));
        });
        itemRepo.removeMany.mockImplementation(async (ids) => {
            state.items = state.items.filter((i) => !ids.some((id) => same(id, i._id)));
        });
        itemRepo.removeByList.mockImplementation(async (listId) => {
            state.items = state.items.filter((i) => !same(i.listId, listId));
        });
        itemRepo.moveCategory.mockImplementation(async (listId, from, to) => {
            state.items.filter((i) => same(i.listId, listId) && i.category === from).forEach((i) => (i.category = to));
        });
        itemRepo.statsAll.mockImplementation(async () => ({ items: state.items.length, packed: state.items.filter((i) => i.packed).length }));
    };

    return { state, install, reset: () => Object.assign(state, { lists: [], items: [], seq: 0 }) };
};

export const listRepoMock = () => ({
    findByTripUser: vi.fn(), ensure: vi.fn(), addCategory: vi.fn(), renameCategory: vi.fn(), removeCategory: vi.fn(), setAi: vi.fn(), remove: vi.fn(), statsAll: vi.fn(),
});
export const itemRepoMock = () => ({
    findByList: vi.fn(), findOne: vi.fn(), create: vi.fn(), createMany: vi.fn(), update: vi.fn(), setPacked: vi.fn(), remove: vi.fn(), removeMany: vi.fn(), removeByList: vi.fn(), moveCategory: vi.fn(), statsAll: vi.fn(),
});
