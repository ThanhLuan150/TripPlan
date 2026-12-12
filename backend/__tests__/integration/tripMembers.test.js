// TRIP-001: HTTP-level tests of editable trip sharing: roles (owner / EDIT / VIEW / stranger), the members API,
// the change history, authorization on every editing endpoint, and the admin side.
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
    default: { findOwnedById: vi.fn(), findById: vi.fn(), findActiveByIds: vi.fn(), updateById: vi.fn() },
}));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({
    default: { findOne: vi.fn(), findByTrip: vi.fn(), countByTrip: vi.fn(), create: vi.fn(), setRole: vi.fn(), remove: vi.fn(), findByUser: vi.fn() },
}));
vi.mock("../../src/repositories/tripInvitationRepository.js", () => ({
    default: { create: vi.fn(), findPending: vi.fn(), countOpenByTrip: vi.fn(), transition: vi.fn(), findById: vi.fn(), listByTrip: vi.fn() },
}));
vi.mock("../../src/repositories/tripChangeRepository.js", () => ({ default: { create: vi.fn(), listByTrip: vi.fn(), countByTrip: vi.fn() } }));
vi.mock("../../src/repositories/notificationRepository.js", () => ({ default: { createOnce: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn(), findFirstByTripDayId: vi.fn(), create: vi.fn() } }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: { create: vi.fn(), findByUserAndChallenges: vi.fn() } }));
vi.mock("../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/utils/geocode.js", () => ({ getLocationFromNameLocation: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripInvitationRepository } = await import("../../src/repositories/tripInvitationRepository.js");
const { default: tripChangeRepository } = await import("../../src/repositories/tripChangeRepository.js");
const { default: notificationRepository } = await import("../../src/repositories/notificationRepository.js");
const { default: tripDayRepository } = await import("../../src/repositories/tripDayRepository.js");
const { default: challengeRepository } = await import("../../src/repositories/challengeRepository.js");
const { default: challengeProgressRepository } = await import("../../src/repositories/challengeProgressRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { getLocationFromNameLocation } = await import("../../src/utils/geocode.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const OWNER = "64b000000000000000000001";
const EDITOR = "64b000000000000000000002";
const VIEWER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const ADMIN = "64b000000000000000000009";
const TRIP_ID = "64b0000000000000000000a1";
const DAY_ID = "64b0000000000000000000d1";
const INVITATION = "64b0000000000000000000e1";
const PROPOSAL = "64b0000000000000000000f1";
const roleOf = { [ADMIN]: "admin" };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const base = `/trip-plan/${TRIP_ID}`;
const trip = { _id: TRIP_ID, userId: OWNER, nameTrip: "Đà Lạt", status: "active", toObject: () => ({ _id: TRIP_ID, userId: OWNER, nameTrip: "Đà Lạt" }) };
const memberships = { [EDITOR]: { role: "edit" }, [VIEWER]: { role: "view" } };

// every endpoint that changes the itinerary: method, path, body
const EDITING = [
    ["post", `${base}/places`, { name: "Thác Datanla", dayId: DAY_ID }],
    ["post", `${base}/ai-edit`, { instruction: "x" }],
    ["post", `${base}/ai-edit/apply`, { proposalId: PROPOSAL }],
    ["delete", `${base}/ai-edit/${PROPOSAL}`],
    ["post", `${base}/route-optimization`, { dayId: DAY_ID }],
    ["post", `${base}/route-optimization/apply`, { proposalId: PROPOSAL }],
    ["delete", `${base}/route-optimization/${PROPOSAL}`],
    ["post", `${base}/day-regeneration`, { dayId: DAY_ID }],
    ["post", `${base}/day-regeneration/apply`, { proposalId: PROPOSAL }],
    ["delete", `${base}/day-regeneration/${PROPOSAL}`],
];
// owner-only endpoints a member (even EDIT) must never reach
const OWNER_ONLY = [
    ["post", `${base}/members`, { identifier: "x" }],
    ["patch", `${base}/members/${VIEWER}`, { role: "edit" }],
    ["get", `${base}/history`],
    ["get", `${base}/share`],
    ["post", `${base}/share`],
    ["delete", `${base}/share`],
    ["put", `${base}/visibility`, { visibility: "public" }],
    ["post", `${base}/post`, { content: "x" }],
    ["delete", base],
    ["post", `${base}/duplicate`],
    ["post", `${base}/favorite`],
    ["get", `${base}/notes`],
    ["get", `${base}/expenses`],
];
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
    userRepository.findCardsByIds.mockImplementation(async (ids) => ids.map((id) => ({ _id: id, username: `u${String(id).slice(-1)}`, fullname: `User ${String(id).slice(-1)}`, image: "" })));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP_ID && userId === OWNER ? trip : null));
    tripPlanRepository.findById.mockImplementation(async (id) => (id === TRIP_ID ? trip : null));
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => (tripId === TRIP_ID ? memberships[userId] ?? null : null));
    tripMemberRepository.countByTrip.mockResolvedValue(2);
    tripMemberRepository.findByTrip.mockResolvedValue([
        { userId: EDITOR, role: "edit", createdAt: "2026-12-01" },
        { userId: VIEWER, role: "view", createdAt: "2026-12-02" },
    ]);
    tripMemberRepository.create.mockResolvedValue({ createdAt: new Date("2026-12-05") });
    tripInvitationRepository.findPending.mockResolvedValue(null);
    tripInvitationRepository.countOpenByTrip.mockResolvedValue(0);
    tripInvitationRepository.create.mockImplementation(async (data) => ({ _id: INVITATION, createdAt: new Date("2026-12-05"), status: "pending", ...data }));
    tripMemberRepository.remove.mockResolvedValue(true);
    tripDayRepository.findByTripId.mockResolvedValue([{ _id: DAY_ID, title: "Ngày 1", toObject: () => ({ _id: DAY_ID, tripId: TRIP_ID }) }]);
    challengeRepository.findByTripDayId.mockResolvedValue([{ nameLocation: "Hồ Xuân Hương", toObject: () => ({ _id: "c1", tripDayId: DAY_ID }) }]);
    challengeRepository.create.mockResolvedValue({ _id: "c9" });
    challengeRepository.findFirstByTripDayId.mockResolvedValue({ location: "Hồ", latitude: 1, longitude: 2 });
    challengeProgressRepository.findByUserAndChallenges.mockResolvedValue([]);
    getLocationFromNameLocation.mockResolvedValue({ location: "Thác Datanla", latitude: 1, longitude: 2 });
    tripChangeRepository.create.mockResolvedValue({});
});

