// TRIP-002: lifecycle of a trip invitation (send, accept, decline, revoke, expire).
import { beforeEach, describe, expect, it, vi } from "vitest";
import tripInvitationService from "../../../src/services/tripInvitationService.js";
import { MAX_MEMBERS } from "../../../src/services/tripMemberService.js";
import tripInvitationRepository from "../../../src/repositories/tripInvitationRepository.js";
import tripMemberRepository from "../../../src/repositories/tripMemberRepository.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import notificationRepository from "../../../src/repositories/notificationRepository.js";
import tripChangeService from "../../../src/services/tripChangeService.js";

vi.mock("../../../src/repositories/tripInvitationRepository.js", () => ({
    default: { create: vi.fn(), findById: vi.fn(), findPending: vi.fn(), listByTrip: vi.fn(), listPendingByInvitee: vi.fn(), expireDue: vi.fn(), countByStatus: vi.fn(), countPendingByInvitee: vi.fn(), countOpenByTrip: vi.fn(), transition: vi.fn() },
}));
vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn(), countByTrip: vi.fn(), create: vi.fn() } }));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findById: vi.fn(), findActiveByIds: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findByUsernameOrEmail: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../../src/repositories/notificationRepository.js", () => ({ default: { createOnce: vi.fn() } }));
vi.mock("../../../src/services/tripChangeService.js", () => ({ default: { record: vi.fn() } }));

const OWNER = "64b000000000000000000001";
const LAN = "64b000000000000000000002";
const MINH = "64b000000000000000000003";
const INV = "64b0000000000000000000e1";
const trip = { _id: "64b0000000000000000000a1", userId: OWNER, nameTrip: "Đà Lạt" };
const owner = { _id: OWNER, username: "owner" };
const lan = { _id: LAN, username: "lan", fullname: "Lan", isActive: "active" };
const future = () => new Date(Date.now() + 3 * 86400000);
const past = () => new Date(Date.now() - 1000);
const pending = (extra = {}) => ({ _id: INV, tripId: trip._id, inviteeId: LAN, inviterId: OWNER, role: "edit", status: "pending", expiresAt: future(), createdAt: new Date("2026-12-01"), ...extra });

const expectNoWrite = () => {
    expect(tripInvitationRepository.create).not.toHaveBeenCalled();
    expect(notificationRepository.createOnce).not.toHaveBeenCalled();
};

beforeEach(() => {
    vi.resetAllMocks();
    userRepository.findByUsernameOrEmail.mockResolvedValue(lan);
    userRepository.findCardsByIds.mockImplementation(async (ids) => ids.map((id) => ({ _id: id, username: id === OWNER ? "owner" : "lan", fullname: id === OWNER ? "Owner" : "Lan", image: "" })));
    tripMemberRepository.findOne.mockResolvedValue(null);
    tripMemberRepository.countByTrip.mockResolvedValue(0);
    tripMemberRepository.create.mockResolvedValue({});
    tripInvitationRepository.findPending.mockResolvedValue(null);
    tripInvitationRepository.countOpenByTrip.mockResolvedValue(0);
    tripInvitationRepository.create.mockImplementation(async (data) => ({ _id: INV, createdAt: new Date("2026-12-01"), status: "pending", ...data }));
    tripInvitationRepository.transition.mockImplementation(async (id, status) => ({ _id: id, status }));
    tripPlanRepository.findById.mockResolvedValue(trip);
});

