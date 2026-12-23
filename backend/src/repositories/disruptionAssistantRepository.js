import DisruptionAssistantSettings, { DISRUPTION_ASSISTANT_KEY } from "../models/DisruptionAssistantSettings.js";
import DisruptionAssistantUsage from "../models/DisruptionAssistantUsage.js";

// AI-009: the settings document and the per-request usage log of the disruption assistant.

const getSettings = () => DisruptionAssistantSettings.findOne({ key: DISRUPTION_ASSISTANT_KEY }).lean();

const saveSettings = (update) =>
    DisruptionAssistantSettings.findOneAndUpdate(
        { key: DISRUPTION_ASSISTANT_KEY },
        { $set: { ...update, updatedAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

const recordUsage = (data) => DisruptionAssistantUsage.create(data);

// times of the latest `limit` answered requests of one person since `since`, newest first
const latestOkSince = async (userId, since, limit) => {
    const rows = await DisruptionAssistantUsage.find({ userId: { $eq: userId }, status: "ok", createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

// { _id: { kind, status }, count, latency, timed }
const countUsage = (from, to) =>
    DisruptionAssistantUsage.aggregate([
        { $match: between(from, to) },
        {
            $group: {
                _id: { kind: "$kind", status: "$status" },
                count: { $sum: 1 },
                latency: { $sum: { $ifNull: ["$latencyMs", 0] } },
                timed: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$latencyMs", null] }, null] }, 1, 0] } },
            },
        },
    ]);

const countByDay = (from, to) =>
    DisruptionAssistantUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);

const countFailures = (from, to) =>
    DisruptionAssistantUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);

const distinctUsers = (from, to) => DisruptionAssistantUsage.distinct("userId", between(from, to));

export default { getSettings, saveSettings, recordUsage, latestOkSince, countUsage, countByDay, countFailures, distinctUsers };