// the history line is written after the response is sent
const lastHistory = async () => {
    await vi.waitFor(() => expect(tripChangeRepository.create).toHaveBeenCalled());
    return tripChangeRepository.create.mock.calls.at(-1)[0];
};

describe("authorization on the editing endpoints", () => {
    it.each(EDITING)("%s %s needs sign-in", async (method, path, body) => {
        expect((await send(method, path, null, body)).status).toBe(401);
    });

    it.each(EDITING)("%s %s: a VIEW member gets 403 and nothing is written", async (method, path, body) => {
        const res = await send(method, path, VIEWER, body);

        expect(res.status).toBe(403);
        expect(res.body.code).toBe("VIEW_ONLY");
        expect(challengeRepository.create).not.toHaveBeenCalled();
        expect(tripChangeRepository.create).not.toHaveBeenCalled();
    });

    it.each(EDITING)("%s %s: a stranger gets 404 (the trip is not revealed)", async (method, path, body) => {
        expect((await send(method, path, STRANGER, body)).status).toBe(404);
        expect(challengeRepository.create).not.toHaveBeenCalled();
    });

    it("a deleted trip is closed to its members", async () => {
        tripPlanRepository.findById.mockResolvedValue({ ...trip, status: "delete" });
        expect((await send("post", `${base}/places`, EDITOR, EDITING[0][2])).status).toBe(404);
        expect((await send("get", `/trip-plan/get-trip/${TRIP_ID}`, VIEWER)).status).toBe(404);
    });

    it("an EDIT member can add a place, and the change is recorded with their name and role", async () => {
        const res = await send("post", `${base}/places`, EDITOR, EDITING[0][2]);

        expect(res.status).toBe(201);
        expect(challengeRepository.create).toHaveBeenCalled();
        expect(await lastHistory()).toEqual({ tripId: TRIP_ID, actorId: EDITOR, actorRole: "edit", action: "addPlace", summary: "Thác Datanla" });
    });

    it("the owner's own edits are recorded too", async () => {
        await send("post", `${base}/places`, OWNER, EDITING[0][2]).expect(201);
        expect(await lastHistory()).toMatchObject({ actorId: OWNER, actorRole: "owner", action: "addPlace" });
    });

    it("a failed edit leaves no history", async () => {
        await send("post", `${base}/places`, EDITOR, { name: "", dayId: DAY_ID }).expect(400);
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(tripChangeRepository.create).not.toHaveBeenCalled();
    });
});