describe("invite", () => {
    it("creates a pending invitation (no member yet) that expires in 7 days, notifies and records history", async () => {
        const result = await tripInvitationService.invite(trip, owner, { identifier: "  LAN ", role: "edit" });

        expect(userRepository.findByUsernameOrEmail).toHaveBeenCalledWith("lan", "lan");
        const created = tripInvitationRepository.create.mock.calls[0][0];
        expect(created).toMatchObject({ tripId: trip._id, inviteeId: LAN, inviterId: OWNER, role: "edit" });
        expect(created.expiresAt.getTime() - Date.now()).toBeGreaterThan(6.9 * 86400000);
        expect(created.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(7 * 86400000);
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({
            userId: LAN, type: "trip_invite", actorId: OWNER, tripId: trip._id, dedupeKey: `trip_invite:${INV}`,
            data: { tripName: "Đà Lạt", role: "edit", invitationId: INV },
        }));
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "inviteMember", actor: owner }));
        expect(result.invitation).toMatchObject({ id: INV, status: "pending", role: "edit", invitee: { id: LAN, username: "lan" } });
    });

    it("defaults to the view role", async () => {
        await tripInvitationService.invite(trip, owner, { identifier: "lan" });
        expect(tripInvitationRepository.create).toHaveBeenCalledWith(expect.objectContaining({ role: "view" }));
    });

    it.each([[{}], [{ identifier: "   " }], [{ identifier: 5 }], [{ identifier: "x".repeat(121) }]])("requires a username or e-mail (%j)", async (body) => {
        await expect(tripInvitationService.invite(trip, owner, body)).rejects.toMatchObject({ status: 400, body: { code: "IDENTIFIER_REQUIRED" } });
        expectNoWrite();
    });

    it.each(["owner", "admin", "", null, "EDIT"])("rejects the role %j (only view / edit exist)", async (role) => {
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan", role })).rejects.toMatchObject({ status: 400, body: { code: "INVALID_ROLE" } });
        expectNoWrite();
    });

    it("answers 404 for an unknown or not active account, the same way", async () => {
        userRepository.findByUsernameOrEmail.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...lan, isActive: "inactive" });
        await expect(tripInvitationService.invite(trip, owner, { identifier: "x" })).rejects.toMatchObject({ status: 404 });
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 404 });
        expectNoWrite();
    });

    it("does not invite the owner", async () => {
        userRepository.findByUsernameOrEmail.mockResolvedValue({ ...lan, _id: OWNER });
        await expect(tripInvitationService.invite(trip, owner, { identifier: "owner" })).rejects.toMatchObject({ status: 400, body: { code: "CANNOT_INVITE_OWNER" } });
        expectNoWrite();
    });

    it("answers 409 ALREADY_MEMBER for somebody who already joined", async () => {
        tripMemberRepository.findOne.mockResolvedValueOnce({ role: "view" });
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409, body: { code: "ALREADY_MEMBER" } });
        expectNoWrite();
    });

    it("answers 409 ALREADY_INVITED while an invitation is open (also on a unique index race)", async () => {
        tripInvitationRepository.findPending.mockResolvedValueOnce(pending());
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409, body: { code: "ALREADY_INVITED" } });
        expectNoWrite();

        tripInvitationRepository.create.mockRejectedValueOnce({ code: 11000 });
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409, body: { code: "ALREADY_INVITED" } });
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();
    });

    it("closes an expired open invitation and sends a new one", async () => {
        tripInvitationRepository.findPending.mockResolvedValueOnce(pending({ expiresAt: past() }));
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).resolves.toMatchObject({ message: "Invitation sent" });
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "expired");
        expect(tripInvitationRepository.create).toHaveBeenCalled();
    });

    it("counts open invitations in the limit of members", async () => {
        tripMemberRepository.countByTrip.mockResolvedValue(MAX_MEMBERS - 1);
        tripInvitationRepository.countOpenByTrip.mockResolvedValue(1);
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409, body: { code: "MEMBER_LIMIT" } });
        expectNoWrite();
    });

    it("still sends the invitation when the notification cannot be written", async () => {
        notificationRepository.createOnce.mockRejectedValue(new Error("db"));
        vi.spyOn(console, "error").mockImplementation(() => {});
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).resolves.toMatchObject({ message: "Invitation sent" });
    });

    it("passes an unexpected database error on", async () => {
        tripInvitationRepository.create.mockRejectedValueOnce(new Error("boom"));
        await expect(tripInvitationService.invite(trip, owner, { identifier: "lan" })).rejects.toThrow("boom");
    });
});

describe("listForTrip", () => {
    it("shows every status with both people; a pending one past its date reads as expired", async () => {
        tripInvitationRepository.listByTrip.mockResolvedValue([
            pending(),
            pending({ _id: "64b0000000000000000000e2", expiresAt: past() }),
            pending({ _id: "64b0000000000000000000e3", status: "declined", respondedAt: new Date("2026-12-02") }),
        ]);
        const { items } = await tripInvitationService.listForTrip(trip);

        expect(items.map((i) => i.status)).toEqual(["pending", "expired", "declined"]);
        expect(items[0]).toMatchObject({ invitee: { id: LAN, fullname: "Lan" }, inviter: { id: OWNER }, role: "edit" });
        expect(items[2].respondedAt).toEqual(new Date("2026-12-02"));
    });

    it("is empty without invitations", async () => {
        tripInvitationRepository.listByTrip.mockResolvedValue([]);
        expect((await tripInvitationService.listForTrip(trip)).items).toEqual([]);
    });
});

