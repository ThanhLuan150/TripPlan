import WeatherCache from "../models/WeatherCache.js";

// An entry that has expired counts as missing, whether or not MongoDB removed it yet.
const findFresh = (key, now = new Date()) => WeatherCache.findOne({ key: { $eq: key }, expiresAt: { $gt: now } }).lean();

const save = (key, kind, data, expiresAt, fetchedAt = new Date()) =>
    WeatherCache.findOneAndUpdate({ key: { $eq: key } }, { $set: { kind, data, expiresAt, fetchedAt } }, { upsert: true, new: true }).lean();

// admin: how many entries are stored, per kind, and removing them all
const countByKind = () => WeatherCache.aggregate([{ $match: { expiresAt: { $gt: new Date() } } }, { $group: { _id: "$kind", count: { $sum: 1 } } }]);
const removeAll = () => WeatherCache.deleteMany({});

export default { findFresh, save, countByKind, removeAll };