describe("what a member can read", () => {
    it.each([[VIEWER, "view"], [EDITOR, "edit"]])("%s opens the trip and gets their role (%s)", async (who, role) => {
        const res = await send("get", `/trip-plan/get-trip/${TRIP_ID}`, who);
        expect(res.status).toBe(200);
        expect(res.body.role).toBe(role);
    });

    it("the owner gets role owner; a stranger gets 404", async () => {
        expect((await send("get", `/trip-plan/get-trip/${TRIP_ID}`, OWNER)).body.role).toBe("owner");
        expect((await send("get", `/trip-plan/get-trip/${TRIP_ID}`, STRANGER)).status).toBe(404);
        expect((await send("get", `${base}/members`, STRANGER)).status).toBe(404);
    });

    it.each([VIEWER, EDITOR])("%s can read the map locations", async (who) => {
        expect((await send("get", `/trip-plan/location/${TRIP_ID}`, who)).status).toBe(200);
    });
});

describe("owner-only endpoints stay closed to members", () => {
    it.each(OWNER_ONLY)("%s %s", async (method, path, body) => {
        for (const who of [VIEWER, EDITOR, STRANGER]) {
            const res = await send(method, path, who, body);
            expect(res.status).toBe(404);
        }
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
        expect(tripMemberRepository.setRole).not.toHaveBeenCalled();
    });
});

describe("GET /trip-plan/:id/members", () => {
    it.each([OWNER, EDITOR, VIEWER])("%s sees the owner and every member with their roles", async (who) => {
        const res = await send("get", `${base}/members`, who);

        expect(res.status).toBe(200);
        expect(res.body.owner).toMatchObject({ id: OWNER, role: "owner" });
        expect(res.body.members.map((m) => [m.id, m.role])).toEqual([[EDITOR, "edit"], [VIEWER, "view"]]);
        expect(res.body.role).toBe(who === OWNER ? "owner" : memberships[who].role);
        expect(JSON.stringify(res.body)).not.toContain("email");
    });
});

