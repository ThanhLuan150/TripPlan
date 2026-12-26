import CulturalSettings, { CULTURAL_SETTINGS_KEY } from "../models/CulturalSettings.js";
import CulturalUsage from "../models/CulturalUsage.js";
import CulturalSource from "../models/CulturalSource.js";

// AI-012: settings, usage and the approved sources.

const getSettings = () => CulturalSettings.findOne({ key: CULTURAL_SETTINGS_KEY }).lean();
const saveSettings = (update) =>
    CulturalSettings.findOneAndUpdate({ key: CULTURAL_SETTINGS_KEY }, { $set: { ...update, updatedAt: new Date() } }, { new: true, upsert: true }).lean();

const recordUsage = (data) => CulturalUsage.create(data);
// times of the latest `limit` requests that count against the quota, newest first
const latestCountedSince = async (userId, since, limit) => {
    const rows = await CulturalUsage.find({ userId: { $eq: userId }, status: { $in: ["ok", "blocked"] }, createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });
const countUsage = (from, to) =>
    CulturalUsage.aggregate([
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
    CulturalUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);
const countFailures = (from, to) =>
    CulturalUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);
const distinctUsers = (from, to) => CulturalUsage.distinct("userId", between(from, to));

const listSources = () => CulturalSource.find({}).sort({ createdAt: -1 }).lean();
// approved information that applies to a country (its own and the worldwide ones)
const findActiveSources = (countryCode) => CulturalSource.find({ status: "active", countryCode: { $in: [countryCode, ""] } }).lean();
const findSource = (id) => CulturalSource.findById(id).lean();
const createSource = async (data) => (await CulturalSource.create(data)).toObject();
const updateSource = (id, data) => CulturalSource.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true }).lean();
const removeSource = (id) => CulturalSource.deleteOne({ _id: { $eq: id } });

export default {
    getSettings, saveSettings, recordUsage, latestCountedSince, countUsage, countByDay, countFailures, distinctUsers,
    listSources, findActiveSources, findSource, createSource, updateSource, removeSource,
};
