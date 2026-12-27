import LandmarkSettings, { LANDMARK_SETTINGS_KEY } from "../models/LandmarkSettings.js";
import LandmarkUsage from "../models/LandmarkUsage.js";
import LandmarkSource from "../models/LandmarkSource.js";

// AI-014: the settings document and the per-request usage log.

const getSettings = () => LandmarkSettings.findOne({ key: LANDMARK_SETTINGS_KEY }).lean();

const saveSettings = (update) =>
    LandmarkSettings.findOneAndUpdate(
        { key: LANDMARK_SETTINGS_KEY },
        { $set: { ...update, updatedAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

const recordUsage = (data) => LandmarkUsage.create(data);

// times of the latest `limit` requests that used the provider, newest first
const latestCountedSince = async (userId, since, limit) => {
    const rows = await LandmarkUsage.find({ userId: { $eq: userId }, status: { $in: ["ok", "unknown"] }, createdAt: { $gte: since } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select("createdAt")
        .lean();
    return rows.map((row) => row.createdAt);
};

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

// { _id: { kind, status }, count, latency, timed }
const countUsage = (from, to) =>
    LandmarkUsage.aggregate([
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
    LandmarkUsage.aggregate([
        { $match: between(from, to) },
        { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, status: "$status" }, count: { $sum: 1 } } },
    ]);

const countFailures = (from, to) =>
    LandmarkUsage.aggregate([
        { $match: { ...between(from, to), status: { $in: ["failed", "blocked", "unknown"] } } },
        { $group: { _id: { $ifNull: ["$code", "UNKNOWN"] }, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
    ]);

const distinctUsers = (from, to) => LandmarkUsage.distinct("userId", between(from, to));

// the latest failed requests, without who made them
const listRecentFailures = (limit) =>
    LandmarkUsage.find({ status: { $in: ["failed", "blocked"] } }).sort({ createdAt: -1 }).limit(limit).select("-_id kind status code latencyMs createdAt").lean();

const listSources = () => LandmarkSource.find().sort({ createdAt: -1 }).lean();
const findActiveSources = () => LandmarkSource.find({ status: "active" }).lean();
const findSource = (id) => LandmarkSource.findOne({ _id: { $eq: id } }).lean();
const createSource = async (data) => (await LandmarkSource.create(data)).toObject();
const updateSource = (id, data) => LandmarkSource.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true }).lean();
const removeSource = (id) => LandmarkSource.deleteOne({ _id: { $eq: id } });

export default {
    getSettings, saveSettings, recordUsage, latestCountedSince, countUsage, countByDay, countFailures, distinctUsers,
    listRecentFailures, listSources, findActiveSources, findSource, createSource, updateSource, removeSource,
};