describe("POST /trip-plan/:id/members (invite, same as /invitations)", () => {
    beforeEach(() => {
        userRepository.findByUsernameOrEmail.mockResolvedValue({ _id: STRANGER, username: "u4", fullname: "User 4", isActive: "active" });
    });

    it("the owner invites a person: a pending invitation (NOT a member yet), notification sent, history written", async () => {
        const res = await send("post", `${base}/members`, OWNER, { identifier: "u4", role: "edit" });

        expect(res.status).toBe(201);
        expect(res.body.invitation).toMatchObject({ id: INVITATION, status: "pending", role: "edit", invitee: { id: STRANGER } });
        expect(tripInvitationRepository.create).toHaveBeenCalledWith(expect.objectContaining({ tripId: TRIP_ID, inviteeId: STRANGER, inviterId: OWNER, role: "edit" }));
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: STRANGER, type: "trip_invite", tripId: TRIP_ID }));
        expect(await lastHistory()).toMatchObject({ action: "inviteMember", actorId: OWNER });
    });

    it.each([[{}], [{ identifier: "u4", role: "owner" }], [{ identifier: "u4", role: "admin" }]])("answers 400 for %j", async (body) => {
        expect((await send("post", `${base}/members`, OWNER, body)).status).toBe(400);
        expect(tripInvitationRepository.create).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown account, 409 for a member already in", async () => {
        userRepository.findByUsernameOrEmail.mockResolvedValueOnce(null);
        expect((await send("post", `${base}/members`, OWNER, { identifier: "ghost" })).status).toBe(404);

        userRepository.findByUsernameOrEmail.mockResolvedValue({ _id: VIEWER, username: "u3", isActive: "active" });
        expect((await send("post", `${base}/members`, OWNER, { identifier: "u3" })).status).toBe(409);
        expect(tripInvitationRepository.create).not.toHaveBeenCalled();
    });

    it("the owner cannot invite themself", async () => {
        userRepository.findByUsernameOrEmail.mockResolvedValue({ _id: OWNER, username: "u1", isActive: "active" });
        expect((await send("post", `${base}/members`, OWNER, { identifier: "u1" })).status).toBe(400);
    });
});

describe("PATCH /trip-plan/:id/members/:userId (change the role)", () => {
    it("the owner promotes a VIEW member and the change is recorded", async () => {
        const res = await send("patch", `${base}/members/${VIEWER}`, OWNER, { role: "edit" });

        expect(res.status).toBe(200);
        expect(tripMemberRepository.setRole).toHaveBeenCalledWith(TRIP_ID, VIEWER, "edit");
        expect(await lastHistory()).toMatchObject({ action: "changeMemberRole", summary: "u3: view → edit" });
    });

    it("the owner's own role cannot be changed (403), nor an invalid role set", async () => {
        expect((await send("patch", `${base}/members/${OWNER}`, OWNER, { role: "view" })).status).toBe(403);
        expect((await send("patch", `${base}/members/${VIEWER}`, OWNER, { role: "owner" })).status).toBe(400);
        expect((await send("patch", `${base}/members/${STRANGER}`, OWNER, { role: "view" })).status).toBe(404);
        expect(tripMemberRepository.setRole).not.toHaveBeenCalled();
    });
});

describe("DELETE /trip-plan/:id/members/:userId (revoke / leave)", () => {
    it("the owner revokes a member", async () => {
        await send("delete", `${base}/members/${EDITOR}`, OWNER).expect(200);
        expect(tripMemberRepository.remove).toHaveBeenCalledWith(TRIP_ID, EDITOR);
        expect(await lastHistory()).toMatchObject({ action: "removeMember" });
    });

    it("a member can leave, but not remove another member nor the owner", async () => {
        await send("delete", `${base}/members/${VIEWER}`, VIEWER).expect(200);
        expect(await lastHistory()).toMatchObject({ action: "leaveTrip", actorId: VIEWER, actorRole: "view" });

        tripMemberRepository.remove.mockClear();
        expect((await send("delete", `${base}/members/${EDITOR}`, VIEWER)).status).toBe(403);
        expect((await send("delete", `${base}/members/${OWNER}`, EDITOR)).status).toBe(403);
        expect((await send("delete", `${base}/members/${OWNER}`, OWNER)).status).toBe(403);
        expect(tripMemberRepository.remove).not.toHaveBeenCalled();
    });

    it("a stranger cannot revoke anybody", async () => {
        expect((await send("delete", `${base}/members/${VIEWER}`, STRANGER)).status).toBe(404);
        expect(tripMemberRepository.remove).not.toHaveBeenCalled();
    });

    it("a revoked member loses access at once", async () => {
        await send("get", `/trip-plan/get-trip/${TRIP_ID}`, EDITOR).expect(200);
        delete memberships[EDITOR];
        try {
            await send("get", `/trip-plan/get-trip/${TRIP_ID}`, EDITOR).expect(404);
            await send("post", `${base}/places`, EDITOR, EDITING[0][2]).expect(404);
        } finally {
            memberships[EDITOR] = { role: "edit" };
        }
    });
});

