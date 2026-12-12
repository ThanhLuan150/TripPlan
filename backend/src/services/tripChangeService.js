import mongoose from "mongoose";
import tripChangeRepository from "../repositories/tripChangeRepository.js";
import userRepository from "../repositories/userRepository.js";

// Change history of a trip (TRIP-001): who did what, what changed and when. Written AFTER an action
// succeeded; a failure here is logged and swallowed, history must never make an edit fail.

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;

const toInt = (value, fallback, min, max) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

const record = async ({ tripId, actor, actorRole = "owner", action, summary = "" }) => {
    try {
        await tripChangeRepository.create({
            tripId,
            actorId: actor?._id,
            actorRole,
            action,
            summary: String(summary ?? "").slice(0, 300),
        });
        return true;
    } catch (err) {
        console.error(`[trip-history] ${err?.message ?? err}`);
        return false;
    }
};

// ?page &limit (max 50): newest first, with the actor's current name and photo
const list = async (trip, query = {}) => {
    const page = toInt(query.page, 1, 1, 100000);
    const limit = toInt(query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const [rows, total] = await Promise.all([
        tripChangeRepository.listByTrip(trip._id, (page - 1) * limit, limit),
        tripChangeRepository.countByTrip(trip._id),
    ]);
    const ids = [...new Set(rows.map((row) => row.actorId).filter((id) => id && mongoose.isValidObjectId(id)).map(String))];
    const users = ids.length ? await userRepository.findCardsByIds(ids) : [];
    const byId = new Map(users.map((user) => [String(user._id), { id: String(user._id), fullname: user.fullname || user.username, username: user.username, image: user.image ?? "" }]));
    return {
        message: "Get trip history successfully",
        items: rows.map((row) => ({
            id: String(row._id),
            action: row.action,
            summary: row.summary ?? "",
            actorRole: row.actorRole ?? "owner",
            actor: row.actorId ? (byId.get(String(row.actorId)) ?? null) : null,
            createdAt: row.createdAt,
        })),
        page,
        limit,
        total,
    };
};

export default { record, list };