describe("revoke", () => {
    it("revokes a pending invitation of this trip and records it", async () => {
        tripInvitationRepository.findById.mockResolvedValue(pending());
        await expect(tripInvitationService.revoke(trip, owner, INV)).resolves.toMatchObject({ status: "revoked", id: INV });
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "revoked");
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "revokeInvitation", actorRole: "owner" }));
    });

    it("answers 404 for an unknown invitation or one of another trip", async () => {
        tripInvitationRepository.findById.mockResolvedValueOnce(null).mockResolvedValueOnce(pending({ tripId: "64b0000000000000000000ff" }));
        await expect(tripInvitationService.revoke(trip, owner, INV)).rejects.toMatchObject({ status: 404 });
        await expect(tripInvitationService.revoke(trip, owner, INV)).rejects.toMatchObject({ status: 404 });
        expect(tripInvitationRepository.transition).not.toHaveBeenCalled();
    });

    it.each(["accepted", "declined", "revoked", "expired"])("answers 409 for an invitation that is already %s", async (status) => {
        tripInvitationRepository.findById.mockResolvedValue(pending({ status }));
        await expect(tripInvitationService.revoke(trip, owner, INV)).rejects.toMatchObject({ status: 409, body: { code: "INVITATION_NOT_PENDING" } });
    });

    it("answers 409 for an expired pending one, and when somebody answered in the meantime", async () => {
        tripInvitationRepository.findById.mockResolvedValue(pending({ expiresAt: past() }));
        await expect(tripInvitationService.revoke(trip, owner, INV)).rejects.toMatchObject({ status: 409 });

        tripInvitationRepository.findById.mockResolvedValue(pending());
        tripInvitationRepository.transition.mockResolvedValue(null);
        await expect(tripInvitationService.revoke(trip, owner, INV)).rejects.toMatchObject({ status: 409 });
    });

    it("an admin revoke is recorded as an admin action and checks the id", async () => {
        tripInvitationRepository.findById.mockResolvedValue(pending());
        await tripInvitationService.adminRevoke(trip, owner, INV);
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ actorRole: "admin" }));
        await expect(tripInvitationService.adminRevoke(trip, owner, "nope")).rejects.toMatchObject({ status: 404 });
    });
});

describe("listMine / countMine", () => {
    it("lists open invitations whose trip still exists, with the trip and who invited", async () => {
        tripInvitationRepository.listPendingByInvitee.mockResolvedValue([
            pending(),
            pending({ _id: "64b0000000000000000000e2", expiresAt: past() }),
            pending({ _id: "64b0000000000000000000e3", tripId: "64b0000000000000000000ee" }),
        ]);
        tripPlanRepository.findActiveByIds.mockResolvedValue([{ ...trip, location: "Lâm Đồng", startDate: "2026-12-20", endDate: "2026-12-22" }]);

        const { items } = await tripInvitationService.listMine(LAN);

        expect(items).toEqual([expect.objectContaining({ id: INV, role: "edit", status: "pending", inviter: expect.objectContaining({ id: OWNER }), trip: expect.objectContaining({ id: trip._id, nameTrip: "Đà Lạt", location: "Lâm Đồng" }) })]);
    });

    it("is empty without invitations", async () => {
        tripInvitationRepository.listPendingByInvitee.mockResolvedValue([]);
        expect((await tripInvitationService.listMine(LAN)).items).toEqual([]);
        expect(tripPlanRepository.findActiveByIds).not.toHaveBeenCalled();
    });

    it("counts the open invitations", async () => {
        tripInvitationRepository.countPendingByInvitee.mockResolvedValue(3);
        expect(await tripInvitationService.countMine(LAN)).toEqual({ count: 3 });
    });
});