describe("GET /trip-plan/:id/history", () => {
    it("the owner reads it, newest first, with the actor and the time", async () => {
        tripChangeRepository.listByTrip.mockResolvedValue([{ _id: "h1", action: "addPlace", summary: "Hồ", actorRole: "edit", actorId: EDITOR, createdAt: "2026-12-06" }]);
        tripChangeRepository.countByTrip.mockResolvedValue(1);

        const res = await send("get", `${base}/history?page=1&limit=10`, OWNER);

        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body.items[0]).toMatchObject({ action: "addPlace", summary: "Hồ", actorRole: "edit", actor: { id: EDITOR, fullname: "User 2" }, createdAt: "2026-12-06" });
        expect(res.body.total).toBe(1);
    });
});

describe("GET /trip-plan/shared-with-me", () => {
    it("lists the trips shared with the caller, with their role", async () => {
        tripMemberRepository.findByUser.mockResolvedValue([{ tripId: TRIP_ID, role: "view", createdAt: "2026-12-02" }]);
        tripPlanRepository.findActiveByIds.mockResolvedValue([{ ...trip, location: "Lâm Đồng" }]);

        const res = await send("get", "/trip-plan/shared-with-me", VIEWER);

        expect(res.status).toBe(200);
        expect(res.body.items).toEqual([expect.objectContaining({ id: TRIP_ID, role: "view", nameTrip: "Đà Lạt", owner: expect.objectContaining({ id: OWNER }) })]);
        expect((await send("get", "/trip-plan/shared-with-me", null)).status).toBe(401);
    });
});

describe("admin: /admin/trips/:id/members", () => {
    it("lists members and history of any trip, and refuses a normal user", async () => {
        tripChangeRepository.listByTrip.mockResolvedValue([]);
        tripChangeRepository.countByTrip.mockResolvedValue(0);

        const members = await send("get", `/admin/trips/${TRIP_ID}/members`, ADMIN);
        expect(members.status).toBe(200);
        expect(members.body.members).toHaveLength(2);
        expect((await send("get", `/admin/trips/${TRIP_ID}/history`, ADMIN)).status).toBe(200);
        expect((await send("get", `/admin/trips/${TRIP_ID}/members`, OWNER)).status).toBe(403);
        expect((await send("delete", `/admin/trips/${TRIP_ID}/members/${VIEWER}`, OWNER)).status).toBe(403);
    });

    it("removes a member, logs it, and never the owner", async () => {
        const res = await send("delete", `/admin/trips/${TRIP_ID}/members/${VIEWER}`, ADMIN);

        expect(res.status).toBe(200);
        expect(res.body.removed).toBe(true);
        expect(tripMemberRepository.remove).toHaveBeenCalledWith(TRIP_ID, VIEWER);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "removeMember", target: "Đà Lạt" }));
        expect(await lastHistory()).toMatchObject({ actorRole: "admin", action: "removeMember" });

        expect((await send("delete", `/admin/trips/${TRIP_ID}/members/${OWNER}`, ADMIN)).status).toBe(403);
    });

    it("is idempotent: removing a person who is not a member logs nothing", async () => {
        tripMemberRepository.remove.mockResolvedValue(false);
        const res = await send("delete", `/admin/trips/${TRIP_ID}/members/${STRANGER}`, ADMIN);
        expect(res.body.removed).toBe(false);
        expect(activityLogService.record).not.toHaveBeenCalled();
    });
});
