import SearchHistory from "../models/SearchHistory.js";

// Every query is scoped to the user: nobody reads or changes another user's history.

// Idempotent: one row per (user, key); a repeat search refreshes the keyword text and searchedAt.
// Two requests at the same moment may both try the insert; the unique index rejects one (E11000), which is fine.
const touch = async (userId, key, keyword, at = new Date()) => {
    try {
        await SearchHistory.updateOne({ userId: { $eq: userId }, key: { $eq: key } }, { $set: { keyword, searchedAt: at } }, { upsert: true });
    } catch (err) {
        if (err?.code !== 11000) {
            throw err;
        }
    }
};

// newest search first
const listByUser = (userId, limit) =>
    SearchHistory.find({ userId: { $eq: userId } }).sort({ searchedAt: -1, _id: -1 }).limit(limit).lean();

// keeps only the newest `keep` rows of the user
const trim = async (userId, keep) => {
    const old = await SearchHistory.find({ userId: { $eq: userId } }).sort({ searchedAt: -1, _id: -1 }).skip(keep).select("_id").lean();
    if (old.length > 0) {
        await SearchHistory.deleteMany({ _id: { $in: old.map((item) => item._id) } });
    }
};

const removeOwned = (id, userId) => SearchHistory.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } });

const clearByUser = (userId) => SearchHistory.deleteMany({ userId: { $eq: userId } });

export default { touch, listByUser, trim, removeOwned, clearByUser };
