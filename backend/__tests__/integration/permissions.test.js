// ADMIN-002: HTTP-level tests of "Manage permissions": who may read / change
// them, what cannot be changed, the confirmation for big changes, and that the
// routes really refuse a role whose permission was taken away.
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
    default: { findById: vi.fn(), updateById: vi.fn() },
}));
vi.mock("../../src/repositories/adminRepository.js", () => ({
    default: { countUsersByRole: vi.fn() },
}));
vi.mock("../../src/services/chatService.js", () => ({ default: { listChats: vi.fn(async () => []) } }));
vi.mock("../../src/services/tripService.js", () => ({ default: { listTrips: vi.fn(async () => []) } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: adminRepository } = await import("../../src/repositories/adminRepository.js");
const { default: permissionRepository } = await import("../../src/repositories/permissionRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER_ID = "64b000000000000000000001";
const ADMIN_ID = "64b0000000000000000000a1";

const account = (id, role) => ({
    _id: id,
    username: role,
    isActive: "active",
    role,
    refreshToken: generateRefreshToken({ _id: id }),
});
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const asUser = () => auth(USER_ID);
const asAdmin = () => auth(ADMIN_ID);

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    userRepository.findById.mockImplementation(async (id) =>
        String(id) === ADMIN_ID ? account(ADMIN_ID, "admin") : account(USER_ID, "user"),
    );
    adminRepository.countUsersByRole.mockResolvedValue([{ _id: "user", members: 12 }, { _id: "admin", members: 2 }]);
    permissionRepository.getDenied.mockResolvedValue([]);
    permissionRepository.setDenied.mockResolvedValue({});
});

describe("GET /admin/roles (the permissions of every role)", () => {
    it("needs a token", async () => {
        await request(app).get("/admin/roles").expect(401);
    });

    it("is forbidden for a normal user", async () => {
        await request(app).get("/admin/roles").set("Authorization", asUser()).expect(403, { message: "Permission denied" });
        await request(app).get("/admin/roles/user/permissions").set("Authorization", asUser()).expect(403);
    });

    it("lists the permissions with their roles and whether they can be changed", async () => {
        const res = await request(app).get("/admin/roles").set("Authorization", asAdmin()).expect(200);

        expect(res.body.members).toEqual({ user: 12, admin: 2 });
        expect(res.body.permissions).toHaveLength(10);
        expect(res.body.permissions.find((p) => p.permission === "chatAi")).toEqual({ permission: "chatAi", editable: true, roles: ["user", "admin"] });
        expect(res.body.permissions.find((p) => p.permission === "manageContent")).toEqual({ permission: "manageContent", editable: false, roles: ["admin"] });
    });

    it("shows a permission already taken away from users", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);

        const res = await request(app).get("/admin/roles").set("Authorization", asAdmin()).expect(200);
        expect(res.body.permissions.find((p) => p.permission === "chatAi").roles).toEqual(["admin"]);
    });

    it("shows the permissions of one role", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);

        const res = await request(app).get("/admin/roles/user/permissions").set("Authorization", asAdmin()).expect(200);
        expect(res.body).toMatchObject({ role: "user", members: 12 });
        expect(res.body.permissions.find((p) => p.permission === "chatAi")).toEqual({ permission: "chatAi", editable: true, allowed: false });
        expect(res.body.permissions.find((p) => p.permission === "planTrips").allowed).toBe(true);
        expect(res.body.permissions.find((p) => p.permission === "manageSettings").allowed).toBe(false);
    });

    it("answers 404 for an unknown role", async () => {
        await request(app).get("/admin/roles/root/permissions").set("Authorization", asAdmin()).expect(404, { message: "Role not found" });
    });
});

