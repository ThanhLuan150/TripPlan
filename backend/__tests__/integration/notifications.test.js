// HTTP-level tests of the notification center and the reminder settings (NOTIFICATION-001):
// authorization, ownership, listing, read / unread, delete, settings validation.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/notificationRepository.js", () => ({
    default: { listByUser: vi.fn(), countByUser: vi.fn(), countUnread: vi.fn(), markRead: vi.fn(), markUnread: vi.fn(), markAllRead: vi.fn(), removeOne: vi.fn(), removeAll: vi.fn() },
}));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: notificationRepository } = await import("../../src/repositories/notificationRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER = "64b000000000000000000001";
const NOTE = "64b0000000000000000000f1";
const auth = `Bearer ${generateAccessToken({ _id: USER })}`;
let account;

const row = (extra = {}) => ({ _id: NOTE, type: "trip_start", tripId: "64b0000000000000000000a1", data: { tripName: "Đà Lạt", daysBefore: 3 }, isRead: false, createdAt: new Date("2026-12-17T01:00:00Z"), ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    account = { _id: USER, username: "u", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: USER }) };
    userRepository.findById.mockImplementation(async () => account);
    userRepository.updateById.mockResolvedValue({});
    notificationRepository.countUnread.mockResolvedValue(1);
});

describe("authorization", () => {
    it("every route needs a sign-in", async () => {
        const calls = [
            ["get", "/notifications"],
            ["get", "/notifications/unread-count"],
            ["get", "/notifications/reminder-settings"],
            ["put", "/notifications/reminder-settings"],
            ["post", "/notifications/read-all"],
            ["delete", "/notifications"],
            ["patch", `/notifications/${NOTE}/read`],
            ["patch", `/notifications/${NOTE}/unread`],
            ["delete", `/notifications/${NOTE}`],
        ];
        for (const [method, url] of calls) {
            expect((await request(app)[method](url).send({})).status, `${method} ${url}`).toBe(401);
        }
        expect(notificationRepository.listByUser).not.toHaveBeenCalled();
        expect(notificationRepository.removeAll).not.toHaveBeenCalled();
    });
});

describe("GET /notifications", () => {
    it("lists the caller's own notifications with the badge number, never cached", async () => {
        notificationRepository.listByUser.mockResolvedValue([row()]);
        notificationRepository.countByUser.mockResolvedValue(1);

        const res = await request(app).get("/notifications?limit=5").set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body).toMatchObject({ page: 1, limit: 5, total: 1, unreadCount: 1 });
        expect(res.body.items[0]).toMatchObject({ id: NOTE, type: "trip_start", isRead: false, data: { tripName: "Đà Lạt", daysBefore: 3 } });
        // the user id always comes from the token, never from the request
        expect(notificationRepository.listByUser).toHaveBeenCalledWith(USER, expect.anything(), 0, 5);
    });

    it("filters unread ones", async () => {
        notificationRepository.listByUser.mockResolvedValue([]);
        notificationRepository.countByUser.mockResolvedValue(0);
        await request(app).get("/notifications?unread=true&type=trip_end").set("Authorization", auth);
        expect(notificationRepository.listByUser).toHaveBeenCalledWith(USER, { unreadOnly: true, type: "trip_end" }, 0, 20);
    });

    it("refuses an unknown type", async () => {
        const res = await request(app).get("/notifications?type=spam").set("Authorization", auth);
        expect(res.status).toBe(400);
    });

    it("answers the badge number", async () => {
        notificationRepository.countUnread.mockResolvedValue(6);
        const res = await request(app).get("/notifications/unread-count").set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ unreadCount: 6 });
    });
});

