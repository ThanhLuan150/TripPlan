import LanguageCoachSettings, { LANGUAGE_COACH_SETTINGS_KEY } from "../models/LanguageCoachSettings.js";
import LanguageCoachUsage from "../models/LanguageCoachUsage.js";

// AI-013: settings and usage of the coach.

const getSettings = () => LanguageCoachSettings.findOne({ key: LANGUAGE_COACH_SETTINGS_KEY }).lean();
const saveSettings = (update) =>
    LanguageCoachSettings.findOneAndUpdate({ key: LANGUAGE_COACH_SETTINGS_KEY }, { $set: { ...update, updatedAt: new Date() } }, { new: true, upsert: true }).lean();

const recordUsage = (data) => LanguageCoachUsage.create(data);
// times of the latest `limit` requests that count against the quota, newest first
const latestCountedSince = async (userId, since, limit) => {
    const rows = await LanguageCoachUsage.find({ userId: { $eq: userId }, status: { $in: ["ok", "blocked"] }, createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });
const countUsage = (from, to) =>
    LanguageCoachUsage.aggregate([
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
    LanguageCoachUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);
const countFailures = (from, to) =>
    LanguageCoachUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);
const distinctUsers = (from, to) => LanguageCoachUsage.distinct("userId", between(from, to));

export default { getSettings, saveSettings, recordUsage, latestCountedSince, countUsage, countByDay, countFailures, distinctUsers };
