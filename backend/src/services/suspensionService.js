import HttpError from "../utils/HttpError.js";
import userRepository from "../repositories/userRepository.js";
import suspensionRepository from "../repositories/suspensionRepository.js";
import activityLogService from "./activityLogService.js";

// Account suspension (ADMIN-006). A suspended account keeps all of its data and content; it just cannot sign in
// or call the API until an admin restores it or its end date passes (temporary suspension).
// Fields on the User: isActive = "suspended", suspendReason, suspendedAt, suspendedUntil (empty = indefinite),
// suspendedBy. Every change also adds a row to the UserSuspension history.

export const MAX_DAYS = 3650;
const DAY_MS = 86_400_000;

// `days` of a request: empty / null / "indefinite" = no end, otherwise a whole number of days (1..3650).
export const parseDays = (days) => {
    if (days === undefined || days === null || days === "" || days === "indefinite") {
        return null;
    }
    const value = Number(days);
    if (!Number.isInteger(value) || value < 1 || value > MAX_DAYS) {
        throw new HttpError(400, `Suspension length must be between 1 and ${MAX_DAYS} days, or empty for an indefinite suspension`);
    }
    return value;
};

export const parseReason = (reason) => {
    const text = String(reason ?? "").trim();
    if (text.length < 3) {
        throw new HttpError(400, "A reason is required to suspend an account");
    }
    return text.slice(0, 500);
};

// The User fields of a suspension (the sessions end now).
export const suspensionUpdate = (actor, { reason, days }, now = new Date()) => ({
    isActive: "suspended",
    suspendReason: parseReason(reason),
    suspendedAt: now,
    suspendedUntil: days ? new Date(now.getTime() + days * DAY_MS) : null,
    suspendedBy: actor?.fullname || actor?.username || "",
    refreshToken: "",
});

// The User fields once the suspension is over.
export const clearedUpdate = () => ({ suspendReason: "", suspendedAt: null, suspendedUntil: null, suspendedBy: "" });

const record = (user, kind, { actor, reason = "", until = null, days = null }) =>
    suspensionRepository.create({
        userId: user._id,
        kind,
        reason,
        until,
        days,
        actorId: actor?._id,
        actorName: actor ? actor.fullname || actor.username || "" : "system",
    });

const recordSuspend = (actor, user, update, days) => record(user, "suspend", { actor, reason: update.suspendReason, until: update.suspendedUntil, days });

const recordRestore = (actor, user, note = "") => record(user, "restore", { actor, reason: String(note ?? "").trim().slice(0, 500) });

const isOver = (user, now = new Date()) =>
    user?.isActive === "suspended" && !!user.suspendedUntil && new Date(user.suspendedUntil).getTime() <= now.getTime();

// Ends one suspension whose date has passed: back to "active", with a history row and a log entry.
const expire = async (user) => {
    const restored = await userRepository.updateById(user._id, { isActive: "active", ...clearedUpdate(), updatedAt: new Date() });
    await record(user, "expire", { actor: null, reason: user.suspendReason || "" });
    await activityLogService.record({ actor: null, actorName: "system", action: "expireSuspension", target: `@${user.username}` });
    return restored;
};

// Used on every sign-in / request of a suspended account: when its time is up the account is restored right
// away (no need to wait for the background job). Answers the account as it is now.
const expireIfDue = async (user) => (isOver(user) ? (await expire(user)) ?? user : user);

// Background job and admin list: restores every account whose suspension ended. Answers how many.
const expireDue = async (now = new Date()) => {
    const due = await suspensionRepository.findDue(now);
    let count = 0;
    for (const user of due) {
        await expire(user);
        count += 1;
    }
    return count;
};

const toEntry = (row) => ({
    id: String(row._id),
    kind: row.kind,
    reason: row.reason || "",
    until: row.until ?? null,
    days: row.days ?? null,
    actor: row.actorName || "",
    at: row.createdAt,
});

const history = async (userId) => (await suspensionRepository.listByUser(userId)).map(toEntry);

// What a suspended user is told (login answer and 403 of every request).
const notice = (user) => ({
    code: "ACCOUNT_SUSPENDED",
    reason: user.suspendReason || "",
    until: user.suspendedUntil ?? null,
    suspendedAt: user.suspendedAt ?? null,
});

export default { parseDays, parseReason, suspensionUpdate, clearedUpdate, recordSuspend, recordRestore, isOver, expire, expireIfDue, expireDue, history, notice };
