// TRIP-002: HTTP-level tests of the invitation lifecycle: who may send / revoke / answer, and the admin side.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({
    default: { findById: vi.fn(), updateById: vi.fn(), findByUsernameOrEmail: vi.fn(), findCardsByIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({
    default: { findOwnedById: vi.fn(), findById: vi.fn(), findActiveByIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({
    default: { findOne: vi.fn(), findByTrip: vi.fn(), countByTrip: vi.fn(), create: vi.fn() },
}));
vi.mock("../../src/repositories/tripInvitationRepository.js", () => ({
    default: {
        create: vi.fn(), findById: vi.fn(), findPending: vi.fn(), listByTrip: vi.fn(), listPendingByInvitee: vi.fn(),
        countPendingByInvitee: vi.fn(), countByStatus: vi.fn(), countOpenByTrip: vi.fn(), transition: vi.fn(),
    },
}));
vi.mock("../../src/repositories/tripChangeRepository.js", () => ({ default: { create: vi.fn() } }));
vi.mock("../../src/repositories/notificationRepository.js", () => ({ default: { createOnce: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripInvitationRepository } = await import("../../src/repositories/tripInvitationRepository.js");
const { default: tripChangeRepository } = await import("../../src/repositories/tripChangeRepository.js");
const { default: notificationRepository } = await import("../../src/repositories/notificationRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const OWNER = "64b000000000000000000001";
const INVITEE = "64b000000000000000000002";
const MEMBER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const ADMIN = "64b000000000000000000009";
const TRIP_ID = "64b0000000000000000000a1";
const INV = "64b0000000000000000000e1";
const roleOf = { [ADMIN]: "admin" };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const base = `/trip-plan/${TRIP_ID}`;
const trip = { _id: TRIP_ID, userId: OWNER, nameTrip: "Đà Lạt", status: "active" };
const open = (extra = {}) => ({ _id: INV, tripId: TRIP_ID, inviteeId: INVITEE, inviterId: OWNER, role: "edit", status: "pending", expiresAt: new Date(Date.now() + 86400000), createdAt: new Date("2026-12-05"), ...extra });
const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", auth(who));
    return body ? r.send(body) : r;
};

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    userRepository.findById.mockImplementation(async (id) => account(id));
    userRepository.findByUsernameOrEmail.mockResolvedValue({ _id: INVITEE, username: "u2", fullname: "User 2", isActive: "active" });
    userRepository.findCardsByIds.mockImplementation(async (ids) => ids.map((id) => ({ _id: id, username: `u${String(id).slice(-1)}`, fullname: `User ${String(id).slice(-1)}`, image: "" })));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP_ID && userId === OWNER ? trip : null));
    tripPlanRepository.findById.mockImplementation(async (id) => (id === TRIP_ID ? trip : null));
    tripPlanRepository.findActiveByIds.mockResolvedValue([{ ...trip, location: "Lâm Đồng" }]);
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => (tripId === TRIP_ID && userId === MEMBER ? { role: "edit" } : null));
    tripMemberRepository.countByTrip.mockResolvedValue(1);
    tripMemberRepository.create.mockResolvedValue({});
    tripInvitationRepository.findPending.mockResolvedValue(null);
    tripInvitationRepository.countOpenByTrip.mockResolvedValue(0);
    tripInvitationRepository.create.mockImplementation(async (data) => ({ _id: INV, createdAt: new Date("2026-12-05"), status: "pending", ...data }));
    tripInvitationRepository.transition.mockImplementation(async (id, status) => ({ _id: id, status }));
    tripInvitationRepository.findById.mockImplementation(async (id) => (id === INV ? open() : null));
    tripInvitationRepository.listByTrip.mockResolvedValue([open()]);
    tripInvitationRepository.listPendingByInvitee.mockResolvedValue([open()]);
    tripInvitationRepository.countPendingByInvitee.mockResolvedValue(1);
    tripChangeRepository.create.mockResolvedValue({});
});

describe("full lifecycle over HTTP", () => {
    it("owner invites -> invitee sees it -> accepts -> is a member; owner is told", async () => {
        const sent = await send("post", `${base}/invitations`, OWNER, { identifier: "u2", role: "edit" });
        expect(sent.status).toBe(201);
        expect(sent.body.invitation).toMatchObject({ status: "pending", role: "edit", invitee: { id: INVITEE } });
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: INVITEE, type: "trip_invite" }));

        const mine = await send("get", "/trip-plan/invitations", INVITEE);
        expect(mine.status).toBe(200);
        expect(mine.headers["cache-control"]).toBe("no-store");
        expect(mine.body.items[0]).toMatchObject({ id: INV, role: "edit", trip: { id: TRIP_ID, nameTrip: "Đà Lạt" }, inviter: { id: OWNER } });
        expect((await send("get", "/trip-plan/invitations/count", INVITEE)).body).toEqual({ count: 1 });

        const accepted = await send("post", `/trip-plan/invitations/${INV}/accept`, INVITEE);
        expect(accepted.status).toBe(200);
        expect(accepted.body).toMatchObject({ status: "accepted", tripId: TRIP_ID, role: "edit" });
        expect(tripMemberRepository.create).toHaveBeenCalledWith({ tripId: TRIP_ID, userId: INVITEE, role: "edit", invitedBy: OWNER });
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: OWNER, type: "trip_invite_accepted" }));
    });

    it("the invitee declines: no member, the owner is told", async () => {
        const res = await send("post", `/trip-plan/invitations/${INV}/decline`, INVITEE);
        expect(res.status).toBe(200);
        expect(res.body.status).toBe("declined");
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: OWNER, type: "trip_invite_declined" }));
    });

    it("the owner revokes: it can no longer be accepted", async () => {
        const revoked = await send("delete", `${base}/invitations/${INV}`, OWNER);
        expect(revoked.status).toBe(200);
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "revoked");

        tripInvitationRepository.findById.mockResolvedValue(open({ status: "revoked" }));
        const accept = await send("post", `/trip-plan/invitations/${INV}/accept`, INVITEE);
        expect(accept.status).toBe(409);
        expect(accept.body).toMatchObject({ code: "INVITATION_NOT_PENDING", invitationStatus: "revoked" });
    });
});