describe("PUT /admin/roles/:role/permissions", () => {
    const ALL_USER = ["planTrips", "chatAi", "completeChallenges", "viewRanking", "deleteOwnAccount"];
    const put = (role, body, token = asAdmin()) => request(app).put(`/admin/roles/${role}/permissions`).set("Authorization", token).send(body);

    it("needs a token", async () => {
        await request(app).put("/admin/roles/user/permissions").send({ permissions: [] }).expect(401);
    });

    it("is refused for a normal user, and nothing is saved", async () => {
        await put("user", { permissions: ALL_USER.filter((p) => p !== "chatAi"), confirm: true }, asUser()).expect(403, { message: "Permission denied" });
        await put("user", { permissions: [...ALL_USER, "manageSettings"], confirm: true }, asUser()).expect(403);

        expect(permissionRepository.setDenied).not.toHaveBeenCalled();
        expect(activityLogService.record).not.toHaveBeenCalled();
    });

    it("takes a permission away after confirmation and logs it", async () => {
        // the answer is read back from what was saved
        permissionRepository.setDenied.mockImplementation(async (role, denied) => permissionRepository.getDenied.mockResolvedValue(denied));
        const res = await put("user", { permissions: ALL_USER.filter((p) => p !== "chatAi"), confirm: true }).expect(200);

        expect(permissionRepository.setDenied).toHaveBeenCalledWith("user", ["chatAi"], ADMIN_ID);
        expect(res.body.permissions.find((p) => p.permission === "chatAi").allowed).toBe(false);
        expect(activityLogService.record).toHaveBeenCalledWith(
            expect.objectContaining({ action: "updatePermissions", target: "user: -chatAi", level: "warning" }),
        );
    });

    it("warns first: without confirm a change that takes rights from members answers 409 with its impact", async () => {
        const res = await put("user", { permissions: ALL_USER.filter((p) => p !== "planTrips" && p !== "chatAi") }).expect(409);

        expect(res.body.code).toBe("CONFIRMATION_REQUIRED");
        expect(res.body.impact).toEqual({ role: "user", members: 12, removed: ["planTrips", "chatAi"] });
        expect(permissionRepository.setDenied).not.toHaveBeenCalled();
    });

    it("gives a permission back without any warning", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);

        await put("user", { permissions: ALL_USER }).expect(200);

        expect(permissionRepository.setDenied).toHaveBeenCalledWith("user", [], ADMIN_ID);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ target: "user: +chatAi", level: "info" }));
    });

    it("refuses to grant an admin-only permission to users", async () => {
        const res = await put("user", { permissions: [...ALL_USER, "manageSettings"], confirm: true }).expect(403);
        expect(res.body.message).toMatch(/manageSettings/);
    });

    it("refuses to remove a permission that is fixed", async () => {
        await put("user", { permissions: ALL_USER.filter((p) => p !== "viewRanking"), confirm: true }).expect(403);
        expect(permissionRepository.setDenied).not.toHaveBeenCalled();
    });

    it("never changes the admin role (no lock-out)", async () => {
        await put("admin", { permissions: [], confirm: true }).expect(403, { message: "The admin role always keeps every permission" });
        expect(permissionRepository.setDenied).not.toHaveBeenCalled();
    });

    it("answers 400 for a bad body and 404 for an unknown role", async () => {
        await put("user", {}).expect(400);
        await put("user", { permissions: "chatAi" }).expect(400);
        await put("user", { permissions: ["fly"] }).expect(400);
        await put("root", { permissions: [] }).expect(404);
    });

    it("answers 409 when nothing would change", async () => {
        await put("user", { permissions: ALL_USER }).expect(409, { message: "The role already has these permissions" });
    });
});

describe("the routes enforce the permission on the backend", () => {
    const SEND = { message: "hi" };

    it("a user whose AI chat permission was taken away gets 403 from /chat, not only a hidden button", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);

        await request(app).get("/chat").set("Authorization", asUser()).expect(403, { message: "Permission denied" });
        await request(app).post("/chat").set("Authorization", asUser()).send(SEND).expect(403);
    });

    it("the same goes for trip planning and challenges", async () => {
        permissionRepository.getDenied.mockResolvedValue(["planTrips", "completeChallenges"]);

        await request(app).get("/trip-plan/get-trip").set("Authorization", asUser()).expect(403);
        await request(app).post("/challenge/checkProgress").set("Authorization", asUser()).send({}).expect(403);
    });

    it("only that permission is blocked: other routes still work", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);

        const res = await request(app).get("/trip-plan/get-trip").set("Authorization", asUser());
        expect(res.status).toBe(200);
    });

    it("admins always pass, even if the permission is off for users", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi", "planTrips", "completeChallenges"]);

        const res = await request(app).get("/chat").set("Authorization", asAdmin());
        expect(res.status).toBe(200);
        expect(permissionRepository.getDenied).not.toHaveBeenCalled();
    });

    it("is read at every request: giving it back works at once", async () => {
        permissionRepository.getDenied.mockResolvedValueOnce(["chatAi"]).mockResolvedValue([]);

        await request(app).get("/chat").set("Authorization", asUser()).expect(403);
        const res = await request(app).get("/chat").set("Authorization", asUser());
        expect(res.status).toBe(200);
    });
});
