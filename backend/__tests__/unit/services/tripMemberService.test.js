import { beforeEach, describe, expect, it, vi } from "vitest";
import tripMemberService, { MAX_MEMBERS } from "../../../src/services/tripMemberService.js";
import tripMemberRepository from "../../../src/repositories/tripMemberRepository.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import notificationRepository from "../../../src/repositories/notificationRepository.js";
import tripChangeService from "../../../src/services/tripChangeService.js";

vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({
    default: { findByTrip: vi.fn(), findOne: vi.fn(), countByTrip: vi.fn(), create: vi.fn(), setRole: vi.fn(), remove: vi.fn(), findByUser: vi.fn() },
}));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findActiveByIds: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findByUsernameOrEmail: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../../src/repositories/notificationRepository.js", () => ({ default: { createOnce: vi.fn() } }));
vi.mock("../../../src/services/tripChangeService.js", () => ({ default: { record: vi.fn() } }));

const OWNER = "64b000000000000000000001";
const LAN = "64b000000000000000000002";
const MINH = "64b000000000000000000003";
const trip = { _id: "64b0000000000000000000a1", userId: OWNER, nameTrip: "Đà Lạt" };
const owner = { _id: OWNER, username: "owner" };
const lan = { _id: LAN, username: "lan", fullname: "Lan", isActive: "active" };

const expectNoWrite = () => {
    expect(tripMemberRepository.create).not.toHaveBeenCalled();
    expect(notificationRepository.createOnce).not.toHaveBeenCalled();
};

beforeEach(() => {
    vi.resetAllMocks();
    userRepository.findByUsernameOrEmail.mockResolvedValue(lan);
    tripMemberRepository.findOne.mockResolvedValue(null);
    tripMemberRepository.countByTrip.mockResolvedValue(0);
    tripMemberRepository.create.mockResolvedValue({ createdAt: new Date("2026-12-01") });
});

describe("invite", () => {
    it("adds the member with the chosen role, notifies them and writes the history", async () => {
        const result = await tripMemberService.invite(trip, owner, { identifier: "  LAN ", role: "edit" });

        expect(userRepository.findByUsernameOrEmail).toHaveBeenCalledWith("lan", "lan");
        expect(tripMemberRepository.create).toHaveBeenCalledWith({ tripId: trip._id, userId: LAN, role: "edit", invitedBy: OWNER });
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({
            userId: LAN, type: "trip_invite", actorId: OWNER, tripId: trip._id, data: { tripName: "Đà Lạt", role: "edit" },
        }));
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "inviteMember", actor: owner }));
        expect(result.member).toMatchObject({ id: LAN, role: "edit", username: "lan" });
    });

    it("defaults to the view role", async () => {
        await tripMemberService.invite(trip, owner, { identifier: "lan" });
        expect(tripMemberRepository.create).toHaveBeenCalledWith(expect.objectContaining({ role: "view" }));
    });

    it.each([[{}], [{ identifier: "   " }], [{ identifier: 5 }], [{ identifier: "x".repeat(121) }]])("requires a username or e-mail (%j)", async (body) => {
        await expect(tripMemberService.invite(trip, owner, body)).rejects.toMatchObject({ status: 400 });
        expectNoWrite();
    });

    it.each(["owner", "admin", "", null, "EDIT"])("rejects the role %j (only view / edit exist)", async (role) => {
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan", role })).rejects.toMatchObject({ status: 400 });
        expectNoWrite();
    });

    it("answers 404 for an unknown or not active account, the same way", async () => {
        userRepository.findByUsernameOrEmail.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...lan, isActive: "inactive" });
        await expect(tripMemberService.invite(trip, owner, { identifier: "x" })).rejects.toMatchObject({ status: 404 });
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 404 });
        expectNoWrite();
    });

    it("does not invite the owner", async () => {
        userRepository.findByUsernameOrEmail.mockResolvedValue({ ...lan, _id: OWNER });
        await expect(tripMemberService.invite(trip, owner, { identifier: "owner" })).rejects.toMatchObject({ status: 400 });
        expectNoWrite();
    });

    it("answers 409 for somebody who is already a member (also on a unique index race)", async () => {
        tripMemberRepository.findOne.mockResolvedValueOnce({ role: "view" });
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409 });

        tripMemberRepository.create.mockRejectedValueOnce({ code: 11000 });
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409 });
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();
    });

    it("limits the number of members", async () => {
        tripMemberRepository.countByTrip.mockResolvedValue(MAX_MEMBERS);
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan" })).rejects.toMatchObject({ status: 409 });
        expectNoWrite();
    });

    it("still adds the member when the notification cannot be written", async () => {
        notificationRepository.createOnce.mockRejectedValue(new Error("db"));
        vi.spyOn(console, "error").mockImplementation(() => {});
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan" })).resolves.toMatchObject({ message: "Member invited" });
    });

    it("passes an unexpected database error on", async () => {
        tripMemberRepository.create.mockRejectedValueOnce(new Error("boom"));
        await expect(tripMemberService.invite(trip, owner, { identifier: "lan" })).rejects.toThrow("boom");
    });
});