describe("accept", () => {
    beforeEach(() => tripInvitationRepository.findById.mockResolvedValue(pending()));

    it("makes the person a member with the invited role, tells the owner and records it", async () => {
        const result = await tripInvitationService.accept(lan, INV);

        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "accepted");
        expect(tripMemberRepository.create).toHaveBeenCalledWith({ tripId: trip._id, userId: LAN, role: "edit", invitedBy: OWNER });
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: OWNER, type: "trip_invite_accepted", actorId: LAN, tripId: trip._id }));
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "acceptInvitation" }));
        expect(result).toMatchObject({ status: "accepted", tripId: trip._id, role: "edit" });
    });

    it("answers 404 when the invitation belongs to somebody else or does not exist", async () => {
        await expect(tripInvitationService.accept({ _id: MINH }, INV)).rejects.toMatchObject({ status: 404, body: { code: "INVITATION_NOT_FOUND" } });
        tripInvitationRepository.findById.mockResolvedValue(null);
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 404 });
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it.each(["accepted", "declined", "revoked", "expired"])("answers 409 for an invitation that is already %s", async (status) => {
        tripInvitationRepository.findById.mockResolvedValue(pending({ status }));
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 409, body: { code: "INVITATION_NOT_PENDING", invitationStatus: status } });
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it("answers 410 for an invitation past its date and marks it expired", async () => {
        tripInvitationRepository.findById.mockResolvedValue(pending({ expiresAt: past() }));
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 410, body: { code: "INVITATION_EXPIRED" } });
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "expired");
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it("answers 404 when the trip is gone", async () => {
        tripPlanRepository.findById.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...trip, status: "delete" });
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 404, body: { code: "TRIP_NOT_FOUND" } });
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 404, body: { code: "TRIP_NOT_FOUND" } });
    });

    it("answers 409 when already a member, closing the invitation", async () => {
        tripMemberRepository.findOne.mockResolvedValue({ role: "view" });
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 409, body: { code: "ALREADY_MEMBER" } });
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "accepted");
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it("answers 409 when the trip is full", async () => {
        tripMemberRepository.countByTrip.mockResolvedValue(MAX_MEMBERS);
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 409, body: { code: "MEMBER_LIMIT" } });
        expect(tripInvitationRepository.transition).not.toHaveBeenCalled();
    });

    it("only one of two concurrent answers wins", async () => {
        tripInvitationRepository.transition.mockResolvedValue(null);
        await expect(tripInvitationService.accept(lan, INV)).rejects.toMatchObject({ status: 409 });
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
    });

    it("tolerates a membership that appeared meanwhile, but not a database error", async () => {
        tripMemberRepository.create.mockRejectedValueOnce({ code: 11000 });
        await expect(tripInvitationService.accept(lan, INV)).resolves.toMatchObject({ status: "accepted" });
        tripMemberRepository.create.mockRejectedValueOnce(new Error("boom"));
        await expect(tripInvitationService.accept(lan, INV)).rejects.toThrow("boom");
    });
});

describe("decline", () => {
    beforeEach(() => tripInvitationRepository.findById.mockResolvedValue(pending()));

    it("declines without creating a member, tells the owner and records it", async () => {
        await expect(tripInvitationService.decline(lan, INV)).resolves.toMatchObject({ status: "declined" });
        expect(tripInvitationRepository.transition).toHaveBeenCalledWith(INV, "declined");
        expect(tripMemberRepository.create).not.toHaveBeenCalled();
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: OWNER, type: "trip_invite_declined", actorId: LAN }));
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "declineInvitation" }));
    });

    it("refuses other people, answered invitations, expired ones and lost races", async () => {
        await expect(tripInvitationService.decline({ _id: MINH }, INV)).rejects.toMatchObject({ status: 404 });
        tripInvitationRepository.findById.mockResolvedValue(pending({ status: "revoked" }));
        await expect(tripInvitationService.decline(lan, INV)).rejects.toMatchObject({ status: 409 });
        tripInvitationRepository.findById.mockResolvedValue(pending({ expiresAt: past() }));
        await expect(tripInvitationService.decline(lan, INV)).rejects.toMatchObject({ status: 410 });
        tripInvitationRepository.findById.mockResolvedValue(pending());
        tripInvitationRepository.transition.mockResolvedValue(null);
        await expect(tripInvitationService.decline(lan, INV)).rejects.toMatchObject({ status: 409 });
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();
    });
});

describe("stats / expireDue (admin and housekeeping)", () => {
    it("counts every status (zero when missing), the total and the acceptance rate", async () => {
        tripInvitationRepository.countByStatus.mockResolvedValue({ pending: 1, accepted: 3, declined: 1, expired: 2 });
        await expect(tripInvitationService.stats()).resolves.toMatchObject({
            total: 7,
            byStatus: { pending: 1, accepted: 3, declined: 1, revoked: 0, expired: 2 },
            acceptRate: 75,
        });
    });

    it("has no acceptance rate before anybody answered", async () => {
        tripInvitationRepository.countByStatus.mockResolvedValue({ pending: 2 });
        await expect(tripInvitationService.stats()).resolves.toMatchObject({ total: 2, acceptRate: null });
    });

    it("expires the invitations past their date", async () => {
        tripInvitationRepository.expireDue.mockResolvedValue(4);
        await expect(tripInvitationService.expireDue()).resolves.toBe(4);
        expect(tripInvitationRepository.expireDue).toHaveBeenCalledWith(expect.any(Date));
    });
});