describe("read / unread / delete", () => {
    it("marks one read, scoped to the caller", async () => {
        notificationRepository.markRead.mockResolvedValue(row({ isRead: true }));
        const res = await request(app).patch(`/notifications/${NOTE}/read`).set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.body.notification.isRead).toBe(true);
        expect(notificationRepository.markRead).toHaveBeenCalledWith(USER, NOTE);
    });

    it("marks one unread", async () => {
        notificationRepository.markUnread.mockResolvedValue(row());
        const res = await request(app).patch(`/notifications/${NOTE}/unread`).set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.body.notification.isRead).toBe(false);
    });

    it("answers 404 for somebody else's / unknown / malformed notification id", async () => {
        notificationRepository.markRead.mockResolvedValue(null);
        notificationRepository.removeOne.mockResolvedValue(false);
        expect((await request(app).patch(`/notifications/${NOTE}/read`).set("Authorization", auth)).status).toBe(404);
        expect((await request(app).delete(`/notifications/${NOTE}`).set("Authorization", auth)).status).toBe(404);
        expect((await request(app).patch("/notifications/not-an-id/read").set("Authorization", auth)).status).toBe(404);
        expect((await request(app).delete("/notifications/not-an-id").set("Authorization", auth)).status).toBe(404);
    });

    it("marks everything read", async () => {
        const res = await request(app).post("/notifications/read-all").set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.body.unreadCount).toBe(0);
        expect(notificationRepository.markAllRead).toHaveBeenCalledWith(USER);
    });

    it("deletes one, and the whole history", async () => {
        notificationRepository.removeOne.mockResolvedValue(true);
        const one = await request(app).delete(`/notifications/${NOTE}`).set("Authorization", auth);
        expect(one.status).toBe(200);
        expect(notificationRepository.removeOne).toHaveBeenCalledWith(USER, NOTE);

        const all = await request(app).delete("/notifications").set("Authorization", auth);
        expect(all.status).toBe(200);
        expect(notificationRepository.removeAll).toHaveBeenCalledWith(USER);
    });
});

describe("/notifications/reminder-settings", () => {
    const url = "/notifications/reminder-settings";

    it("gives a new account the defaults (everything on)", async () => {
        const res = await request(app).get(url).set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body.configured).toBe(false);
        expect(res.body.settings).toMatchObject({
            tripTime: "08:00",
            tripStart: { enabled: true, daysBefore: 3 },
            tripEnd: { enabled: true, daysBefore: 1 },
            daily: { enabled: true, time: "20:00" },
        });
    });

    it("saves each switch, the days before, the times and the time zone, then reads them back", async () => {
        const body = { timezone: "Asia/Tokyo", tripTime: "07:30", tripStart: { enabled: false, daysBefore: 5 }, tripEnd: { daysBefore: 2 }, daily: { enabled: false, time: "21:00" } };
        const saved = await request(app).put(url).set("Authorization", auth).send(body);
        expect(saved.status).toBe(200);
        expect(saved.body.settings).toEqual({
            timezone: "Asia/Tokyo",
            tripTime: "07:30",
            tripStart: { enabled: false, daysBefore: 5 },
            tripEnd: { enabled: true, daysBefore: 2 },
            daily: { enabled: false, time: "21:00" },
        });
        const stored = userRepository.updateById.mock.calls[0][1].reminderSettings;
        expect(userRepository.updateById).toHaveBeenCalledWith(USER, { reminderSettings: stored });

        account.reminderSettings = stored;
        const read = await request(app).get(url).set("Authorization", auth);
        expect(read.body.settings).toEqual(saved.body.settings);
        expect(read.body.configured).toBe(true);
    });

    it.each([
        { daily: { time: "25:00" } },
        { tripStart: { daysBefore: 30 } },
        { timezone: "Nowhere/Land" },
        { push: true },
        {},
    ])("refuses an invalid change %j", async (body) => {
        const res = await request(app).put(url).set("Authorization", auth).send(body);
        expect(res.status).toBe(400);
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("changes only the caller's own account", async () => {
        await request(app).put(url).set("Authorization", auth).send({ tripTime: "09:00", userId: "64b000000000000000000002" });
        expect(userRepository.updateById).not.toHaveBeenCalled(); // userId is not a setting: refused
        await request(app).put(url).set("Authorization", auth).send({ tripTime: "09:00" });
        expect(userRepository.updateById.mock.calls[0][0]).toBe(USER);
    });
});
