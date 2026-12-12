import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/Notification.js", () => ({
    default: {
        updateOne: vi.fn(),
        find: vi.fn(),
        countDocuments: vi.fn(),
        findOneAndUpdate: vi.fn(),
        updateMany: vi.fn(),
        deleteOne: vi.fn(),
        deleteMany: vi.fn(),
    },
}));

const { default: Notification } = await import("../../../src/models/Notification.js");
const { default: repo } = await import("../../../src/repositories/notificationRepository.js");

const chain = (rows) => {
    const q = { sort: vi.fn(() => q), skip: vi.fn(() => q), limit: vi.fn(() => q), lean: vi.fn(async () => rows) };
    return q;
};
const leanOf = (row) => ({ lean: vi.fn(async () => row) });

beforeEach(() => vi.resetAllMocks());

describe("createOnce", () => {
    it("upserts by (user, dedupeKey) and only sets the fields when inserting", async () => {
        Notification.updateOne.mockResolvedValue({ upsertedCount: 1 });
        const created = await repo.createOnce({ userId: "u", dedupeKey: "k", type: "trip_start", tripId: "t", data: { a: 1 } });

        expect(created).toBe(true);
        const [filter, update, options] = Notification.updateOne.mock.calls[0];
        expect(filter).toEqual({ userId: "u", dedupeKey: "k" });
        expect(Object.keys(update)).toEqual(["$setOnInsert"]);
        expect(update.$setOnInsert).toMatchObject({ userId: "u", dedupeKey: "k", type: "trip_start", tripId: "t", data: { a: 1 }, isRead: false });
        expect(update.$setOnInsert.createdAt).toBeInstanceOf(Date);
        expect(options).toEqual({ upsert: true });
    });

    it("answers false when the notification already exists", async () => {
        Notification.updateOne.mockResolvedValue({ upsertedCount: 0, matchedCount: 1 });
        await expect(repo.createOnce({ userId: "u", dedupeKey: "k" })).resolves.toBe(false);
    });
});

describe("reading", () => {
    it("lists only the user's rows, newest first, one page", async () => {
        const q = chain([{ _id: 1 }]);
        Notification.find.mockReturnValue(q);

        await expect(repo.listByUser("u", {}, 20, 10)).resolves.toEqual([{ _id: 1 }]);
        expect(Notification.find).toHaveBeenCalledWith({ userId: "u", deleted: { $ne: true } });
        expect(q.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
        expect(q.skip).toHaveBeenCalledWith(20);
        expect(q.limit).toHaveBeenCalledWith(10);
    });

    it("filters by unread and type, for the list and the count", async () => {
        Notification.find.mockReturnValue(chain([]));
        Notification.countDocuments.mockResolvedValue(3);

        await repo.listByUser("u", { unreadOnly: true, type: "trip_end" }, 0, 5);
        expect(Notification.find).toHaveBeenCalledWith({ userId: "u", deleted: { $ne: true }, isRead: false, type: "trip_end" });
        await expect(repo.countByUser("u", { unreadOnly: true })).resolves.toBe(3);
        expect(Notification.countDocuments).toHaveBeenCalledWith({ userId: "u", deleted: { $ne: true }, isRead: false });
    });

    it("counts the unread ones of the user", async () => {
        Notification.countDocuments.mockResolvedValue(4);
        await expect(repo.countUnread("u")).resolves.toBe(4);
        expect(Notification.countDocuments).toHaveBeenCalledWith({ userId: "u", isRead: false, deleted: { $ne: true } });
    });
});

describe("changing - always scoped to the owner", () => {
    it("marks one as read / unread only when it is the user's", async () => {
        Notification.findOneAndUpdate.mockReturnValue(leanOf({ isRead: true }));
        await expect(repo.markRead("u", "n")).resolves.toEqual({ isRead: true });
        const [filter, update, options] = Notification.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ _id: "n", userId: "u", deleted: { $ne: true } });
        expect(update.$set.isRead).toBe(true);
        expect(update.$set.readAt).toBeInstanceOf(Date);
        expect(options).toEqual({ new: true });

        await repo.markUnread("u", "n");
        const [unreadFilter, unreadUpdate] = Notification.findOneAndUpdate.mock.calls[1];
        expect(unreadFilter).toEqual({ _id: "n", userId: "u", deleted: { $ne: true } });
        expect(unreadUpdate).toEqual({ $set: { isRead: false }, $unset: { readAt: "" } });
    });

    it("marks all of the user's unread ones as read", async () => {
        await repo.markAllRead("u");
        const [filter, update] = Notification.updateMany.mock.calls[0];
        expect(filter).toEqual({ userId: "u", isRead: false, deleted: { $ne: true } });
        expect(update.$set.isRead).toBe(true);
    });

    it("hides one (keeping its dedupeKey, so the reminder is never created again), or all of the user's", async () => {
        Notification.updateOne.mockResolvedValueOnce({ modifiedCount: 1 }).mockResolvedValueOnce({ modifiedCount: 0 });
        await expect(repo.removeOne("u", "n")).resolves.toBe(true);
        const [filter, update] = Notification.updateOne.mock.calls[0];
        expect(filter).toEqual({ _id: "n", userId: "u", deleted: { $ne: true } });
        expect(update.$set.deleted).toBe(true);
        expect(update.$set.deletedAt).toBeInstanceOf(Date);
        expect(Object.keys(update)).toEqual(["$set"]);
        await expect(repo.removeOne("u", "n")).resolves.toBe(false);

        await repo.removeAll("u");
        const [allFilter, allUpdate] = Notification.updateMany.mock.calls[0];
        expect(allFilter).toEqual({ userId: "u", deleted: { $ne: true } });
        expect(allUpdate.$set.deleted).toBe(true);
        expect(Notification.deleteOne).not.toHaveBeenCalled();
    });

    it("really deletes the notifications of a deleted trip", async () => {
        await repo.removeByTrip("t");
        expect(Notification.deleteMany).toHaveBeenCalledWith({ tripId: "t" });
    });
});

describe("removeByComments", () => {
    it("really deletes the notifications about these comments", async () => {
        await repo.removeByComments(["c1", "c2"]);
        expect(Notification.deleteMany).toHaveBeenCalledWith({ commentId: { $in: ["c1", "c2"] } });
    });
});
