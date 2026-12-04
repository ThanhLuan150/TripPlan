import { ROLES } from "../models/User.js";
import adminRepository from "../repositories/adminRepository.js";
import permissionRepository from "../repositories/permissionRepository.js";
import activityLogService from "./activityLogService.js";
import HttpError from "../utils/HttpError.js";

// What each role may do. Roles are fixed (User.role: "user" | "admin") and the
// routes keep their `requireRole`. On top of that, the permissions marked
// `editable` can be switched off for the "user" role by an admin; the routes
// that use them go through `requirePermission`. Everything else is fixed:
// nobody can grant an admin-only permission to users, and "admin" always keeps
// every permission (no lock-out).
export const PERMISSIONS = [
    { permission: "planTrips", roles: ["user", "admin"], editable: true },
    { permission: "chatAi", roles: ["user", "admin"], editable: true },
    { permission: "completeChallenges", roles: ["user", "admin"], editable: true },
    { permission: "viewRanking", roles: ["user", "admin"], editable: false },
    { permission: "deleteOwnAccount", roles: ["user", "admin"], editable: false },
    { permission: "deleteAnyAccount", roles: ["admin"], editable: false },
    { permission: "manageContent", roles: ["admin"], editable: false },
    { permission: "moderate", roles: ["admin"], editable: false },
    { permission: "viewReports", roles: ["admin"], editable: false },
    { permission: "manageSettings", roles: ["admin"], editable: false },
];

const NAMES = PERMISSIONS.map((item) => item.permission);

// the matrix as it applies now: defaults minus what was taken away from "user"
const effective = async () => {
    const denied = new Set(await permissionRepository.getDenied("user"));
    return PERMISSIONS.map(({ permission, roles, editable }) => ({
        permission,
        editable,
        roles: editable && denied.has(permission) ? roles.filter((role) => role !== "user") : roles,
    }));
};

const permissionsOf = (matrix, role) => matrix.filter((item) => item.roles.includes(role)).map((item) => item.permission);

const countMembers = async (role) => {
    const rows = await adminRepository.countUsersByRole();
    return rows.find((row) => (row._id || "user") === role)?.members ?? 0;
};

// Is the signed-in user allowed to do this? Read from the database on every
// call, so a change applies at once. Admins always are.
const can = async (user, permission) => {
    const role = user?.role || "user";
    if (role === "admin") {
        return true;
    }
    const item = (await effective()).find((entry) => entry.permission === permission);
    return Boolean(item?.roles.includes(role));
};

// One role: { role, members, permissions: [{ permission, editable, allowed }] }
const ofRole = async (role) => {
    if (!ROLES.includes(role)) {
        throw new HttpError(404, "Role not found");
    }
    const matrix = await effective();
    return {
        role,
        members: await countMembers(role),
        permissions: matrix.map(({ permission, editable, roles }) => ({ permission, editable, allowed: roles.includes(role) })),
    };
};

// Set the permissions of a role. Admin only (checked here again, not only by the
// route), and the admin role itself is never changed. Taking a permission away
// from a role that has members needs `confirm: true`: otherwise 409 with the impact.
const update = async (actor, role, permissions, { confirm = false } = {}) => {
    if (actor?.role !== "admin") {
        throw new HttpError(403, "Permission denied");
    }
    if (!ROLES.includes(role)) {
        throw new HttpError(404, "Role not found");
    }
    if (role === "admin") {
        throw new HttpError(403, "The admin role always keeps every permission");
    }
    if (!Array.isArray(permissions) || permissions.some((name) => !NAMES.includes(name))) {
        throw new HttpError(400, `permissions must be a list of: ${NAMES.join(", ")}`);
    }

    const matrix = await effective();
    const current = permissionsOf(matrix, role);
    const wanted = NAMES.filter((name) => permissions.includes(name));
    const added = wanted.filter((name) => !current.includes(name));
    const removed = current.filter((name) => !wanted.includes(name));
    if (added.length + removed.length === 0) {
        throw new HttpError(409, "The role already has these permissions");
    }
    const locked = [...added, ...removed].filter((name) => !PERMISSIONS.find((item) => item.permission === name).editable);
    if (locked.length) {
        throw new HttpError(403, `These permissions cannot be changed: ${locked.join(", ")}`);
    }

    const members = await countMembers(role);
    if (removed.length && members > 0 && confirm !== true) {
        throw new HttpError(409, "Confirmation required: this change affects existing accounts", {
            code: "CONFIRMATION_REQUIRED",
            impact: { role, members, removed },
        });
    }

    const editable = PERMISSIONS.filter((item) => item.editable).map((item) => item.permission);
    await permissionRepository.setDenied(role, editable.filter((name) => !wanted.includes(name)), actor._id);
    const change = [...removed.map((name) => `-${name}`), ...added.map((name) => `+${name}`)].join(" ");
    await activityLogService.record({ actor, action: "updatePermissions", target: `${role}: ${change}`, level: removed.length ? "warning" : "info" });
    return ofRole(role);
};

export default { PERMISSIONS, effective, can, ofRole, update };