describe("changeRole", () => {
    beforeEach(() => {
        tripMemberRepository.findOne.mockResolvedValue({ role: "view" });
        userRepository.findCardsByIds.mockResolvedValue([lan]);
    });

    it("changes the role and writes the history", async () => {
        const result = await tripMemberService.changeRole(trip, owner, LAN, "edit");
        expect(tripMemberRepository.setRole).toHaveBeenCalledWith(trip._id, LAN, "edit");
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "changeMemberRole", summary: "lan: view → edit" }));
        expect(result).toEqual({ message: "Role updated", userId: LAN, role: "edit" });
    });

    it("writes nothing when the role is already that one", async () => {
        await tripMemberService.changeRole(trip, owner, LAN, "view");
        expect(tripMemberRepository.setRole).not.toHaveBeenCalled();
        expect(tripChangeService.record).not.toHaveBeenCalled();
    });

    it("never changes the owner", async () => {
        await expect(tripMemberService.changeRole(trip, owner, OWNER, "view")).rejects.toMatchObject({ status: 403 });
        expect(tripMemberRepository.setRole).not.toHaveBeenCalled();
    });

    it("rejects a bad id, a bad role and somebody who is not a member", async () => {
        await expect(tripMemberService.changeRole(trip, owner, "nope", "edit")).rejects.toMatchObject({ status: 404 });
        await expect(tripMemberService.changeRole(trip, owner, LAN, "owner")).rejects.toMatchObject({ status: 400 });
        tripMemberRepository.findOne.mockResolvedValue(null);
        await expect(tripMemberService.changeRole(trip, owner, MINH, "edit")).rejects.toMatchObject({ status: 404 });
        expect(tripMemberRepository.setRole).not.toHaveBeenCalled();
    });
});

describe("remove", () => {
    beforeEach(() => {
        tripMemberRepository.remove.mockResolvedValue(true);
        userRepository.findCardsByIds.mockResolvedValue([lan]);
    });

    it("lets the owner remove a member", async () => {
        const result = await tripMemberService.remove(trip, owner, "owner", LAN);
        expect(tripMemberRepository.remove).toHaveBeenCalledWith(trip._id, LAN);
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "removeMember", summary: "lan" }));
        expect(result.message).toBe("Member removed");
    });

    it("lets a member leave, but not remove somebody else", async () => {
        const result = await tripMemberService.remove(trip, lan, "edit", LAN);
        expect(result.message).toBe("You left the trip");
        expect(tripChangeService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "leaveTrip", actorRole: "edit" }));

        tripMemberRepository.remove.mockClear();
        await expect(tripMemberService.remove(trip, lan, "edit", MINH)).rejects.toMatchObject({ status: 403 });
        expect(tripMemberRepository.remove).not.toHaveBeenCalled();
    });

    it("never removes the owner (not even by the owner) and answers 404 for a non member", async () => {
        await expect(tripMemberService.remove(trip, owner, "owner", OWNER)).rejects.toMatchObject({ status: 403 });
        tripMemberRepository.remove.mockResolvedValue(false);
        await expect(tripMemberService.remove(trip, owner, "owner", MINH)).rejects.toMatchObject({ status: 404 });
    });
});

describe("list", () => {
    it("returns the owner and the members with roles, no e-mail", async () => {
        tripMemberRepository.findByTrip.mockResolvedValue([{ userId: LAN, role: "edit", createdAt: "d" }]);
        userRepository.findCardsByIds.mockResolvedValue([{ _id: OWNER, username: "owner", fullname: "Chủ", email: "x@y.z" }, lan]);

        const result = await tripMemberService.list(trip, "view", LAN);

        expect(result.role).toBe("view");
        expect(result.me).toBe(LAN);
        expect(result.owner).toMatchObject({ id: OWNER, role: "owner", fullname: "Chủ" });
        expect(result.members).toEqual([expect.objectContaining({ id: LAN, role: "edit", username: "lan", addedAt: "d" })]);
        expect(JSON.stringify(result)).not.toContain("x@y.z");
    });
});

describe("listSharedWithMe", () => {
    it("lists trips shared with the user, leaving out deleted ones", async () => {
        tripMemberRepository.findByUser.mockResolvedValueOnce([]);
        expect(await tripMemberService.listSharedWithMe(LAN)).toEqual({ message: "Get shared trips successfully", items: [] });

        tripMemberRepository.findByUser.mockResolvedValue([{ tripId: trip._id, role: "edit", createdAt: "d" }, { tripId: "gone", role: "view" }]);
        tripPlanRepository.findActiveByIds.mockResolvedValue([{ ...trip, location: "Lâm Đồng" }]);
        userRepository.findCardsByIds.mockResolvedValue([{ _id: OWNER, username: "owner", fullname: "Chủ" }]);

        const { items } = await tripMemberService.listSharedWithMe(LAN);

        expect(items).toEqual([expect.objectContaining({ id: trip._id, nameTrip: "Đà Lạt", role: "edit", owner: expect.objectContaining({ id: OWNER }) })]);
    });
});

describe("adminRemove", () => {
    it("removes a membership, a bad id is 404", async () => {
        tripMemberRepository.remove.mockResolvedValue(true);
        expect(await tripMemberService.adminRemove(trip, LAN)).toBe(true);
        await expect(tripMemberService.adminRemove(trip, "nope")).rejects.toMatchObject({ status: 404 });
    });
});
