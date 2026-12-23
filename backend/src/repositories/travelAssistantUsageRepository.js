import TravelAssistantUsage from "../models/TravelAssistantUsage.js";

const record = (data) => TravelAssistantUsage.create(data);

// The times of the latest `limit` answered requests of one person since `since`, newest first. When that many come
// back the quota is used up, and the last one is the request whose age frees the next slot.
const latestOkSince = async (userId, since, limit) => {
    const rows = await TravelAssistantUsage.find({ userId: { $eq: userId }, status: "ok", createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

// ---- admin panel: totals only ------------------------------------------------------------------

// { _id: status, count, latency (sum of the latencies of the rows that have one), timed (how many have one) }
const countByStatus = (from, to) =>
    TravelAssistantUsage.aggregate([
        { $match: between(from, to) },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 },
                latency: { $sum: { $ifNull: ["$latencyMs", 0] } },
                timed: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$latencyMs", null] }, null] }, 1, 0] } },
            },
        },
    ]);

// requests per UTC day and status: { _id: { day: "YYYY-MM-DD", status }, count }
const countByDay = (from, to) =>
    TravelAssistantUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);

// why requests did not end well: { _id: code, count }, the most frequent first
const countFailures = (from, to) =>
    TravelAssistantUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);

// the people who asked the most: { _id: userId, requests }
const topUsers = (from, to, limit = 5) =>
    TravelAssistantUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: "$userId", requests: { $sum: 1 } } },
        { $sort: { requests: -1, _id: 1 } },
        { $limit: limit },
    ]);

const distinctUsers = (from, to) => TravelAssistantUsage.distinct("userId", between(from, to));

export default { record, latestOkSince, countByStatus, countByDay, countFailures, topUsers, distinctUsers };