describe("authorization", () => {
    it("requires a signed in user everywhere", async () => {
        for (const [method, path] of [
            ["get", "/trip-plan/invitations"], ["get", "/trip-plan/invitations/count"],
            ["post", `/trip-plan/invitations/${INV}/accept`], ["post", `/trip-plan/invitations/${INV}/decline`],
            ["get", `${base}/invitations`], ["post", `${base}/invitations`], ["delete", `${base}/invitations/${INV}`],
        ]) {
            expect((await send(method, path, null)).status, `${method} ${path}`).toBe(401);
        }
    });

    it.each([MEMBER, STRANGER, INVITEE])("%s (not the owner) can neither list, send nor revoke invitations of the trip", async (who) => {
        expect((await send("get", `${base}/invitations`, who)).status).toBe(404);
        expect((await send("post", `${base}/invitations`, who, { identifier: "u2" })).status).toBe(404);
        expect((await send("delete", `${base}/invitations/${INV}`, who)).status).toBe(404);
        expect(tripInvitationRepository.create).not.toHaveBeenCalled();
        expect(tripInvitationRepository.transition).not.toHaveBeenCalled();
    });

    it.each([["accept"], ["decline"]])("only the invited person can %s (anybody else gets 404)", async (action) => {
        for (const who of [OWNER, MEMBER, STRANGER]) {
            expect((await send("post", `/trip-plan/invitations/${INV}/${action}`, who)).status).toBe(404);
        }
        expect(tripInvitationRepository.transition).not.toHaveBeenCalled();
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it("the owner cannot revoke an invitation of another trip through their own trip", async () => {
        tripInvitationRepository.findById.mockResolvedValue(open({ tripId: "64b0000000000000000000ff" }));
        expect((await send("delete", `${base}/invitations/${INV}`, OWNER)).status).toBe(404);
        expect(tripInvitationRepository.transition).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown invitation id", async () => {
        expect((await send("post", "/trip-plan/invitations/64b0000000000000000000ee/accept", INVITEE)).status).toBe(404);
        expect((await send("post", "/trip-plan/invitations/not-an-id/decline", INVITEE)).status).toBe(404);
    });
});

describe("edge cases", () => {
    it("answers 409 when the person is already invited or already a member", async () => {
        tripInvitationRepository.findPending.mockResolvedValue(open());
        const invited = await send("post", `${base}/invitations`, OWNER, { identifier: "u2" });
        expect([invited.status, invited.body.code]).toEqual([409, "ALREADY_INVITED"]);

        tripInvitationRepository.findPending.mockResolvedValue(null);
        userRepository.findByUsernameOrEmail.mockResolvedValue({ _id: MEMBER, username: "u3", isActive: "active" });
        const member = await send("post", `${base}/invitations`, OWNER, { identifier: "u3" });
        expect([member.status, member.body.code]).toEqual([409, "ALREADY_MEMBER"]);
    });

    it("answers 410 for an expired invitation and marks it expired", async () => {
        tripInvitationRepository.findById.mockResolvedValue(open({ expiresAt: new Date(Date.now() - 1000) }));
        const res = await send("post", `/trip-plan/invitations/${INV}/accept`, INVITEE);
        expect([res.status, res.body.code]).toEqual([410, "INVITATION_EXPIRED"]);
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "expired");
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it("answers 404 when the trip was deleted meanwhile", async () => {
        tripPlanRepository.findById.mockResolvedValue({ ...trip, status: "delete" });
        const res = await send("post", `/trip-plan/invitations/${INV}/accept`, INVITEE);
        expect([res.status, res.body.code]).toEqual([404, "TRIP_NOT_FOUND"]);
    });

    it("answers 409 for an invitation that was already accepted (double click)", async () => {
        tripInvitationRepository.findById.mockResolvedValue(open({ status: "accepted" }));
        const res = await send("post", `/trip-plan/invitations/${INV}/accept`, INVITEE);
        expect([res.status, res.body.code]).toEqual([409, "INVITATION_NOT_PENDING"]);
    });

    it("the owner list shows the status of each invitation, expired ones included", async () => {
        tripInvitationRepository.listByTrip.mockResolvedValue([open(), open({ _id: "e2", expiresAt: new Date(Date.now() - 1000) }), open({ _id: "e3", status: "declined" })]);
        const res = await send("get", `${base}/invitations`, OWNER);
        expect(res.status).toBe(200);
        expect(res.body.items.map((i) => i.status)).toEqual(["pending", "expired", "declined"]);
        expect(JSON.stringify(res.body)).not.toContain("email");
    });
});

describe("admin: /admin/invitations/stats", () => {
    it("gives the numbers per status to an admin only", async () => {
        tripInvitationRepository.countByStatus.mockResolvedValue({ pending: 1, accepted: 1 });
        const res = await send("get", "/admin/invitations/stats", ADMIN);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ total: 2, acceptRate: 100, byStatus: { pending: 1, accepted: 1, declined: 0 } });
        expect((await send("get", "/admin/invitations/stats", OWNER)).status).toBe(403);
        expect((await send("get", "/admin/invitations/stats", null)).status).toBe(401);
    });
});

describe("admin: /admin/trips/:id/invitations", () => {
    it("lists the invitations of any trip and refuses a normal user", async () => {
        const res = await send("get", `/admin/trips/${TRIP_ID}/invitations`, ADMIN);
        expect(res.status).toBe(200);
        expect(res.body.items).toHaveLength(1);
        expect((await send("get", `/admin/trips/${TRIP_ID}/invitations`, OWNER)).status).toBe(403);
        expect((await send("delete", `/admin/trips/${TRIP_ID}/invitations/${INV}`, OWNER)).status).toBe(403);
    });

    it("revokes a pending invitation, logs it and records the admin in the history", async () => {
        const res = await send("delete", `/admin/trips/${TRIP_ID}/invitations/${INV}`, ADMIN);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ status: "revoked", tripId: TRIP_ID });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "revokeInvitation", target: "Đà Lạt" }));
        expect(tripChangeRepository.create).toHaveBeenCalledWith(expect.objectContaining({ actorRole: "admin", action: "revokeInvitation" }));
    });

    it("answers 409 for an invitation that is no longer pending and 404 for a bad id", async () => {
        tripInvitationRepository.findById.mockResolvedValue(open({ status: "accepted" }));
        expect((await send("delete", `/admin/trips/${TRIP_ID}/invitations/${INV}`, ADMIN)).status).toBe(409);
        expect((await send("delete", `/admin/trips/${TRIP_ID}/invitations/nope`, ADMIN)).status).toBe(404);
        expect(activityLogService.record).not.toHaveBeenCalled();
    });
});
