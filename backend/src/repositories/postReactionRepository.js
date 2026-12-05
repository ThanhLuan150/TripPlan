import PostLike from "../models/PostLike.js";

// { tripId: { like: 3, love: 1 } } for a page of trips, in one query (rows saved before types existed count as "like").
const statsByTrips = async (tripIds) => {
    if (tripIds.length === 0) {
        return {};
    }
    const rows = await PostLike.aggregate([
        { $match: { tripId: { $in: tripIds } } },
        { $group: { _id: { tripId: "$tripId", type: { $ifNull: ["$type", "like"] } }, count: { $sum: 1 } } },
    ]);
    const stats = {};
    for (const row of rows) {
        const key = String(row._id.tripId);
        stats[key] = { ...stats[key], [row._id.type]: row.count };
    }
    return stats;
};

// { tripId: "love" } what the user reacted with on these trips.
const typesByUser = async (userId, tripIds) => {
    if (tripIds.length === 0) {
        return {};
    }
    const rows = await PostLike.find({ userId, tripId: { $in: tripIds } }).select("tripId type").lean();
    return Object.fromEntries(rows.map((row) => [String(row.tripId), row.type ?? "like"]));
};

// Who reacted to a post, newest first, optionally only with one type (rows without a type are likes).
const filterOf = (tripId, type) => ({ tripId, ...(type === "like" ? { type: { $in: ["like", null] } } : type ? { type } : {}) });

const listByTrip = async (tripId, type, skip, limit) =>
    (await PostLike.find(filterOf(tripId, type)).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).select("userId type").lean()).map((row) => ({
        userId: row.userId,
        type: row.type ?? "like",
    }));

const countByTripAndType = (tripId, type) => PostLike.countDocuments(filterOf(tripId, type));

export default { statsByTrips, typesByUser, listByTrip, countByTripAndType };
