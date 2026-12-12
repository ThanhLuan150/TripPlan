import { beforeEach, describe, expect, it, vi } from "vitest";
import tripMemberService from "../../../src/services/tripMemberService.js";
import tripMemberRepository from "../../../src/repositories/tripMemberRepository.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import tripChangeService from "../../../src/services/tripChangeService.js";

vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({
    default: { findByTrip: vi.fn(), findOne: vi.fn(), countByTrip: vi.fn(), create: vi.fn(), setRole: vi.fn(), remove: vi.fn(), findByUser: vi.fn() },
}));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findActiveByIds: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findByUsernameOrEmail: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../../src/services/tripChangeService.js", () => ({ default: { record: vi.fn() } }));

const OWNER = "64b000000000000000000001";
const LAN = "64b000000000000000000002";
const MINH = "64b000000000000000000003";
const trip = { _id: "64b0000000000000000000a1", userId: OWNER, nameTrip: "Đà Lạt" };
const owner = { _id: OWNER, username: "owner" };
const lan = { _id: LAN, username: "lan", fullname: "Lan", isActive: "active" };

beforeEach(() => {
    vi.resetAllMocks();
    userRepository.findByUsernameOrEmail.mockResolvedValue(lan);
    tripMemberRepository.findOne.mockResolvedValue(null);
    tripMemberRepository.countByTrip.mockResolvedValue(0);
    tripMemberRepository.create.mockResolvedValue({ createdAt: new Date("2026-12-01") });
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
