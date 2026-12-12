import { beforeEach, describe, expect, it, vi } from "vitest";
import notificationService from "../../../src/services/notificationService.js";
import notificationRepository from "../../../src/repositories/notificationRepository.js";

vi.mock("../../../src/repositories/notificationRepository.js", () => ({
    default: { listByUser: vi.fn(), countByUser: vi.fn(), countUnread: vi.fn(), markRead: vi.fn(), markUnread: vi.fn(), markAllRead: vi.fn(), removeOne: vi.fn(), removeAll: vi.fn() },
}));

const USER = "64b000000000000000000001";
const ID = "64b0000000000000000000f1";
const row = (extra = {}) => ({ _id: ID, type: "trip_start", tripId: "64b0000000000000000000a1", data: { tripName: "Đà Lạt" }, isRead: false, createdAt: new Date("2026-12-17T01:00:00Z"), ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    notificationRepository.countUnread.mockResolvedValue(2);
});

describe("list", () => {
    it("returns one page of cards with the total and the unread count", async () => {
        notificationRepository.listByUser.mockResolvedValue([row(), row({ _id: "x", type: undefined, tripId: undefined, tripDayId: "d", data: undefined, isRead: undefined, createdAt: undefined })]);
        notificationRepository.countByUser.mockResolvedValue(7);

        const res = await notificationService.list(USER, {});
        expect(res).toMatchObject({ page: 1, limit: 20, total: 7, unreadCount: 2 });
        expect(res.items[0]).toEqual({
            id: ID,
            type: "trip_start",
            tripId: "64b0000000000000000000a1",
            tripDayId: null,
            data: { tripName: "Đà Lạt" },
            isRead: false,
            createdAt: new Date("2026-12-17T01:00:00Z"),
            readAt: null,
        });
        expect(res.items[1]).toMatchObject({ type: null, tripId: null, tripDayId: "d", data: {}, isRead: false, createdAt: null });
        expect(notificationRepository.listByUser).toHaveBeenCalledWith(USER, { unreadOnly: false, type: undefined }, 0, 20);
    });

    it("pages, caps the page size at 50 and falls back on bad numbers", async () => {
        notificationRepository.listByUser.mockResolvedValue([]);
        notificationRepository.countByUser.mockResolvedValue(0);

        await notificationService.list(USER, { page: "3", limit: "500" });
        expect(notificationRepository.listByUser).toHaveBeenLastCalledWith(USER, expect.anything(), 100, 50);
        await notificationService.list(USER, { page: "0", limit: "0" });
        expect(notificationRepository.listByUser).toHaveBeenLastCalledWith(USER, expect.anything(), 0, 1);
        await notificationService.list(USER, { page: "abc", limit: "x" });
        expect(notificationRepository.listByUser).toHaveBeenLastCalledWith(USER, expect.anything(), 0, 20);
        await notificationService.list(USER);
        expect(notificationRepository.listByUser).toHaveBeenLastCalledWith(USER, expect.anything(), 0, 20);
    });

    it("filters unread and by type, and refuses an unknown type", async () => {
        notificationRepository.listByUser.mockResolvedValue([]);
        notificationRepository.countByUser.mockResolvedValue(0);

        await notificationService.list(USER, { unread: "true", type: "daily_itinerary" });
        expect(notificationRepository.listByUser).toHaveBeenLastCalledWith(USER, { unreadOnly: true, type: "daily_itinerary" }, 0, 20);
        await notificationService.list(USER, { unread: "false" });
        expect(notificationRepository.listByUser).toHaveBeenLastCalledWith(USER, { unreadOnly: false, type: undefined }, 0, 20);
        await expect(notificationService.list(USER, { type: "spam" })).rejects.toMatchObject({ status: 400 });
        await expect(notificationService.list(USER, { type: { $ne: "x" } })).rejects.toMatchObject({ status: 400 });
    });
});

describe("read state", () => {
    it("marks one read / unread and returns it with the new badge number", async () => {
        notificationRepository.markRead.mockResolvedValue(row({ isRead: true, readAt: new Date("2026-12-18") }));
        const read = await notificationService.markRead(USER, ID);
        expect(read.notification).toMatchObject({ id: ID, isRead: true });
        expect(read.unreadCount).toBe(2);
        expect(notificationRepository.markRead).toHaveBeenCalledWith(USER, ID);

        notificationRepository.markUnread.mockResolvedValue(row());
        expect((await notificationService.markUnread(USER, ID)).notification.isRead).toBe(false);
    });

    it("answers 404 for a missing / foreign notification or a bad id", async () => {
        notificationRepository.markRead.mockResolvedValue(null);
        notificationRepository.markUnread.mockResolvedValue(null);
        await expect(notificationService.markRead(USER, ID)).rejects.toMatchObject({ status: 404 });
        await expect(notificationService.markUnread(USER, ID)).rejects.toMatchObject({ status: 404 });
        await expect(notificationService.markRead(USER, "nope")).rejects.toMatchObject({ status: 404 });
        await expect(notificationService.markUnread(USER, "nope")).rejects.toMatchObject({ status: 404 });
    });

    it("marks all as read", async () => {
        await expect(notificationService.markAllRead(USER)).resolves.toEqual({ message: "All notifications marked as read", unreadCount: 0 });
        expect(notificationRepository.markAllRead).toHaveBeenCalledWith(USER);
    });

    it("gives the badge number", async () => {
        await expect(notificationService.unreadCount(USER)).resolves.toEqual({ unreadCount: 2 });
    });
});

describe("delete", () => {
    it("deletes one of the user's notifications", async () => {
        notificationRepository.removeOne.mockResolvedValue(true);
        await expect(notificationService.remove(USER, ID)).resolves.toEqual({ message: "Notification deleted", unreadCount: 2 });
        expect(notificationRepository.removeOne).toHaveBeenCalledWith(USER, ID);
    });

    it("answers 404 when nothing was deleted (not found or not theirs), or the id is bad", async () => {
        notificationRepository.removeOne.mockResolvedValue(false);
        await expect(notificationService.remove(USER, ID)).rejects.toMatchObject({ status: 404 });
        await expect(notificationService.remove(USER, "nope")).rejects.toMatchObject({ status: 404 });
    });

    it("clears the whole history", async () => {
        await expect(notificationService.clear(USER)).resolves.toEqual({ message: "All notifications deleted", unreadCount: 0 });
        expect(notificationRepository.removeAll).toHaveBeenCalledWith(USER);
    });
});
