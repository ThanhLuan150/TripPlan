// ADMIN-006: HTTP-level tests of the suspension routes: authorization, the 403 a suspended user gets on every
// request (role / permission checks come after it), expiry on the first request, history.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn(), findByEmail: vi.fn() } }));
vi.mock("../../src/repositories/adminRepository.js", () => ({
    default: Object.fromEntries(["findUserById", "listUsers", "tripStatsByUser", "challengeStatsByUser"].map((name) => [name, vi.fn()])),
}));
vi.mock("../../src/repositories/suspensionRepository.js", () => ({ default: { create: vi.fn(), listByUser: vi.fn(), findDue: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: adminRepository } = await import("../../src/repositories/adminRepository.js");
const { default: suspensionRepository } = await import("../../src/repositories/suspensionRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const ADMIN_ID = "64b0000000000000000000a1";
const USER_ID = "64b000000000000000000001";
const TARGET_ID = "64b000000000000000000002";
let accounts;
const make = (id, extra = {}) => ({ _id: id, username: `u${id.slice(-2)}`, fullname: `Name ${id.slice(-2)}`, email: `${id.slice(-2)}@x.com`, role: "user", isActive: "active", refreshToken: generateRefreshToken({ _id: id }), ...extra });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
// changes of an account (the "last active" stamp of every request is not one)
const writes = () => userRepository.updateById.mock.calls.filter(([, update]) => !Object.keys(update).every((key) => key === "lastActiveAt"));

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    accounts = { [ADMIN_ID]: make(ADMIN_ID, { role: "admin", username: "boss" }), [USER_ID]: make(USER_ID), [TARGET_ID]: make(TARGET_ID) };
    userRepository.findById.mockImplementation(async (id) => accounts[String(id)] ?? null);
    userRepository.updateById.mockImplementation(async (id, update) => {
        accounts[String(id)] = { ...accounts[String(id)], ...update };
        return { ...accounts[String(id)], toObject: () => ({ ...accounts[String(id)] }) };
    });
    adminRepository.findUserById.mockImplementation(async (id) => accounts[String(id)] ?? null);
    adminRepository.tripStatsByUser.mockResolvedValue([]);
    adminRepository.challengeStatsByUser.mockResolvedValue([]);
    suspensionRepository.create.mockResolvedValue({});
    suspensionRepository.listByUser.mockResolvedValue([]);
    suspensionRepository.findDue.mockResolvedValue([]);
});

describe("authorization of the suspension routes", () => {
    it.each([
        ["post", `/admin/users/${TARGET_ID}/suspend`],
        ["post", `/admin/users/${TARGET_ID}/restore`],
        ["get", `/admin/users/${TARGET_ID}/suspensions`],
    ])("%s %s: 401 without a token, 403 for a normal user (nothing changes)", async (method, url) => {
        await request(app)[method](url).expect(401);
        await request(app)[method](url).set("Authorization", auth(USER_ID)).expect(403, { message: "Permission denied" });
        expect(writes()).toEqual([]);
        expect(suspensionRepository.create).not.toHaveBeenCalled();
    });
});

describe("POST /admin/users/:id/suspend and /restore", () => {
    it("suspends for some days, then the user is blocked with the reason and the end date", async () => {
        const res = await request(app).post(`/admin/users/${TARGET_ID}/suspend`).set("Authorization", auth(ADMIN_ID)).send({ reason: "Spam", days: 7 }).expect(200);

        expect(res.body).toMatchObject({ status: "suspended", suspendReason: "Spam", suspendedBy: "Name a1" });
        expect(new Date(res.body.suspendedUntil).getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);

        const blocked = await request(app).get("/user/preferences").set("Authorization", auth(TARGET_ID)).expect(403);
        expect(blocked.body).toMatchObject({ code: "ACCOUNT_SUSPENDED", reason: "Spam", until: res.body.suspendedUntil });
    });

    it("an indefinite suspension blocks every authenticated route", async () => {
        await request(app).post(`/admin/users/${TARGET_ID}/suspend`).set("Authorization", auth(ADMIN_ID)).send({ reason: "Harassment" }).expect(200);

        for (const [method, url] of [["get", "/user/preferences"], ["get", "/user/saved-posts"], ["post", "/user/profile"], ["get", "/user/me/following"]]) {
            const res = await request(app)[method](url).set("Authorization", auth(TARGET_ID));
            expect(res.status, `${method} ${url}`).toBe(403);
            expect(res.body).toMatchObject({ code: "ACCOUNT_SUSPENDED", until: null });
        }
    });

    it("validates the request: reason, length", async () => {
        const post = (body) => request(app).post(`/admin/users/${TARGET_ID}/suspend`).set("Authorization", auth(ADMIN_ID)).send(body);
        await post({ days: 3 }).expect(400);
        await post({ reason: "Spam", days: 0 }).expect(400);
        await post({ reason: "Spam", days: 99999 }).expect(400);
        expect(writes()).toEqual([]);
    });

    it("an admin cannot suspend themselves (403) nor another admin (409)", async () => {
        await request(app).post(`/admin/users/${ADMIN_ID}/suspend`).set("Authorization", auth(ADMIN_ID)).send({ reason: "Spam" }).expect(403);
        accounts[TARGET_ID].role = "admin";
        await request(app).post(`/admin/users/${TARGET_ID}/suspend`).set("Authorization", auth(ADMIN_ID)).send({ reason: "Spam" }).expect(409);
        expect(writes()).toEqual([]);
    });

    it("restores the account: the user can use the API again", async () => {
        await request(app).post(`/admin/users/${TARGET_ID}/suspend`).set("Authorization", auth(ADMIN_ID)).send({ reason: "Spam", days: 2 }).expect(200);
        const res = await request(app).post(`/admin/users/${TARGET_ID}/restore`).set("Authorization", auth(ADMIN_ID)).send({ note: "Appeal" }).expect(200);

        expect(res.body).toMatchObject({ status: "active", suspendReason: "", suspendedUntil: null });
        expect(suspensionRepository.create).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "restore", reason: "Appeal" }));
        const after = await request(app).get("/user/preferences").set("Authorization", auth(TARGET_ID));
        expect(after.status).not.toBe(403);
    });

    it("a suspended admin-demoted flow: a suspended admin cannot reach admin routes", async () => {
        accounts[ADMIN_ID].isActive = "suspended";
        accounts[ADMIN_ID].suspendReason = "Policy";
        await request(app).get("/admin/users").set("Authorization", auth(ADMIN_ID)).expect(403);
    });
});

