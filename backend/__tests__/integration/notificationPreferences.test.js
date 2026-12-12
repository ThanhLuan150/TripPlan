// HTTP-level tests of notification preferences (UX-005): authorization, defaults, saving, validation,
// ownership, and their effect on the notifications (announcements) a user receives.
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
vi.mock("../../src/repositories/contentRepository.js", () => ({ default: { listVisibleAnnouncements: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: contentRepository } = await import("../../src/repositories/contentRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const ALL_ON = { updates: true, tips: true, promotions: true, likes: true, comments: true, replies: true, follows: true, mentions: true, interactions: true };

const USER = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const auth = `Bearer ${generateAccessToken({ _id: USER })}`;
const url = "/user/notification-preferences";
let account;

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    account = { _id: USER, username: "u", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: USER }) };
    userRepository.findById.mockImplementation(async () => account);
    userRepository.updateById.mockResolvedValue({});
    contentRepository.listVisibleAnnouncements.mockResolvedValue([]);
});

describe("/user/notification-preferences", () => {
    it("requires sign-in", async () => {
        for (const method of ["get", "put"]) {
            expect((await request(app)[method](url).send({ tips: false })).status).toBe(401);
        }
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("gives a new account the defaults (everything on) and lists the mandatory types", async () => {
        const res = await request(app).get(url).set("Authorization", auth);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ preferences: { ...ALL_ON }, mandatory: ["system"] });
    });

    it.each(["updates", "tips", "promotions"])("saves %s off, reads it back, then on again", async (type) => {
        const saved = await request(app).put(url).set("Authorization", auth).send({ [type]: false });
        expect(saved.status).toBe(200);
        expect(saved.body.preferences[type]).toBe(false);
        const stored = userRepository.updateById.mock.calls[0][1].notificationPreferences;
        expect(stored[type]).toBe(false);

        account.notificationPreferences = stored;
        const read = await request(app).get(url).set("Authorization", auth);
        expect(read.body.preferences[type]).toBe(false);
        for (const other of ["updates", "tips", "promotions"].filter((t) => t !== type)) {
            expect(read.body.preferences[other]).toBe(true);
        }

        const back = await request(app).put(url).set("Authorization", auth).send({ [type]: true });
        expect(back.body.preferences).toEqual({ ...ALL_ON });
    });

    it.each([
        [{}],
        [{ system: false }],
        [{ system: true }],
        [{ tips: "no" }],
        [{ tips: null }],
        [{ push: true }],
        [{ tips: false, system: false }],
    ])("answers 400 for %j and saves nothing", async (body) => {
        const res = await request(app).put(url).set("Authorization", auth).send(body);
        expect(res.status).toBe(400);
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("only ever changes the caller's own preferences, whatever the client sends", async () => {
        await request(app).put(url).set("Authorization", auth).send({ tips: false, userId: OTHER }).query({ userId: OTHER });
        await request(app).put(url).set("Authorization", auth).send({ tips: false });
        for (const call of userRepository.updateById.mock.calls) {
            expect(call[0]).toBe(USER);
        }
    });
});

describe("GET /announcements applies the preferences", () => {
    const list = () => request(app).get("/announcements").set("Authorization", auth);
    const excluded = () => contentRepository.listVisibleAnnouncements.mock.calls.at(-1)[1];

    it("excludes nothing for a new account", async () => {
        await list();
        expect(excluded()).toEqual([]);
    });

    it.each(["updates", "tips", "promotions"])("does not send the %s type once it is turned off", async (type) => {
        account.notificationPreferences = { ...ALL_ON, [type]: false };
        const res = await list();
        expect(res.status).toBe(200);
        expect(excluded()).toEqual([type]);
    });

    it("never excludes the mandatory system notifications, even with every optional type off", async () => {
        account.notificationPreferences = { updates: false, tips: false, promotions: false };
        contentRepository.listVisibleAnnouncements.mockResolvedValue([{ _id: "n1", title: "Bảo trì", message: "", category: "system", publishAt: new Date() }]);
        const res = await list();
        expect(excluded()).toEqual(["updates", "tips", "promotions"]);
        expect(excluded()).not.toContain("system");
        expect(res.body).toEqual([expect.objectContaining({ id: "n1", category: "system" })]);
    });
});
