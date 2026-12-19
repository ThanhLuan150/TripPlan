import { beforeEach, describe, expect, it, vi } from "vitest";
import adminService from "../../../src/services/adminService.js";
import adminRepository from "../../../src/repositories/adminRepository.js";
import contentRepository from "../../../src/repositories/contentRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import activityLogService from "../../../src/services/activityLogService.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import destinationReviewRepository from "../../../src/repositories/destinationReviewRepository.js";
import postLikeRepository from "../../../src/repositories/postLikeRepository.js";
import savedPostRepository from "../../../src/repositories/savedPostRepository.js";
import followRepository from "../../../src/repositories/followRepository.js";
import suspensionRepository from "../../../src/repositories/suspensionRepository.js";
import { doc } from "../../helpers/http.js";

vi.mock("../../../src/repositories/adminRepository.js", () => ({
    default: {
        listUsers: vi.fn(),
        findUserById: vi.fn(),
        tripStatsByUser: vi.fn(),
        challengeStatsByUser: vi.fn(),
        listUserTrips: vi.fn(),
        listUserProgress: vi.fn(),
        findChallengesByIds: vi.fn(),
        challengesPerTrip: vi.fn(),
        countUserChats: vi.fn(),
        findTripById: vi.fn(),
        deleteChallenge: vi.fn(),
        countUsersByRole: vi.fn(),
        listTripDays: vi.fn(),
        findUsersByIds: vi.fn(),
    },
}));
vi.mock("../../../src/repositories/contentRepository.js", () => ({ default: { listLogsByActor: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({
    default: { findById: vi.fn(), findByEmail: vi.fn(), findByUsername: vi.fn(), create: vi.fn(), updateById: vi.fn() },
}));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { countPostsByUser: vi.fn() } }));
vi.mock("../../../src/repositories/destinationReviewRepository.js", () => ({ default: { countByUser: vi.fn() } }));
vi.mock("../../../src/repositories/postLikeRepository.js", () => ({ default: { countByTrips: vi.fn() } }));
vi.mock("../../../src/repositories/savedPostRepository.js", () => ({ default: { countByTrips: vi.fn() } }));
vi.mock("../../../src/repositories/followRepository.js", () => ({ default: { countFollowers: vi.fn(), countFollowing: vi.fn() } }));
vi.mock("../../../src/services/tripVisibilityService.js", () => ({ default: {}, visibilityOf: (trip) => (trip?.visibility === "public" ? "public" : "private") }));
vi.mock("../../../src/repositories/suspensionRepository.js", () => ({ default: { create: vi.fn(), listByUser: vi.fn(), findDue: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const ADMIN = { _id: "64b000000000000000000001", username: "boss", role: "admin" };
const ID = "64b000000000000000000002";
const OTHER = "64b000000000000000000003";

const account = (extra = {}) => ({
    _id: ID,
    username: "traveler",
    fullname: "Traveler",
    email: "traveler@example.com",
    role: "user",
    isActive: "active",
    createdAt: new Date("2026-01-01"),
    ...extra,
});

beforeEach(() => {
    vi.resetAllMocks();
    postLikeRepository.countByTrips.mockResolvedValue({});
    savedPostRepository.countByTrips.mockResolvedValue({});
    tripPlanRepository.countPostsByUser.mockResolvedValue(3);
    destinationReviewRepository.countByUser.mockResolvedValue(2);
    followRepository.countFollowers.mockResolvedValue(7);
    followRepository.countFollowing.mockResolvedValue(5);
    suspensionRepository.create.mockResolvedValue({});
    suspensionRepository.listByUser.mockResolvedValue([]);
    suspensionRepository.findDue.mockResolvedValue([]);
    adminRepository.tripStatsByUser.mockResolvedValue([]);
    adminRepository.challengeStatsByUser.mockResolvedValue([]);
});

describe("listUsers", () => {
    it("adds the trip and challenge counters of each account", async () => {
        adminRepository.listUsers.mockResolvedValue([account(), account({ _id: OTHER, username: "idle" })]);
        adminRepository.tripStatsByUser.mockResolvedValue([{ _id: ID, trips: 4, completed: 3 }]);
        adminRepository.challengeStatsByUser.mockResolvedValue([{ _id: ID, joined: 2, completed: 1 }]);

        const [first, second] = await adminService.listUsers();

        expect(first).toMatchObject({ id: ID, totalTrips: 4, completedTrips: 3, challengesJoined: 2, challengesCompleted: 1, lastActiveAt: null });
        expect(second).toMatchObject({ totalTrips: 0, challengesJoined: 0 });
    });
});

describe("getUser", () => {
    it("rejects an unknown id", async () => {
        await expect(adminService.getUser("nope")).rejects.toMatchObject({ status: 404 });
        adminRepository.findUserById.mockResolvedValue(null);
        await expect(adminService.getUser(ID)).rejects.toMatchObject({ status: 404 });
    });

    it("returns the account with trips, challenges, chats and activity", async () => {
        adminRepository.findUserById.mockResolvedValue(account());
        adminRepository.listUserTrips.mockResolvedValue([{ _id: OTHER, nameTrip: "Đà Lạt", userId: ID }]);
        adminRepository.listUserProgress.mockResolvedValue([{ _id: OTHER, chaId: ID, completed: true, endAt: new Date("2026-02-01") }]);
        adminRepository.findChallengesByIds.mockResolvedValue([{ _id: ID, nameLocation: "Hồ Xuân Hương", points: 50 }]);
        adminRepository.challengesPerTrip.mockResolvedValue(new Map([[OTHER, 2]]));
        adminRepository.countUserChats.mockResolvedValue(7);
        contentRepository.listLogsByActor.mockResolvedValue([{ _id: OTHER, action: "login", createdAt: new Date() }]);

        const result = await adminService.getUser(ID);

        expect(result.user.id).toBe(ID);
        expect(result.aiConversations).toBe(7);
        // what the account does in the community: posts, reviews, followers, following
        expect(result.community).toEqual({ posts: 3, reviews: 2, followers: 7, following: 5 });
        expect(tripPlanRepository.countPostsByUser).toHaveBeenCalledWith(ID);
        expect(result.trips[0]).toMatchObject({ nameTrip: "Đà Lạt", challenges: 2, owner: "Traveler" });
        expect(result.challenges[0]).toMatchObject({ name: "Hồ Xuân Hương", points: 50, completed: true });
        expect(result.activity[0]).toMatchObject({ action: "login" });
    });
});

describe("updateUser", () => {
    beforeEach(() => {
        userRepository.findById.mockResolvedValue(account());
        userRepository.findByEmail.mockResolvedValue(null);
        userRepository.updateById.mockImplementation(async (id, update) => doc({ ...account(), ...update }));
    });

    it("never lets an admin change their own account", async () => {
        await expect(adminService.updateUser(ADMIN, ADMIN._id, { role: "user" })).rejects.toMatchObject({ status: 400 });
    });

    it.each([
        [{}, 400],
        [{ fullname: "  " }, 400],
        [{ email: "not-an-email" }, 400],
        [{ phone: "abc" }, 400],
        [{ role: "owner" }, 400],
        [{ status: "banned" }, 400],
        [{ status: "suspended" }, 400],
        [{ status: "suspended", suspendReason: "ab" }, 400],
        [{ status: "active" }, 409],
    ])("rejects %j", async (body, status) => {
        await expect(adminService.updateUser(ADMIN, ID, body)).rejects.toMatchObject({ status });
    });

    it("rejects an email used by another account", async () => {
        userRepository.findByEmail.mockResolvedValue(account({ _id: OTHER }));
        await expect(adminService.updateUser(ADMIN, ID, { email: "taken@example.com" })).rejects.toMatchObject({ status: 409 });
    });

    it("saves the profile and logs it", async () => {
        const saved = await adminService.updateUser(ADMIN, ID, { fullname: " New Name ", email: "NEW@example.com", phone: "0901 234 567" });

        expect(userRepository.updateById).toHaveBeenCalledWith(ID, expect.objectContaining({ fullname: "New Name", email: "new@example.com", phone: "0901 234 567" }));
        expect(saved).toMatchObject({ fullname: "New Name", email: "new@example.com" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateUser" }));
    });

    it("suspends with a reason and ends the sessions", async () => {
        await adminService.updateUser(ADMIN, ID, { status: "suspended", suspendReason: "Spam" });

        expect(userRepository.updateById).toHaveBeenCalledWith(
            ID,
            expect.objectContaining({ isActive: "suspended", suspendReason: "Spam", refreshToken: "" }),
        );
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "suspendUser" }));
    });

    it("reactivates a suspended account and clears the reason", async () => {
        userRepository.findById.mockResolvedValue(account({ isActive: "suspended", suspendReason: "Spam" }));

        await adminService.updateUser(ADMIN, ID, { status: "active" });

        expect(userRepository.updateById).toHaveBeenCalledWith(ID, expect.objectContaining({ isActive: "active", suspendReason: "" }));
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "restoreUser" }));
    });

    it("does not suspend or delete another admin", async () => {
        userRepository.findById.mockResolvedValue(account({ role: "admin" }));
        await expect(adminService.updateUser(ADMIN, ID, { status: "delete" })).rejects.toMatchObject({ status: 409 });
    });

    it("changes the role", async () => {
        await adminService.updateUser(ADMIN, ID, { role: "admin" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "changeRole" }));
    });
});