describe("automatic end of a suspension", () => {
    it("the first request after the end date restores the account and keeps the history", async () => {
        accounts[TARGET_ID] = make(TARGET_ID, { isActive: "suspended", suspendReason: "Spam", suspendedUntil: new Date(Date.now() - 60_000) });

        const res = await request(app).get("/user/preferences").set("Authorization", auth(TARGET_ID));

        expect(res.status).not.toBe(403);
        expect(accounts[TARGET_ID]).toMatchObject({ isActive: "active", suspendedUntil: null, suspendReason: "" });
        expect(suspensionRepository.create).toHaveBeenCalledWith(expect.objectContaining({ kind: "expire", actorName: "system" }));
    });

    it("a suspension that has not ended yet still blocks", async () => {
        accounts[TARGET_ID] = make(TARGET_ID, { isActive: "suspended", suspendReason: "Spam", suspendedUntil: new Date(Date.now() + 3_600_000) });

        await request(app).get("/user/preferences").set("Authorization", auth(TARGET_ID)).expect(403);
        expect(accounts[TARGET_ID].isActive).toBe("suspended");
    });
});

describe("GET /admin/users/:id/suspensions", () => {
    it("answers the moderation history, newest first", async () => {
        suspensionRepository.listByUser.mockResolvedValue([
            { _id: "b", kind: "expire", reason: "Spam", actorName: "system", createdAt: new Date("2026-12-10") },
            { _id: "a", kind: "suspend", reason: "Spam", days: 3, until: new Date("2026-12-10"), actorName: "Name a1", createdAt: new Date("2026-12-07") },
        ]);

        const res = await request(app).get(`/admin/users/${TARGET_ID}/suspensions`).set("Authorization", auth(ADMIN_ID)).expect(200);

        expect(res.body.map((row) => row.kind)).toEqual(["expire", "suspend"]);
        expect(res.body[1]).toMatchObject({ days: 3, actor: "Name a1" });
    });

    it("404 for an unknown account", async () => {
        await request(app).get("/admin/users/64b0000000000000000000ff/suspensions").set("Authorization", auth(ADMIN_ID)).expect(404);
    });
});
