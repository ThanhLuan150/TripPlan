import AccessibilitySettings, { ACCESSIBILITY_SETTINGS_KEY } from "../models/AccessibilitySettings.js";
import AccessibilityUsage from "../models/AccessibilityUsage.js";
import AccessibilityCategory from "../models/AccessibilityCategory.js";
import AccessibilitySource from "../models/AccessibilitySource.js";

// AI-011: what the admin panel manages: settings, usage, categories and verified sources.

const getSettings = () => AccessibilitySettings.findOne({ key: ACCESSIBILITY_SETTINGS_KEY }).lean();
const saveSettings = (update) =>
    AccessibilitySettings.findOneAndUpdate(
        { key: ACCESSIBILITY_SETTINGS_KEY },
        { $set: { ...update, updatedAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

const recordUsage = (data) => AccessibilityUsage.create(data);

// times of the latest `limit` requests that count against the quota, newest first
const latestCountedSince = async (userId, since, limit) => {
    const rows = await AccessibilityUsage.find({ userId: { $eq: userId }, status: { $in: ["ok", "blocked"] }, createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

const countUsage = (from, to) =>
    AccessibilityUsage.aggregate([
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
    AccessibilityUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);
const countFailures = (from, to) =>
    AccessibilityUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);
const distinctUsers = (from, to) => AccessibilityUsage.distinct("userId", between(from, to));

const listCategories = () => AccessibilityCategory.find({}).lean();
const saveCategory = (key, data) =>
    AccessibilityCategory.findOneAndUpdate({ key: { $eq: key } }, { $set: data }, { new: true, upsert: true }).lean();
const removeCategory = (key) => AccessibilityCategory.deleteOne({ key: { $eq: key } });

const listSources = () => AccessibilitySource.find({}).sort({ createdAt: -1 }).lean();
const findSource = (id) => AccessibilitySource.findById(id).lean();
const createSource = async (data) => (await AccessibilitySource.create(data)).toObject();
const updateSource = (id, data) => AccessibilitySource.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
const removeSource = (id) => AccessibilitySource.deleteOne({ _id: { $eq: id } });

export default {
    getSettings, saveSettings, recordUsage, latestCountedSince, countUsage, countByDay, countFailures, distinctUsers,
    listCategories, saveCategory, removeCategory, listSources, findSource, createSource, updateSource, removeSource,
};
