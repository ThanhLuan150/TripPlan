import FoodIntelligenceSettings, { FOOD_SETTINGS_KEY } from "../models/FoodIntelligenceSettings.js";
import FoodIntelligenceUsage from "../models/FoodIntelligenceUsage.js";

// AI-010: the settings document and the per-request usage log.

const getSettings = () => FoodIntelligenceSettings.findOne({ key: FOOD_SETTINGS_KEY }).lean();

const saveSettings = (update) =>
    FoodIntelligenceSettings.findOneAndUpdate(
        { key: FOOD_SETTINGS_KEY },
        { $set: { ...update, updatedAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

const recordUsage = (data) => FoodIntelligenceUsage.create(data);

// times of the latest `limit` requests that used the provider, newest first
const latestCountedSince = async (userId, since, limit) => {
    const rows = await FoodIntelligenceUsage.find({ userId: { $eq: userId }, status: { $in: ["ok", "unreadable"] }, createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

// { _id: { kind, status }, count, latency, timed }
const countUsage = (from, to) =>
    FoodIntelligenceUsage.aggregate([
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
    FoodIntelligenceUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);

const countFailures = (from, to) =>
    FoodIntelligenceUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked", "unreadable"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);

const distinctUsers = (from, to) => FoodIntelligenceUsage.distinct("userId", between(from, to));

export default { getSettings, saveSettings, recordUsage, latestCountedSince, countUsage, countByDay, countFailures, distinctUsers };