describe("suspension (ADMIN-006)", () => {
    beforeEach(() => {
        userRepository.findById.mockResolvedValue(account());
        userRepository.updateById.mockImplementation(async (id, update) => doc({ ...account(), ...update }));
    });

    it("suspends for a number of days: end date, who did it, history row", async () => {
        const before = Date.now();
        const result = await adminService.suspendUser(ADMIN, ID, { reason: " Spam links ", days: 7 });

        const update = userRepository.updateById.mock.calls[0][1];
        expect(update).toMatchObject({ isActive: "suspended", suspendReason: "Spam links", suspendedBy: "boss", refreshToken: "" });
        expect(update.suspendedUntil.getTime()).toBeGreaterThanOrEqual(before + 7 * 86_400_000);
        expect(result).toMatchObject({ status: "suspended", suspendReason: "Spam links", suspendedBy: "boss" });
        expect(result.suspendedUntil).toEqual(update.suspendedUntil);
        expect(suspensionRepository.create).toHaveBeenCalledWith(expect.objectContaining({ userId: ID, kind: "suspend", reason: "Spam links", days: 7, actorName: "boss" }));
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "suspendUser", target: expect.stringContaining("7d") }));
    });

    it("an empty length is an indefinite suspension (no end date)", async () => {
        await adminService.suspendUser(ADMIN, ID, { reason: "Harassment" });

        expect(userRepository.updateById.mock.calls[0][1].suspendedUntil).toBeNull();
        expect(suspensionRepository.create).toHaveBeenCalledWith(expect.objectContaining({ kind: "suspend", until: null, days: null }));
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ target: expect.stringContaining("indefinite") }));
    });

    it.each([[0], [-3], [1.5], ["abc"], [4000]])("refuses the length %j", async (days) => {
        await expect(adminService.suspendUser(ADMIN, ID, { reason: "Spam", days })).rejects.toMatchObject({ status: 400 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("needs a reason", async () => {
        await expect(adminService.suspendUser(ADMIN, ID, { days: 3 })).rejects.toMatchObject({ status: 400 });
    });

    it("an admin cannot suspend or restore their own account (403)", async () => {
        await expect(adminService.suspendUser(ADMIN, ADMIN._id, { reason: "Spam" })).rejects.toMatchObject({ status: 403 });
        await expect(adminService.restoreUser(ADMIN, ADMIN._id)).rejects.toMatchObject({ status: 403 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("refuses to suspend another admin, a suspended or an unknown account", async () => {
        userRepository.findById.mockResolvedValue(account({ role: "admin" }));
        await expect(adminService.suspendUser(ADMIN, ID, { reason: "Spam" })).rejects.toMatchObject({ status: 409 });
        userRepository.findById.mockResolvedValue(account({ isActive: "suspended" }));
        await expect(adminService.suspendUser(ADMIN, ID, { reason: "Spam" })).rejects.toMatchObject({ status: 409 });
        userRepository.findById.mockResolvedValue(null);
        await expect(adminService.suspendUser(ADMIN, ID, { reason: "Spam" })).rejects.toMatchObject({ status: 404 });
        await expect(adminService.suspendUser(ADMIN, "bad", { reason: "Spam" })).rejects.toMatchObject({ status: 404 });
    });

    it("restores a suspended account: fields cleared, history row with the note", async () => {
        userRepository.findById.mockResolvedValue(account({ isActive: "suspended", suspendReason: "Spam", suspendedUntil: new Date("2027-01-01") }));

        const result = await adminService.restoreUser(ADMIN, ID, { note: "Appeal accepted" });

        expect(userRepository.updateById).toHaveBeenCalledWith(ID, expect.objectContaining({ isActive: "active", suspendReason: "", suspendedUntil: null, suspendedBy: "" }));
        expect(result).toMatchObject({ status: "active", suspendedUntil: null });
        expect(suspensionRepository.create).toHaveBeenCalledWith(expect.objectContaining({ kind: "restore", reason: "Appeal accepted", actorName: "boss" }));
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "restoreUser" }));
    });

    it("an active account cannot be restored", async () => {
        await expect(adminService.restoreUser(ADMIN, ID)).rejects.toMatchObject({ status: 409 });
    });

    it("lists the moderation history and the detail carries it", async () => {
        const rows = [{ _id: "s2", kind: "restore", reason: "ok", actorName: "boss", createdAt: new Date("2026-02-01") }, { _id: "s1", kind: "suspend", reason: "Spam", days: 3, until: new Date("2026-01-04"), actorName: "boss", createdAt: new Date("2026-01-01") }];
        suspensionRepository.listByUser.mockResolvedValue(rows);
        adminRepository.findUserById.mockResolvedValue(account());
        adminRepository.listUserTrips.mockResolvedValue([]);
        adminRepository.listUserProgress.mockResolvedValue([]);
        adminRepository.findChallengesByIds.mockResolvedValue([]);
        adminRepository.challengesPerTrip.mockResolvedValue({});
        adminRepository.countUserChats.mockResolvedValue(0);
        contentRepository.listLogsByActor.mockResolvedValue([]);

        const history = await adminService.userSuspensions(ID);
        expect(history.map((row) => row.kind)).toEqual(["restore", "suspend"]);
        expect(history[1]).toMatchObject({ reason: "Spam", days: 3, actor: "boss" });
        expect((await adminService.getUser(ID)).suspensions).toHaveLength(2);
        adminRepository.findUserById.mockResolvedValue(null);
        await expect(adminService.userSuspensions(ID)).rejects.toMatchObject({ status: 404 });
    });

    it("the list and the detail first restore the accounts whose time is up", async () => {
        adminRepository.listUsers.mockResolvedValue([]);
        await adminService.listUsers();
        expect(suspensionRepository.findDue).toHaveBeenCalled();
    });

    it("bulk suspension takes the length and keeps one history row per account", async () => {
        userRepository.updateById.mockImplementation(async (id, update) => doc({ ...account({ _id: id }), ...update }));

        const result = await adminService.bulkUpdateUsers(ADMIN, { ids: [ID], status: "suspended", suspendReason: "Spam", suspendDays: 14 });

        expect(result.updated).toEqual([ID]);
        expect(suspensionRepository.create).toHaveBeenCalledWith(expect.objectContaining({ kind: "suspend", days: 14 }));
        await expect(adminService.bulkUpdateUsers(ADMIN, { ids: [ID], status: "suspended", suspendReason: "Spam", suspendDays: 0 })).rejects.toMatchObject({ status: 400 });
    });
});

describe("changeUserRole", () => {
    beforeEach(() => {
        userRepository.findById.mockResolvedValue(account());
        userRepository.updateById.mockImplementation(async (id, update) => doc(account(update)));
    });

    it("promotes an account and logs old → new", async () => {
        const saved = await adminService.changeUserRole(ADMIN, ID, "admin");

        expect(userRepository.updateById).toHaveBeenCalledWith(ID, expect.objectContaining({ role: "admin" }));
        expect(saved).toMatchObject({ id: ID, role: "admin" });
        expect(activityLogService.record).toHaveBeenCalledWith(
            expect.objectContaining({ actor: ADMIN, action: "changeRole", level: "warning", target: "@traveler: user → admin" }),
        );
    });

    it("demotes another admin", async () => {
        userRepository.findById.mockResolvedValue(account({ role: "admin" }));

        await adminService.changeUserRole(ADMIN, ID, "user");

        expect(userRepository.updateById).toHaveBeenCalledWith(ID, expect.objectContaining({ role: "user" }));
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ target: "@traveler: admin → user" }));
    });

    it("never changes your own role (no self-promotion, no self-demotion)", async () => {
        await expect(adminService.changeUserRole(ADMIN, ADMIN._id, "admin")).rejects.toMatchObject({ status: 403 });
        await expect(adminService.changeUserRole(ADMIN, ADMIN._id, "user")).rejects.toMatchObject({ status: 403 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it.each([["owner"], [""], [undefined], [null], [1], [["admin"]]])("rejects the role %j", async (role) => {
        await expect(adminService.changeUserRole(ADMIN, ID, role)).rejects.toMatchObject({ status: 400 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("rejects an unknown, malformed or deleted account", async () => {
        await expect(adminService.changeUserRole(ADMIN, "bad-id", "admin")).rejects.toMatchObject({ status: 404 });
        userRepository.findById.mockResolvedValue(null);
        await expect(adminService.changeUserRole(ADMIN, ID, "admin")).rejects.toMatchObject({ status: 404 });
        userRepository.findById.mockResolvedValue(account({ isActive: "delete" }));
        await expect(adminService.changeUserRole(ADMIN, ID, "admin")).rejects.toMatchObject({ status: 404 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("rejects a role the account already has (409, nothing logged)", async () => {
        await expect(adminService.changeUserRole(ADMIN, ID, "user")).rejects.toMatchObject({ status: 409 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
        expect(activityLogService.record).not.toHaveBeenCalled();
    });

    it("PATCH /users/:id with a role follows the same rules", async () => {
        await expect(adminService.updateUser(ADMIN, ID, { role: "user" })).rejects.toMatchObject({ status: 409 });
        userRepository.findById.mockResolvedValue(account({ isActive: "delete" }));
        await expect(adminService.updateUser(ADMIN, ID, { role: "admin" })).rejects.toMatchObject({ status: 404 });
    });
});

describe("bulkUpdateUsers", () => {
    it("validates the request", async () => {
        await expect(adminService.bulkUpdateUsers(ADMIN, { ids: [], status: "active" })).rejects.toMatchObject({ status: 400 });
        await expect(adminService.bulkUpdateUsers(ADMIN, { ids: [ID], status: "x" })).rejects.toMatchObject({ status: 400 });
        await expect(adminService.bulkUpdateUsers(ADMIN, { ids: [ID], status: "suspended" })).rejects.toMatchObject({ status: 400 });
    });

    it("updates what can change and skips the rest", async () => {
        userRepository.findById.mockImplementation(async (id) =>
            id === ID ? account() : id === OTHER ? account({ _id: OTHER, role: "admin" }) : null,
        );
        userRepository.updateById.mockResolvedValue(doc(account()));

        const result = await adminService.bulkUpdateUsers(ADMIN, {
            ids: [ID, OTHER, ADMIN._id, "bad-id"],
            status: "suspended",
            suspendReason: "Spam",
        });

        expect(result).toEqual({ updated: [ID], skipped: [OTHER, ADMIN._id, "bad-id"] });
        expect(userRepository.updateById).toHaveBeenCalledTimes(1);
    });
});

describe("updateUser image", () => {
    it("accepts an http(s) URL only", async () => {
        userRepository.findById.mockResolvedValue(account());
        userRepository.updateById.mockImplementation(async (id, update) => doc({ ...account(), ...update }));

        await expect(adminService.updateUser(ADMIN, ID, { image: "javascript:alert(1)" })).rejects.toMatchObject({ status: 400 });
        const saved = await adminService.updateUser(ADMIN, ID, { image: "https://cdn.example.com/a.jpg" });
        expect(saved.image).toBe("https://cdn.example.com/a.jpg");
    });
});

describe("createUser", () => {
    const body = { fullname: "New Person", username: "NewPerson", email: "New@Example.com", password: "password1" };
    beforeEach(() => {
        userRepository.findByEmail.mockResolvedValue(null);
        userRepository.findByUsername.mockResolvedValue(null);
        userRepository.create.mockImplementation(async (data) => doc({ _id: OTHER, ...data }));
    });

    it.each([
        [{ fullname: "" }],
        [{ username: "a b" }],
        [{ email: "nope" }],
        [{ phone: "abc" }],
        [{ role: "root" }],
        [{ password: "short" }],
    ])("rejects %j", async (change) => {
        await expect(adminService.createUser(ADMIN, { ...body, ...change })).rejects.toMatchObject({ status: 400 });
        expect(userRepository.create).not.toHaveBeenCalled();
    });

    it("rejects a username or email already in use", async () => {
        userRepository.findByEmail.mockResolvedValue(account());
        await expect(adminService.createUser(ADMIN, body)).rejects.toMatchObject({ status: 409, body: { field: "email" } });
        userRepository.findByEmail.mockResolvedValue(null);
        userRepository.findByUsername.mockResolvedValue(account());
        await expect(adminService.createUser(ADMIN, body)).rejects.toMatchObject({ status: 409, body: { field: "username" } });
    });

    it("creates an active account with a hashed password", async () => {
        const created = await adminService.createUser(ADMIN, body);

        const data = userRepository.create.mock.calls[0][0];
        expect(data).toMatchObject({ username: "newperson", email: "new@example.com", isActive: "active", role: "user" });
        expect(data.password).not.toBe("password1");
        expect(created).toMatchObject({ username: "newperson", status: "active" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "createUser" }));
    });
});

describe("getTrip", () => {
    it("returns the trip with its days, creation date and phase", async () => {
        const start = new Date(Date.now() - 5 * 86_400_000);
        const end = new Date(Date.now() - 3 * 86_400_000);
        adminRepository.findTripById.mockResolvedValue({ _id: { toString: () => OTHER, getTimestamp: () => new Date("2026-01-01") }, userId: ID, nameTrip: "Đà Lạt", startDate: start, endDate: end });
        adminRepository.findUsersByIds.mockResolvedValue([{ _id: ID, fullname: "Traveler" }]);
        adminRepository.challengesPerTrip.mockResolvedValue(new Map());
        adminRepository.listTripDays.mockResolvedValue([{ _id: OTHER, day: 1, title: "Ngày 1", transportCost: 10, foodCost: 20 }]);

        const trip = await adminService.getTrip(OTHER);

        expect(trip).toMatchObject({ nameTrip: "Đà Lạt", owner: "Traveler", phase: "completed", ownerId: ID, createdAt: "2026-01-01T00:00:00.000Z" });
        expect(trip.plan).toEqual([expect.objectContaining({ day: 1, cost: 30 })]);
    });

    it("rejects an unknown trip", async () => {
        await expect(adminService.getTrip("bad")).rejects.toMatchObject({ status: 404 });
        adminRepository.findTripById.mockResolvedValue(null);
        await expect(adminService.getTrip(OTHER)).rejects.toMatchObject({ status: 404 });
    });
});

describe("deleteChallenge", () => {
    it("removes the challenge and logs it", async () => {
        adminRepository.deleteChallenge.mockResolvedValue({ _id: OTHER, nameLocation: "Hồ Gươm" });

        await expect(adminService.deleteChallenge(ADMIN, OTHER)).resolves.toEqual({ message: "Delete challenge successfully" });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "updateChallenge", level: "warning" }));
    });

    it("rejects an unknown challenge", async () => {
        await expect(adminService.deleteChallenge(ADMIN, "bad")).rejects.toMatchObject({ status: 404 });
        adminRepository.deleteChallenge.mockResolvedValue(null);
        await expect(adminService.deleteChallenge(ADMIN, OTHER)).rejects.toMatchObject({ status: 404 });
    });
});

describe("roles", () => {
    it("counts the members of each role and lists the permissions", async () => {
        adminRepository.countUsersByRole.mockResolvedValue([{ _id: "admin", members: 2 }, { _id: null, members: 5 }]);

        const result = await adminService.roles();

        expect(result.roles).toEqual(["user", "admin"]);
        expect(result.members).toEqual({ user: 5, admin: 2 });
        expect(result.permissions.find((row) => row.permission === "moderate").roles).toEqual(["admin"]);
    });
});
